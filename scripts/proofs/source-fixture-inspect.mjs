import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const POSTGRES_IMAGE = 'docker.io/library/postgres:18.7-bookworm@sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763';
const ROLES = ['postgres', 'source', 'gateway', 'theia'];
const APP_ROLES = ['source', 'gateway', 'theia'];
const VARIANTS = new Set(['none', 'native-immediate', 'plugin-per-file', 'saved-clean', 'whole-file-overwrite', 'partial-bulk', 'wrong-crlf-offset', 'global-undo', 'premature-save', 'writable-mount']);
const LABEL = 'org.canvas-ide.';
const id = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const imageId = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const sameKeys = (left, right) => JSON.stringify(Object.keys(left).sort()) === JSON.stringify(Object.keys(right).sort());

export class FixtureInspectionError extends Error {
  constructor(code, role = 'fixture') {
    // Codes and roles are application constants, never raw Docker/config text.
    super(`${role}: ${code}`);
    this.name = 'FixtureInspectionError';
    this.code = code;
    this.role = role;
  }
}
function requireValue(condition, code, role) {
  if (!condition) throw new FixtureInspectionError(code, role);
}
function requireObject(value, code, role) {
  requireValue(object(value), code, role);
  return value;
}
function provenance(labels, role, expected) {
  requireObject(labels, 'missing_labels', role);
  requireValue(labels[`${LABEL}proof`] === 'ARCH-02' && labels[`${LABEL}proof.role`] === role, 'proof_role_mismatch', role);
  requireValue(labels[`${LABEL}source-revision`] === expected.commit && labels[`${LABEL}source-context-sha256`] === expected.contextSha256 && labels[`${LABEL}source-uncommitted`] === 'false', 'build_provenance_mismatch', role);
}

/** Validate explicit inputs before selecting Docker objects. Does not read private files. */
export function fixtureExpectations(state, build, { statePath, expectedVariant = 'none' } = {}) {
  requireValue(typeof statePath === 'string' && statePath.length > 0, 'missing_state_path');
  requireObject(state, 'missing_state');
  requireObject(build, 'missing_build');
  requireValue(state.proof === 'ARCH-02' && /^arch02-[a-f0-9]{10}$/.test(state.runId ?? ''), 'invalid_proof_run');
  requireValue(VARIANTS.has(expectedVariant) && state.variant === expectedVariant, 'unexpected_variant');
  requireValue(state.status === 'ready', 'fixture_not_ready');
  requireValue(Number.isInteger(state.port) && state.port >= 1024 && state.port <= 65535, 'invalid_port');
  requireValue(state.origin === `http://${state.runId}.ide.localhost:${state.port}`, 'origin_mismatch');
  requireObject(state.scope, 'missing_scope');
  requireValue(state.scope.tenantId === `t-${state.runId}` && state.scope.roomId === `r-${state.runId}` && state.scope.workspaceId === `w-${state.runId}`, 'scope_mismatch');
  const manifest = requireObject(build.manifest, 'missing_build_manifest');
  requireValue(build.completed === true && manifest.proof === 'ARCH-02' && manifest.sourceUncommitted === false && /^[a-f0-9]{40}$/.test(manifest.commit ?? '') && id(manifest.contextSha256), 'unqualified_build');
  requireValue(Array.isArray(build.results) && build.results.length === 3 && APP_ROLES.every(role => build.results.filter(row => row?.role === role && row.exitCode === 0 && row.rawExitCode === 0 && row.signal === null).length === 1), 'incomplete_build');
  const images = requireObject(state.images, 'missing_state_images');
  const builtImages = requireObject(build.images, 'missing_build_images');
  const imageReferences = { postgres: POSTGRES_IMAGE };
  for (const role of APP_ROLES) {
    const actual = requireObject(images[role], 'missing_state_image', role);
    const built = requireObject(builtImages[role], 'missing_build_image', role);
    requireValue(imageId(built.id) && actual.id === built.id && actual.commit === manifest.commit && actual.contextSha256 === manifest.contextSha256, 'state_build_image_mismatch', role);
    imageReferences[role] = built.id;
  }
  const containers = requireObject(state.containers, 'missing_containers');
  for (const role of ROLES) {
    const item = requireObject(containers[role], 'missing_container', role);
    requireValue(id(item.id) && item.name === `${state.runId}-${role}` && !item.removedAt, 'invalid_container_reference', role);
  }
  const volumes = requireObject(state.volumes, 'missing_volumes');
  for (const role of ['postgres', 'cas', 'projection']) {
    const item = requireObject(volumes[role], 'missing_volume', role);
    requireValue(item.name === `${state.runId}-${role}` && !item.removedAt, 'invalid_volume_reference', role);
  }
  const networks = requireObject(state.networks, 'missing_networks');
  for (const role of ['internal', 'edge']) {
    const item = requireObject(networks[role], 'missing_network', role);
    requireValue(item.name === `${state.runId}-${role}` && id(item.id) && !item.removedAt, 'invalid_network_reference', role);
  }
  const privatePaths = requireObject(state.private, 'missing_private_paths');
  const privateDirectory = resolve(dirname(resolve(statePath)), `${state.runId}-private`);
  for (const [key, name] of [['sourceConfig', 'source.json'], ['gatewayConfig', 'gateway.json'], ['postgresPassword', 'postgres-password']]) {
    requireValue(privatePaths[key] === resolve(privateDirectory, name), 'unexpected_private_path');
  }
  return {
    runId: state.runId, variant: expectedVariant, port: state.port,
    commit: manifest.commit, contextSha256: manifest.contextSha256, imageReferences,
  };
}

