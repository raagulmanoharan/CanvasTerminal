import test from 'node:test';
import assert from 'node:assert/strict';
import { POSTGRES_IMAGE, FixtureInspectionError, fixtureExpectations, validateFixtureMetadata, parseOptions } from './source-fixture-inspect.mjs';

const roles = ['postgres', 'source', 'gateway', 'theia'];
const appRoles = roles.slice(1);
const runId = 'arch02-0123456789';
const statePath = '/tmp/fixture-metadata/state.json';
const label = 'org.canvas-ide.';
const commit = 'a'.repeat(40), contextSha256 = 'b'.repeat(64);

function fixture(variant = 'none') {
  const imageIds = Object.fromEntries(roles.map((role, i) => [role, `sha256:${String.fromCharCode(97 + i).repeat(64)}`]));
  const privateDirectory = `/tmp/fixture-metadata/${runId}-private`;
  const state = {
    proof: 'ARCH-02', runId, port: 4342, variant, origin: `http://${runId}.ide.localhost:4342`, status: 'ready',
    scope: { tenantId: `t-${runId}`, roomId: `r-${runId}`, workspaceId: `w-${runId}` },
    images: Object.fromEntries(appRoles.map(role => [role, { id: imageIds[role], commit, contextSha256 }])),
    containers: Object.fromEntries(roles.map((role, i) => [role, { id: String(i + 1).repeat(64), name: `${runId}-${role}` }])),
    volumes: Object.fromEntries(['postgres', 'cas', 'projection'].map(role => [role, { name: `${runId}-${role}` }])),
    networks: { internal: { id: 'e'.repeat(64), name: `${runId}-internal` }, edge: { id: 'f'.repeat(64), name: `${runId}-edge` } },
    private: { sourceConfig: `${privateDirectory}/source.json`, gatewayConfig: `${privateDirectory}/gateway.json`, postgresPassword: `${privateDirectory}/postgres-password` },
  };
  const build = {
    completed: true, manifest: { proof: 'ARCH-02', commit, contextSha256, sourceUncommitted: false },
    results: appRoles.map(role => ({ role, exitCode: 0, rawExitCode: 0, signal: null })),
    images: Object.fromEntries(appRoles.map(role => [role, { id: imageIds[role] }])),
  };
  const provenance = role => ({ [`${label}proof`]: 'ARCH-02', [`${label}proof.role`]: role, [`${label}source-revision`]: commit, [`${label}source-context-sha256`]: contextSha256, [`${label}source-uncommitted`]: 'false' });
  const ports = { postgres: ['5432/tcp'], source: ['8080/tcp'], gateway: ['4312/tcp'], theia: ['3000/tcp', '3001/tcp'] };
  const images = Object.fromEntries(roles.map(role => [role, { Id: imageIds[role], Config: { User: role === 'postgres' ? '' : 'node', ExposedPorts: Object.fromEntries(ports[role].map(port => [port, {}])), Labels: role === 'postgres' ? {} : provenance(role) } }]));
  const volume = (name, destination, rw) => ({ Type: 'volume', Name: `${runId}-${name}`, Source: `/var/lib/docker/volumes/${runId}-${name}/_data`, Destination: destination, RW: rw });
  const bind = (key, destination) => ({ Type: 'bind', Source: state.private[key], Destination: destination, RW: false });
  const mounts = {
    postgres: [volume('postgres', '/var/lib/postgresql', true), bind('postgresPassword', '/run/canvas/postgres-password')],
    source: [volume('cas', '/var/lib/canvas/cas', true), volume('projection', '/workspace/repo', true), bind('sourceConfig', '/run/canvas/source.json')],
    gateway: [bind('gatewayConfig', '/run/canvas/gateway.json')],
    theia: [volume('projection', '/workspace/repo', variant === 'writable-mount')],
  };
  const env = {
    postgres: ['POSTGRES_PASSWORD_FILE=/run/canvas/postgres-password', 'POSTGRES_DB=canvas_source', 'POSTGRES_USER=canvas_admin'],
    source: ['SOURCE_CONFIG_FILE=/run/canvas/source.json'],
    gateway: ['GATEWAY_CONFIG_FILE=/run/canvas/gateway.json'],
    theia: ['CANVAS_COLLABORATIVE_SOURCE=1', 'CANVAS_SOURCE_PROOF_INSTRUMENTATION=1', `CANVAS_SOURCE_PROOF_VARIANT=${variant === 'writable-mount' ? 'none' : variant}`],
  };
  const containers = Object.fromEntries(roles.map(role => [role, {
    Id: state.containers[role].id, Name: `/${state.containers[role].name}`, Image: imageIds[role], State: { Running: true },
    Config: {
      Image: role === 'postgres' ? POSTGRES_IMAGE : imageIds[role], User: images[role].Config.User,
      Labels: { ...(role === 'postgres' ? { [`${label}proof`]: 'ARCH-02', [`${label}proof.role`]: role } : provenance(role)), [`${label}proof.run`]: runId, 'unselected.private.label': 'fixture-label-secret' },
      Env: [...env[role], 'UNSELECTED_SECRET=fixture-env-secret'],
    },
    Mounts: mounts[role],
    NetworkSettings: {
      Ports: Object.fromEntries(ports[role].map(port => [port, role === 'gateway' ? [{ HostIp: '127.0.0.1', HostPort: '4342' }] : null])),
      Networks: Object.fromEntries((role === 'gateway' ? ['internal', 'edge'] : ['internal']).map(name => [state.networks[name].name, { NetworkID: state.networks[name].id, IPAddress: '192.0.2.123' }])),
    },
  }]));
  return { state, build, images, containers, statePath };
}
function rejects(input, code, role) {
  assert.throws(() => validateFixtureMetadata(input), error => error instanceof FixtureInspectionError && error.code === code && (!role || error.role === role));
}