function inspectImage(raw, role, expected) {
  requireObject(raw, 'missing_image_metadata', role);
  requireValue(imageId(raw.Id), 'invalid_image_id', role);
  if (role !== 'postgres') {
    requireValue(raw.Id === expected.imageReferences[role], 'image_id_mismatch', role);
    provenance(raw.Config?.Labels, role, expected);
  }
  const config = requireObject(raw.Config, 'missing_image_config', role);
  // The exact pinned PostgreSQL image omits User: Docker/OCI interprets that
  // configuration as the empty default, which its created container exposes.
  // This is not an observation of the entrypoint's effective process UID.
  const userDefaulted = role === 'postgres' && expected.imageReferences.postgres === POSTGRES_IMAGE && !Object.hasOwn(config, 'User');
  const user = userDefaulted ? '' : config.User;
  if (role === 'postgres') requireValue(user === '' && (userDefaulted || typeof config.User === 'string'), 'invalid_postgres_image_user', role);
  else requireValue(typeof config.User === 'string', 'missing_image_user', role);
  const ports = config.ExposedPorts === undefined ? {} : requireObject(config.ExposedPorts, 'invalid_image_ports', role);
  requireValue(Object.keys(ports).every(port => /^\d{1,5}\/(tcp|udp|sctp)$/.test(port) && Number(port.split('/')[0]) > 0 && Number(port.split('/')[0]) <= 65535), 'invalid_image_port_key', role);
  return { id: raw.Id, user, ...(userDefaulted ? { userDefaulted: true } : {}), exposedPorts: Object.keys(ports).sort() };
}