test('bind mounts without Docker Name pass and serialize Name:null without host sources or secrets', () => {
  const data = fixture();
  assert.equal(Object.hasOwn(data.containers.postgres.Mounts[1], 'Name'), false);
  const result = validateFixtureMetadata(data);
  assert.deepEqual(result.containers.postgres.Mounts[1], { Type: 'bind', Name: null, Destination: '/run/canvas/postgres-password', RW: false });
  const serialized = JSON.stringify(result);
  for (const excluded of ['fixture-env-secret', 'fixture-label-secret', '/tmp/fixture-metadata', '/var/lib/docker/volumes', '192.0.2.123', 'UNSELECTED_SECRET']) assert.equal(serialized.includes(excluded), false, excluded);
  assert.equal(result.containers.theia.SelectedFlags.CANVAS_SOURCE_PROOF_VARIANT, 'none');
});
test('named volume identity remains visible and empty/null bind Name is optional', () => {
  const data = fixture();
  data.containers.postgres.Mounts[1].Name = '';
  data.containers.source.Mounts[2].Name = null;
  const result = validateFixtureMetadata(data);
  assert.equal(result.containers.postgres.Mounts[0].Name, `${runId}-postgres`);
  assert.equal(result.containers.theia.Mounts[0].Name, `${runId}-projection`);
});
test('missing named-volume Name is rejected instead of treating all mounts as optional', () => {
  const data = fixture(); delete data.containers.theia.Mounts[0].Name;
  rejects(data, 'volume_name_mismatch', 'theia');
});
test('incorrect named-volume identity and bind source are rejected', () => {
  const data = fixture(); data.containers.source.Mounts[1].Name = 'another-projection';
  rejects(data, 'volume_name_mismatch', 'source');
  const other = fixture(); other.containers.postgres.Mounts[1].Source = '/another/password-file';
  rejects(other, 'bind_source_mismatch', 'postgres');
});
test('wrong container ID and name are rejected', () => {
  const data = fixture(); data.containers.gateway.Id = '9'.repeat(64);
  rejects(data, 'container_identity_mismatch', 'gateway');
  const other = fixture(); other.containers.source.Name = '/another-source';
  rejects(other, 'container_identity_mismatch', 'source');
});
test('wrong proof/run/role labels are rejected', () => {
  for (const [key, value] of [[`${label}proof`, 'ARCH-01'], [`${label}proof.run`, 'arch02-9999999999'], [`${label}proof.role`, 'source']]) {
    const data = fixture(); data.containers.theia.Config.Labels[key] = value;
    rejects(data, 'container_ownership_mismatch', 'theia');
  }
});
test('container image ID/reference and image build provenance remain exact', () => {
  for (const mutate of [data => { data.containers.source.Image = `sha256:${'9'.repeat(64)}`; }, data => { data.containers.source.Config.Image = 'untrusted-tag:latest'; }]) {
    const data = fixture(); mutate(data); rejects(data, 'container_image_mismatch', 'source');
  }
  const data = fixture(); data.images.theia.Config.Labels[`${label}source-context-sha256`] = '9'.repeat(64);
  rejects(data, 'build_provenance_mismatch', 'theia');
});
test('state/build disagreement and unsuccessful build cannot supply expected images', () => {
  const data = fixture(); data.state.images.theia.commit = 'c'.repeat(40);
  rejects(data, 'state_build_image_mismatch', 'theia');
  const other = fixture(); other.build.results[0].exitCode = 1;
  rejects(other, 'incomplete_build');
});
test('ordinary R01 none fixture rejects writable projection and duplicate mount aliases', () => {
  const data = fixture(); data.containers.theia.Mounts[0].RW = true;
  rejects(data, 'mount_type_or_access_mismatch', 'theia');
  const other = fixture(); other.containers.theia.Mounts.push({ ...other.containers.theia.Mounts[0], Destination: '/writable-alias', RW: true });
  rejects(other, 'mount_set_mismatch', 'theia');
});
test('writable-mount variant requires explicit caller selection and native variant none', () => {
  const data = fixture('writable-mount');
  rejects(data, 'unexpected_variant');
  data.expectedVariant = 'writable-mount';
  const result = validateFixtureMetadata(data);
  assert.equal(result.variant, 'writable-mount');
  assert.equal(result.containers.theia.Mounts[0].RW, true);
  assert.equal(result.containers.theia.SelectedFlags.CANVAS_SOURCE_PROOF_VARIANT, 'none');
  data.containers.theia.Config.Env[2] = 'CANVAS_SOURCE_PROOF_VARIANT=writable-mount';
  rejects(data, 'selected_flag_mismatch', 'theia');
});
test('other declared behavioral variants require matching caller selection and remain read-only', () => {
  for (const variant of ['native-immediate', 'plugin-per-file', 'saved-clean', 'whole-file-overwrite', 'partial-bulk', 'wrong-crlf-offset', 'global-undo', 'premature-save']) {
    const data = fixture(variant); rejects(data, 'unexpected_variant'); data.expectedVariant = variant;
    const result = validateFixtureMetadata(data);
    assert.equal(result.containers.theia.Mounts[0].RW, false);
    assert.equal(result.containers.theia.SelectedFlags.CANVAS_SOURCE_PROOF_VARIANT, variant);
  }
});
test('missing/duplicated/wrong instrumentation or config flags fail without printing values', () => {
  for (const env of [undefined, ['CANVAS_COLLABORATIVE_SOURCE=1'], [...fixture().containers.theia.Config.Env, 'CANVAS_SOURCE_PROOF_VARIANT=other-secret']]) {
    const data = fixture(); data.containers.theia.Config.Env = env;
    rejects(data, env === undefined ? 'missing_environment_metadata' : 'selected_flag_mismatch', 'theia');
  }
  const data = fixture(); data.containers.source.Config.Env = ['SOURCE_CONFIG_FILE=/untrusted/private-file'];
  rejects(data, 'selected_flag_mismatch', 'source');
  try { validateFixtureMetadata(data); } catch (error) { assert.equal(error.message.includes('/untrusted/private-file'), false); }
});
test('gateway binding is loopback-only on the exact state port', () => {
  for (const binding of [{ HostIp: '0.0.0.0', HostPort: '4342' }, { HostIp: '127.0.0.1', HostPort: '9999' }]) {
    const data = fixture(); data.containers.gateway.NetworkSettings.Ports['4312/tcp'] = [binding];
    rejects(data, 'gateway_binding_mismatch', 'gateway');
  }
});
test('other roles cannot publish ports or omit their port metadata', () => {
  const data = fixture(); data.containers.postgres.NetworkSettings.Ports['5432/tcp'] = [{ HostIp: '127.0.0.1', HostPort: '5432' }];
  rejects(data, 'unexpected_host_binding', 'postgres');
  const other = fixture(); delete other.containers.theia.NetworkSettings.Ports;
  rejects(other, 'missing_port_metadata', 'theia');
});
test('container user must equal its exact inspected image user', () => {
  const data = fixture(); data.containers.theia.Config.User = '0:0';
  rejects(data, 'container_user_mismatch', 'theia');
  const other = fixture(); delete other.images.source.Config.User;
  rejects(other, 'missing_image_user', 'source');
});
test('network identity, membership and running state are required', () => {
  const data = fixture(); data.containers.source.NetworkSettings.Networks[`${runId}-internal`].NetworkID = '9'.repeat(64);
  rejects(data, 'network_id_mismatch', 'source');
  const other = fixture(); other.containers.gateway.NetworkSettings.Networks.unrelated = { NetworkID: '9'.repeat(64) };
  rejects(other, 'network_set_mismatch', 'gateway');
  const stopped = fixture(); stopped.containers.postgres.State.Running = false;
  rejects(stopped, 'container_not_running', 'postgres');
});
test('missing required expected fields do not turn into permissive comparisons', () => {
  const state = fixture(); delete state.state.containers.theia.id;
  rejects(state, 'invalid_container_reference', 'theia');
  const mount = fixture(); delete mount.containers.theia.Mounts[0].RW;
  rejects(mount, 'mount_type_or_access_mismatch', 'theia');
  const labels = fixture(); delete labels.containers.source.Config.Labels;
  rejects(labels, 'missing_labels', 'source');
});
test('removed/stopped/cross-scope states and private-path substitution fail before Docker selection', () => {
  const stopped = fixture(); stopped.state.status = 'stopped';
  assert.throws(() => fixtureExpectations(stopped.state, stopped.build, stopped), { code: 'fixture_not_ready' });
  const removed = fixture(); removed.state.containers.source.removedAt = 'earlier';
  rejects(removed, 'invalid_container_reference', 'source');
  const scope = fixture(); scope.state.scope.workspaceId = 'w-another-room';
  rejects(scope, 'scope_mismatch');
  const paths = fixture(); paths.state.private.sourceConfig = '/another/source.json';
  rejects(paths, 'unexpected_private_path');
});
test('CLI argument parsing defaults to strict none and rejects ambiguous/missing inputs', () => {
  assert.deepEqual(parseOptions(['--state', 'state.json', '--build', 'build.json']), { expectedVariant: 'none', statePath: 'state.json', buildPath: 'build.json' });
  assert.equal(parseOptions(['--state', 's', '--build', 'b', '--variant', 'writable-mount']).expectedVariant, 'writable-mount');
  assert.deepEqual(parseOptions(['--help']), { help: true });
  for (const args of [[], ['--state', 's'], ['--state', 's', '--build'], ['--state', 's', '--build', 'b', '--state', 'again'], ['--state', 's', '--build', 'b', '--variant', 'unqualified'], ['--unknown', 's', '--build', 'b']]) assert.throws(() => parseOptions(args), FixtureInspectionError);
});

test('pinned postgres image omits configured User and matches the container empty default', () => {
  const data = fixture();
  assert.equal(data.containers.postgres.Config.Image, POSTGRES_IMAGE);
  delete data.images.postgres.Config.User;
  assert.equal(data.containers.postgres.Config.User, '');
  const result = validateFixtureMetadata(data);
  assert.equal(result.images.postgres.user, '');
  assert.equal(result.images.postgres.userDefaulted, true);
  assert.equal(result.containers.postgres.User, '');
});

test('Q-observed pinned postgres image identity supports omitted image User without changing container configuration', () => {
  const data = fixture();
  // Sanitized shape/identity from Q's retained BUG-067 presence observation.
  const observedImageId = 'sha256:b13c09fd6715320d084ad6f6f91373d07129f4678d3776b63291f1354a838be3';
  data.images.postgres.Id = observedImageId;
  data.containers.postgres.Image = observedImageId;
  delete data.images.postgres.Config.User;
  const result = validateFixtureMetadata(data);
  assert.equal(result.images.postgres.id, observedImageId);
  assert.equal(result.images.postgres.userDefaulted, true);
  assert.equal(result.images.postgres.user, result.containers.postgres.User);
});
test('omitted postgres image User never permits a nondefault, missing or malformed container User', () => {
  for (const user of ['postgres', '0:0', null, 1000, {}, undefined]) {
    const data = fixture(); delete data.images.postgres.Config.User;
    data.containers.postgres.Config.User = user;
    rejects(data, 'container_user_mismatch', 'postgres');
  }
  const missing = fixture(); delete missing.images.postgres.Config.User; delete missing.containers.postgres.Config.User;
  rejects(missing, 'container_user_mismatch', 'postgres');
});
test('present postgres image User rejects null, malformed and nondefault configuration', () => {
  for (const user of [null, 1000, {}, 'postgres', '0:0', undefined]) {
    const data = fixture(); data.images.postgres.Config.User = user;
    rejects(data, 'invalid_postgres_image_user', 'postgres');
  }
});
test('postgres default normalization does not relax pinned reference or container image binding', () => {
  const reference = fixture(); delete reference.images.postgres.Config.User;
  reference.containers.postgres.Config.Image = 'postgres:latest';
  rejects(reference, 'container_image_mismatch', 'postgres');
  const identity = fixture(); delete identity.images.postgres.Config.User;
  identity.containers.postgres.Image = `sha256:${'9'.repeat(64)}`;
  rejects(identity, 'container_image_mismatch', 'postgres');
});
test('application images still require explicit string User metadata', () => {
  for (const role of appRoles) {
    for (const user of [null, 1000, undefined]) {
      const data = fixture(); data.images[role].Config.User = user;
      rejects(data, 'missing_image_user', role);
    }
    const data = fixture(); delete data.images[role].Config.User;
    rejects(data, 'missing_image_user', role);
  }
});
test('explicit postgres empty User is retained without a defaulted marker', () => {
  const result = validateFixtureMetadata(fixture());
  assert.equal(result.images.postgres.user, '');
  assert.equal(Object.hasOwn(result.images.postgres, 'userDefaulted'), false);
  assert.equal(result.containers.postgres.User, '');
});