function requiredMounts(state, role) {
  const volume = (name, destination, rw) => ({ type: 'volume', name: state.volumes[name].name, destination, rw });
  const bind = (key, destination) => ({ type: 'bind', source: state.private[key], destination, rw: false });
  if (role === 'postgres') return [volume('postgres', '/var/lib/postgresql', true), bind('postgresPassword', '/run/canvas/postgres-password')];
  if (role === 'source') return [volume('cas', '/var/lib/canvas/cas', true), volume('projection', '/workspace/repo', true), bind('sourceConfig', '/run/canvas/source.json')];
  if (role === 'gateway') return [bind('gatewayConfig', '/run/canvas/gateway.json')];
  return [volume('projection', '/workspace/repo', state.variant === 'writable-mount')];
}
function inspectMounts(raw, state, role) {
  const expected = requiredMounts(state, role);
  requireValue(Array.isArray(raw) && raw.length === expected.length, 'mount_set_mismatch', role);
  requireValue(new Set(raw.map(mount => mount?.Destination)).size === raw.length, 'duplicate_mount_destination', role);
  return expected.map(wanted => {
    const found = raw.find(mount => mount?.Destination === wanted.destination);
    requireObject(found, 'missing_required_mount', role);
    requireValue(found.Type === wanted.type && found.RW === wanted.rw, 'mount_type_or_access_mismatch', role);
    if (wanted.type === 'volume') {
      requireValue(typeof found.Name === 'string' && found.Name.length > 0 && found.Name === wanted.name, 'volume_name_mismatch', role);
    } else {
      requireValue(found.Source === wanted.source, 'bind_source_mismatch', role);
      requireValue(found.Name === undefined || found.Name === null || found.Name === '', 'unexpected_bind_name', role);
    }
    // Docker omits Name for bind mounts. Do not serialize their host Source.
    return { Type: wanted.type, Name: wanted.type === 'volume' ? found.Name : null, Destination: wanted.destination, RW: found.RW };
  });
}
function inspectPorts(raw, image, state, role) {
  requireObject(raw, 'missing_port_metadata', role);
  const expectedKeys = Object.fromEntries(image.exposedPorts.map(port => [port, true]));
  if (role === 'gateway') expectedKeys['4312/tcp'] = true;
  requireValue(sameKeys(raw, expectedKeys), 'port_set_mismatch', role);
  const result = {};
  for (const port of Object.keys(raw).sort()) {
    if (role === 'gateway' && port === '4312/tcp') {
      requireValue(Array.isArray(raw[port]) && raw[port].length === 1 && raw[port][0]?.HostIp === '127.0.0.1' && raw[port][0]?.HostPort === String(state.port), 'gateway_binding_mismatch', role);
      result[port] = [{ HostIp: '127.0.0.1', HostPort: String(state.port) }];
    } else {
      requireValue(raw[port] === null, 'unexpected_host_binding', role);
      result[port] = null;
    }
  }
  return result;
}
function inspectFlags(raw, state, role) {
  requireValue(Array.isArray(raw) && raw.every(value => typeof value === 'string'), 'missing_environment_metadata', role);
  const expected = role === 'theia'
    ? { CANVAS_COLLABORATIVE_SOURCE: '1', CANVAS_SOURCE_PROOF_INSTRUMENTATION: '1', CANVAS_SOURCE_PROOF_VARIANT: state.variant === 'writable-mount' ? 'none' : state.variant }
    : role === 'source' ? { SOURCE_CONFIG_FILE: '/run/canvas/source.json' }
      : role === 'gateway' ? { GATEWAY_CONFIG_FILE: '/run/canvas/gateway.json' }
        : { POSTGRES_PASSWORD_FILE: '/run/canvas/postgres-password', POSTGRES_DB: 'canvas_source', POSTGRES_USER: 'canvas_admin' };
  const selected = {};
  for (const [key, value] of Object.entries(expected)) {
    const entries = raw.filter(entry => entry.startsWith(`${key}=`));
    requireValue(entries.length === 1 && entries[0] === `${key}=${value}`, 'selected_flag_mismatch', role);
    selected[key] = value;
  }
  return selected;
}
function inspectNetworks(raw, state, role) {
  requireObject(raw, 'missing_network_metadata', role);
  const roles = role === 'gateway' ? ['internal', 'edge'] : ['internal'];
  const expected = Object.fromEntries(roles.map(key => [state.networks[key].name, state.networks[key].id]));
  requireValue(sameKeys(raw, expected), 'network_set_mismatch', role);
  return Object.fromEntries(Object.entries(expected).map(([name, networkId]) => {
    requireValue(raw[name]?.NetworkID === networkId, 'network_id_mismatch', role);
    return [name, { NetworkID: networkId }];
  }));
}

/** Pure comparison. Raw Docker objects must never be persisted as evidence. */
export function validateFixtureMetadata({ state, build, images, containers, statePath, expectedVariant = 'none' }) {
  const expected = fixtureExpectations(state, build, { statePath, expectedVariant });
  requireObject(images, 'missing_images');
  requireObject(containers, 'missing_container_metadata');
  const checkedImages = Object.fromEntries(ROLES.map(role => [role, inspectImage(images[role], role, expected)]));
  const checkedContainers = {};
  for (const role of ROLES) {
    const raw = requireObject(containers[role], 'missing_container_metadata', role);
    const config = requireObject(raw.Config, 'missing_container_config', role);
    const network = requireObject(raw.NetworkSettings, 'missing_network_settings', role);
    const labels = requireObject(config.Labels, 'missing_labels', role);
    requireValue(raw.Id === state.containers[role].id && raw.Name === `/${state.containers[role].name}`, 'container_identity_mismatch', role);
    requireValue(labels[`${LABEL}proof`] === 'ARCH-02' && labels[`${LABEL}proof.run`] === state.runId && labels[`${LABEL}proof.role`] === role, 'container_ownership_mismatch', role);
    if (role !== 'postgres') provenance(labels, role, expected);
    requireValue(raw.Image === checkedImages[role].id && config.Image === expected.imageReferences[role], 'container_image_mismatch', role);
    requireValue(raw.State?.Running === true, 'container_not_running', role);
    requireValue(typeof config.User === 'string' && config.User === checkedImages[role].user, 'container_user_mismatch', role);
    checkedContainers[role] = {
      Id: raw.Id, Name: raw.Name, Image: raw.Image, Running: true,
      Labels: Object.fromEntries([`${LABEL}proof`, `${LABEL}proof.run`, `${LABEL}proof.role`, ...(role === 'postgres' ? [] : [`${LABEL}source-revision`, `${LABEL}source-context-sha256`, `${LABEL}source-uncommitted`])].map(key => [key, labels[key]])),
      User: config.User, Mounts: inspectMounts(raw.Mounts, state, role),
      Ports: inspectPorts(network.Ports, checkedImages[role], state, role),
      Networks: inspectNetworks(network.Networks, state, role),
      SelectedFlags: inspectFlags(config.Env, state, role),
    };
  }
  return { schemaVersion: 1, proof: 'ARCH-02', boundary: 'Read-only fixture metadata only; no SQL, browser, test or application behavior is exercised.', runId: expected.runId, variant: expected.variant, commit: expected.commit, contextSha256: expected.contextSha256, images: checkedImages, containers: checkedContainers };
}

export function parseOptions(args) {
  if (args.length === 1 && args[0] === '--help') return { help: true };
  const options = { expectedVariant: 'none' };
  const names = new Map([['--state', 'statePath'], ['--build', 'buildPath'], ['--variant', 'expectedVariant']]);
  const seen = new Set();
  for (let index = 0; index < args.length; index += 2) {
    const name = names.get(args[index]);
    requireValue(name && !seen.has(name) && typeof args[index + 1] === 'string' && !args[index + 1].startsWith('--'), 'invalid_arguments');
    seen.add(name); options[name] = args[index + 1];
  }
  requireValue(options.statePath && options.buildPath && VARIANTS.has(options.expectedVariant), 'invalid_arguments');
  return options;
}
function dockerObject(kind, reference, role) {
  let stdout;
  try {
    stdout = execFileSync('docker', [kind, 'inspect', reference], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 });
  } catch {
    throw new FixtureInspectionError('docker_inspect_failed', role);
  }
  try {
    const records = JSON.parse(stdout);
    requireValue(Array.isArray(records) && records.length === 1 && object(records[0]), 'invalid_docker_response', role);
    return records[0];
  } catch {
    throw new FixtureInspectionError('invalid_docker_response', role);
  }
}
async function readJson(path, name) {
  try { return JSON.parse(await readFile(resolve(path), 'utf8')); }
  catch { throw new FixtureInspectionError(`unreadable_${name}`); }
}
async function main(args) {
  const options = parseOptions(args);
  if (options.help) {
    console.log('Usage: node scripts/proofs/source-fixture-inspect.mjs --state STATE_JSON --build BUILD_RESULT_JSON [--variant none|PROOF_VARIANT]');
    return;
  }
  const state = await readJson(options.statePath, 'state');
  const build = await readJson(options.buildPath, 'build');
  const expected = fixtureExpectations(state, build, options);
  const images = Object.fromEntries(ROLES.map(role => [role, dockerObject('image', expected.imageReferences[role], role)]));
  const containers = Object.fromEntries(ROLES.map(role => [role, dockerObject('container', state.containers[role].id, role)]));
  console.log(JSON.stringify(validateFixtureMetadata({ state, build, images, containers, ...options }), null, 2));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error instanceof FixtureInspectionError ? error.message : 'fixture: inspection_failed');
    process.exitCode = 1;
  });
}
