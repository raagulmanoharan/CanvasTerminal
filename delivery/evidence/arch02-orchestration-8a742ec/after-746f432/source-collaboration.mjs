import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import http from 'node:http';
import { sourceFixtures } from './source-collaboration-fixtures.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const action = process.argv[2] || 'status';
const statePath = resolve(process.argv[3] || `${root}/.local/arch02/state.json`);
const directory = dirname(statePath);
const PG_IMAGE = 'docker.io/library/postgres:18.7-bookworm@sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763';
const labelKey = 'org.canvas-ide.proof.run';
const variants = new Set(['none', 'native-immediate', 'plugin-per-file', 'saved-clean', 'whole-file-overwrite', 'partial-bulk', 'wrong-crlf-offset', 'global-undo', 'premature-save', 'writable-mount']);
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const inspect = (kind, name) => JSON.parse(docker(kind, 'inspect', name))[0];
const pause = ms => new Promise(resolvePause => setTimeout(resolvePause, ms));
async function writeState(state) {
  const temporary = `${statePath}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(state, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  await rename(temporary, statePath);
}
async function readState() {
  const state = JSON.parse(await readFile(statePath, 'utf8'));
  if (!/^arch02-[a-f0-9]{10}$/.test(state.runId) || state.proof !== 'ARCH-02') throw new Error('Invalid owned source-proof state');
  if (!variants.has(state.variant)) throw new Error('Invalid private proof variant');
  const privateDirectory = resolve(directory, `${state.runId}-private`);
  if (state.private?.sourceConfig !== resolve(privateDirectory, 'source.json') || state.private?.gatewayConfig !== resolve(privateDirectory, 'gateway.json') || state.private?.postgresPassword !== resolve(privateDirectory, 'postgres-password')) throw new Error('Unexpected private configuration location');
  return state;
}
function labels(state, role) { return ['--label', `${labelKey}=${state.runId}`, '--label', 'org.canvas-ide.proof=ARCH-02', '--label', `org.canvas-ide.proof.role=${role}`]; }
function owned(state, kind, item) {
  const actual = inspect(kind, item.id || item.name);
  const metadata = kind === 'container' ? actual.Config.Labels : actual.Labels;
  const actualName = kind === 'container' ? actual.Name?.replace(/^\//, '') : actual.Name;
  if (actualName !== item.name || metadata?.[labelKey] !== state.runId || metadata?.['org.canvas-ide.proof'] !== 'ARCH-02' || (item.id && actual.Id !== item.id)) throw new Error(`Resource ownership mismatch: ${item.name}`);
  return actual;
}
function imageFor(role) {
  const ref = process.env[`ARCH02_${role.toUpperCase()}_IMAGE`] || `canvas-arch02-${role}:local`;
  const actual = inspect('image', ref), labels = actual.Config.Labels || {};
  if (labels['org.canvas-ide.proof'] !== 'ARCH-02' || labels['org.canvas-ide.proof.role'] !== role || labels['org.canvas-ide.source-uncommitted'] !== 'false' || !/^[a-f0-9]{40}$/.test(labels['org.canvas-ide.source-revision'] || '') || !/^[a-f0-9]{64}$/.test(labels['org.canvas-ide.source-context-sha256'] || '')) throw new Error(`Unqualified build provenance for ${role}`);
  return { reference: ref, id: actual.Id, commit: labels['org.canvas-ide.source-revision'], contextSha256: labels['org.canvas-ide.source-context-sha256'] };
}
async function reconcileOwnedResources(state) {
  // Recover only this run's fixed names and labels after an interrupted state
  // write. Docker listing errors remain fatal; they never mean "absent".
  const definitions = [
    ['container', 'containers', ['postgres', 'source', 'gateway', 'theia', 'volume-init']],
    ['network', 'networks', ['internal', 'edge']],
    ['volume', 'volumes', ['postgres', 'cas', 'projection']],
  ];
  for (const [kind, collection, roles] of definitions) {
    const names = docker(kind, 'ls', ...(kind === 'container' ? ['--all'] : []), '--format', kind === 'container' ? '{{.Names}}' : '{{.Name}}').split('\n').filter(Boolean);
    for (const role of roles) {
      const name = `${state.runId}-${role}`, previous = state[collection][role];
      if (previous && previous.name !== name) throw new Error('Unexpected owned resource name in state');
      if (!names.includes(name)) {
        // A renamed recorded object is still present. Do not mistake its
        // missing fixed name for an interrupted, already-completed removal.
        if (previous?.id && kind !== 'volume') {
          const ids = docker(kind, 'ls', ...(kind === 'container' ? ['--all'] : []), '--no-trunc', '--format', '{{.ID}}').split('\n').filter(Boolean);
          if (ids.includes(previous.id)) throw new Error(`Recorded resource has an unexpected name: ${name}`);
        }
        if (previous && !previous.removedAt) previous.removedAt = new Date().toISOString();
        continue;
      }
      const actual = owned(state, kind, { name, ...(previous?.id ? { id: previous.id } : {}) });
      const metadata = kind === 'container' ? actual.Config.Labels : actual.Labels;
      if (metadata['org.canvas-ide.proof.role'] !== (kind === 'network' ? `${role}-network` : role)) throw new Error(`Unexpected owned resource role: ${name}`);
      if (previous?.removedAt) throw new Error(`Previously removed resource has reappeared: ${name}`);
      state[collection][role] = { name, ...(kind !== 'volume' ? { id: actual.Id } : {}) };
    }
  }
  await writeState(state);
}
async function checkPort(port) {
  const probe = net.createServer();
  await new Promise((resolveProbe, reject) => { probe.on('error', reject); probe.listen(port, '127.0.0.1', resolveProbe); });
  await new Promise(resolveProbe => probe.close(resolveProbe));
}
async function request(state, path, { method = 'GET', headers = {}, body, timeout = 10000 } = {}) {
  return new Promise((resolveRequest, reject) => {
    let deadline;
    const req = http.request({ hostname: '127.0.0.1', port: state.port, path, method, headers: { Host: new URL(state.origin).host, Origin: state.origin, ...headers } }, res => {
      const chunks = []; let bytes = 0;
      res.on('data', chunk => { bytes += chunk.length; if (bytes > 96 * 1024 * 1024) { res.destroy(); reject(new Error('Proof response exceeded bounds')); } else chunks.push(chunk); });
      res.on('error', reject);
      res.on('end', () => { clearTimeout(deadline); resolveRequest({ status: res.statusCode, headers: res.headers, bytes: Buffer.concat(chunks) }); });
    });
    deadline = setTimeout(() => { req.destroy(); reject(new Error('Proof HTTP deadline exceeded')); }, timeout);
    req.on('error', error => { clearTimeout(deadline); reject(error); });
    req.end(body);
  });
}
async function until(description, milliseconds, check) {
  const deadline = Date.now() + milliseconds;
  while (Date.now() < deadline) { if (await check()) return; await pause(500); }
  throw new Error(`${description} did not become ready`);
}
async function container(state, role, args, image, command = []) {
  const name = `${state.runId}-${role}`;
  const id = docker('run', '-d', '--name', name, ...labels(state, role), ...args, image, ...command);
  state.containers[role] = { name, id }; await writeState(state);
  console.log(JSON.stringify({ phase: 'container_started', runId: state.runId, role }));
}
async function initializeVolumes(state) {
  for (const role of ['postgres', 'cas', 'projection']) {
    const name = `${state.runId}-${role}`;
    if (docker('volume', 'ls', '--filter', `name=^${name}$`, '--format', '{{.Name}}')) throw new Error(`Existing volume collision: ${name}`);
    docker('volume', 'create', ...labels(state, role), name);
    state.volumes[role] = { name }; await writeState(state);
    owned(state, 'volume', state.volumes[role]);
  }
  // Task-created empty volumes only. No writable alias is mounted into Theia.
  docker('run', '--rm', '--name', `${state.runId}-volume-init`, ...labels(state, 'volume-init'), '--user', '0:0', '--network', 'none', '--mount', `type=volume,source=${state.volumes.cas.name},target=/cas`, '--mount', `type=volume,source=${state.volumes.projection.name},target=/projection`, '--entrypoint', 'node', state.images.source.id, '-e', 'const f=require("node:fs");for(const p of ["/cas","/projection"]){if(f.readdirSync(p).length)throw new Error("Expected a new empty proof volume");f.chownSync(p,1000,1000);f.chmodSync(p,0o755)}');
}
async function seed(state) {
  const config = JSON.parse(await readFile(state.private.sourceConfig, 'utf8'));
  const login = await request(state, '/__source-proof/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ principal: 'alice', proofKey: config.proofKey }) });
  if (login.status !== 200) throw new Error(`Fixture login rejected: ${login.status}`);
  const cookies = login.headers['set-cookie'] || [];
  const cookie = cookies.find(value => value.startsWith('canvas_source_proof='))?.split(';')[0];
  if (!cookie) throw new Error('Fixture login returned no source session');
  const base = `/api/v1/workspaces/${state.scope.workspaceId}/source`;
  const files = sourceFixtures();
  for (const file of files) {
    const result = await request(state, `${base}/blobs`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream', 'X-Content-SHA256': file.blob }, body: file.bytes });
    if (result.status !== 200 && result.status !== 201) throw new Error(`Fixture blob upload failed: ${result.status}`);
    const value = JSON.parse(result.bytes); if (!value.ok || value.value.blob !== file.blob || value.value.bytes !== file.bytes.length) throw new Error('Fixture blob receipt mismatch');
  }
  const submission = { schemaVersion: 2, scope: state.scope, operationId: `seed-${state.runId}`, operations: files.map(file => ({ kind: 'create', fileId: file.fileId, path: file.path, blob: file.blob, encoding: file.encoding, executable: file.executable, ...(file.encoding === 'utf8' ? { eol: file.eol } : {}) })) };
  const result = await request(state, `${base}/append`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(submission), timeout: 30000 });
  if (result.status !== 200) throw new Error(`Fixture source append failed: ${result.status}`);
  const receipt = JSON.parse(result.bytes); if (!receipt.ok || receipt.value.operationId !== submission.operationId || receipt.value.durability !== 'committed') throw new Error('Fixture source receipt mismatch');
  state.seed = { operationId: submission.operationId, revision: receipt.value.revision, files: files.map(({ bytes, ...file }) => ({ ...file, bytes: bytes.length })) };
  await writeState(state);
  await until('Matching source projection', 30000, async () => {
    const result = await request(state, `${base}/projection`, { headers: { Cookie: cookie } });
    const payload = JSON.parse(result.bytes);
    return result.status === 200 && payload.ok && payload.value.state === 'ready' && payload.value.acknowledgment.revision.id === receipt.value.revision.id;
  });
  console.log(JSON.stringify({ phase: 'fixture_committed_and_projected', runId: state.runId, revision: receipt.value.revision.id, files: files.length }));
}
if (action === 'start') {
  try { await readFile(statePath); throw new Error('Existing proof state; stop/review that owned run before starting another'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const port = Number(process.env.ARCH02_PORT || 4342);
  const variant = process.env.ARCH02_VARIANT || 'none';
  if (!variants.has(variant)) throw new Error('Unknown private source proof variant');
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid loopback port');
  await checkPort(port);
  const runId = `arch02-${randomBytes(5).toString('hex')}`;
  const images = Object.fromEntries(['source', 'theia', 'gateway'].map(role => [role, imageFor(role)]));
  if (new Set(Object.values(images).map(image => image.commit)).size !== 1 || new Set(Object.values(images).map(image => image.contextSha256)).size !== 1) throw new Error('All proof images must share one frozen build context/revision');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const privateDirectory = resolve(directory, `${runId}-private`); await mkdir(privateDirectory, { mode: 0o700 });
  const state = { proof: 'ARCH-02', runId, port, variant, origin: `http://${runId}.ide.localhost:${port}`, scope: { tenantId: `t-${runId}`, roomId: `r-${runId}`, workspaceId: `w-${runId}` }, images, containers: {}, volumes: {}, networks: {}, createdAt: new Date().toISOString(), status: 'starting', private: { sourceConfig: resolve(privateDirectory, 'source.json'), gatewayConfig: resolve(privateDirectory, 'gateway.json'), postgresPassword: resolve(privateDirectory, 'postgres-password') } };
  await writeState(state);
  try {
    const internal = `${runId}-internal`, edge = `${runId}-edge`;
    state.networks.internal = { name: internal, id: docker('network', 'create', '--internal', ...labels(state, 'internal-network'), internal) }; await writeState(state);
    state.networks.edge = { name: edge, id: docker('network', 'create', ...labels(state, 'edge-network'), edge) }; await writeState(state);
    await initializeVolumes(state);
    const password = randomBytes(32).toString('hex'), adminPassword = randomBytes(32).toString('hex'), proofKey = randomBytes(32).toString('hex');
    await writeFile(state.private.postgresPassword, adminPassword, { mode: 0o400, flag: 'wx' });
    await writeFile(state.private.sourceConfig, JSON.stringify({ runId, listenHost: '0.0.0.0', port: 8080, allowedOrigin: state.origin, database: { host: 'db', port: 5432, database: 'canvas_source', user: 'canvas_source', password }, casDirectory: '/var/lib/canvas/cas', projectionDirectory: '/workspace/repo', proofKey, sharedScope: state.scope, deniedScope: { tenantId: `denied-t-${runId}`, roomId: `denied-r-${runId}`, workspaceId: `denied-w-${runId}` } }), { mode: 0o400, flag: 'wx' });
    await writeFile(state.private.gatewayConfig, JSON.stringify({ runId, scope: state.scope, origin: state.origin, port: 4312, source: { hostname: 'source', port: 8080 }, theia: { hostname: 'theia', port: 3001 } }), { mode: 0o400, flag: 'wx' });
    await container(state, 'postgres', ['--platform', 'linux/amd64', '--network', internal, '--network-alias', 'db', '--memory', '512m', '--cpus', '1', '--mount', `type=volume,source=${state.volumes.postgres.name},target=/var/lib/postgresql`, '--mount', `type=bind,source=${state.private.postgresPassword},target=/run/canvas/postgres-password,readonly`, '-e', 'POSTGRES_DB=canvas_source', '-e', 'POSTGRES_USER=canvas_admin', '-e', 'POSTGRES_PASSWORD_FILE=/run/canvas/postgres-password'], PG_IMAGE);
    await until('PostgreSQL', 60000, async () => { try { return docker('exec', state.containers.postgres.name, 'pg_isready', '-h', '127.0.0.1', '-U', 'canvas_admin', '-d', 'canvas_source').includes('accepting connections'); } catch { return false; } });
    // The app role must obey table permissions so real failed-storage tests
    // exercise the same admission path. The private password travels on stdin.
    execFileSync('docker', ['exec', '-i', state.containers.postgres.name, 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'canvas_admin', '-d', 'canvas_source'], {
      input: `CREATE ROLE canvas_source LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${password}';\nALTER DATABASE canvas_source OWNER TO canvas_source;\nALTER SCHEMA public OWNER TO canvas_source;\n`,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    await container(state, 'source', ['--network', internal, '--network-alias', 'source', '--memory', '1g', '--cpus', '1.5', '--mount', `type=volume,source=${state.volumes.cas.name},target=/var/lib/canvas/cas`, '--mount', `type=volume,source=${state.volumes.projection.name},target=/workspace/repo`, '--mount', `type=bind,source=${state.private.sourceConfig},target=/run/canvas/source.json,readonly`, '-e', 'SOURCE_CONFIG_FILE=/run/canvas/source.json'], images.source.id);
    await until('Source authority', 60000, async () => { try { const payload = JSON.parse(docker('exec', state.containers.source.name, 'node', '-e', 'fetch("http://127.0.0.1:8080/health").then(r=>r.json()).then(v=>console.log(JSON.stringify(v)))')); return payload.runId === runId && payload.ready === true; } catch { return false; } });
    await container(state, 'gateway', ['--network', edge, '--memory', '256m', '--cpus', '0.5', '-p', `127.0.0.1:${port}:4312`, '--mount', `type=bind,source=${state.private.gatewayConfig},target=/run/canvas/gateway.json,readonly`, '-e', 'GATEWAY_CONFIG_FILE=/run/canvas/gateway.json'], images.gateway.id);
    docker('network', 'connect', internal, state.containers.gateway.name);
    await until('Source proof gateway', 20000, async () => { try { const r = await request(state, '/__source-proof/health'); return r.status === 200 && JSON.parse(r.bytes).runId === runId; } catch { return false; } });
    await seed(state);
    const writableProjection = variant === 'writable-mount';
    await container(state, 'theia', ['--network', internal, '--network-alias', 'theia', '--memory', '3g', '--cpus', '1.5', '--mount', `type=volume,source=${state.volumes.projection.name},target=/workspace/repo${writableProjection ? '' : ',readonly'}`, '-e', 'CANVAS_COLLABORATIVE_SOURCE=1', '-e', 'CANVAS_SOURCE_PROOF_INSTRUMENTATION=1', '-e', `CANVAS_SOURCE_PROOF_VARIANT=${writableProjection ? 'none' : variant}`, '--entrypoint', 'node'], images.theia.id, ['/opt/canvas/theia/source-entrypoint.mjs']);
    await until('Actual Theia backend', 90000, async () => { try { return docker('exec', state.containers.theia.name, 'node', '-e', 'fetch("http://127.0.0.1:3001/__canvas-source/config").then(async r=>{console.log(r.status);if(!r.ok)process.exitCode=1})') === '200'; } catch { return false; } });
    const actual = owned(state, 'container', state.containers.theia);
    if (!actual.Mounts.some(mount => mount.Destination === '/workspace/repo' && mount.Name === state.volumes.projection.name && mount.RW === writableProjection)) throw new Error('Theia canonical mount does not match the explicit private proof mode');
    state.status = 'ready'; await writeState(state);
    console.log(JSON.stringify({ runId, origin: state.origin, statePath, status: state.status, variant, commit: images.source.commit }));
  } catch (error) {
    state.status = 'failed'; state.failure = { message: error.message.slice(0, 300), at: new Date().toISOString() }; await writeState(state);
    console.error(`Start failed. Retained owned state: ${statePath}. Use status/logs/stop with this exact path.`); throw error;
  }
} else if (action === 'status') {
  const state = await readState(), containers = {};
  await reconcileOwnedResources(state);
  for (const [role, item] of Object.entries(state.containers)) {
    if (item.removedAt) { containers[role] = { removedAt: item.removedAt }; continue; }
    const actual = owned(state, 'container', item);
    containers[role] = { id: actual.Id, image: actual.Image, running: actual.State.Running, pid: actual.State.Pid, mounts: actual.Mounts.map(({ Type, Name, Destination, RW }) => ({ Type, Name, Destination, RW })), ports: actual.NetworkSettings.Ports, networks: Object.keys(actual.NetworkSettings.Networks) };
  }
  console.log(JSON.stringify({ runId: state.runId, status: state.status, variant: state.variant, origin: state.origin, scope: state.scope, images: state.images, containers }, null, 2));
} else if (action === 'logs') {
  const state = await readState();
  await reconcileOwnedResources(state);
  const config = JSON.parse(await readFile(state.private.sourceConfig, 'utf8'));
  const adminPassword = await readFile(state.private.postgresPassword, 'utf8');
  const redact = text => [config.proofKey, config.database.password, adminPassword].filter(Boolean).reduce((value, secret) => value.split(secret).join('[REDACTED]'), text).replace(/canvas_source_proof=[^;\s"']+/g, 'canvas_source_proof=[REDACTED]');
  const destination = resolve(process.argv[4] || `${directory}/logs`); await mkdir(destination, { recursive: true });
  const observations = [];
  for (const [role, item] of Object.entries(state.containers)) {
    if (item.removedAt) continue;
    owned(state, 'container', item);
    const result = spawnSync('docker', ['logs', '--timestamps', item.id], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    await writeFile(resolve(destination, `${role}.stdout.log`), redact(result.stdout || ''));
    await writeFile(resolve(destination, `${role}.stderr.log`), redact(result.stderr || ''));
    observations.push({ role, containerId: item.id, exitCode: result.status, signal: result.signal, error: result.error?.code || null, complete: result.status === 0 && !result.signal && !result.error });
  }
  await writeFile(resolve(destination, 'collection.json'), JSON.stringify({ runId: state.runId, streamsSeparated: true, observations }, null, 2) + '\n');
  if (observations.some(item => !item.complete)) throw new Error('Incomplete container log collection; retained both streams and failure metadata');
  console.log(JSON.stringify({ runId: state.runId, logs: destination }));
} else if (action === 'stop') {
  const state = await readState();
  await reconcileOwnedResources(state);
  for (const role of ['gateway', 'theia', 'source', 'postgres', 'volume-init']) { const item = state.containers[role]; if (!item || item.removedAt) continue; owned(state, 'container', item); docker('rm', '-f', item.id); item.removedAt = new Date().toISOString(); await writeState(state); }
  for (const item of Object.values(state.networks)) { if (item.removedAt) continue; owned(state, 'network', item); docker('network', 'rm', item.id); item.removedAt = new Date().toISOString(); await writeState(state); }
  if (process.argv.includes('--remove-data')) for (const item of Object.values(state.volumes)) { if (item.removedAt) continue; owned(state, 'volume', item); docker('volume', 'rm', item.name); item.removedAt = new Date().toISOString(); await writeState(state); }
  state.status = 'stopped'; await writeState(state);
  console.log(JSON.stringify({ runId: state.runId, status: state.status, retainedData: !process.argv.includes('--remove-data'), statePath }));
} else throw new Error('Usage: source-collaboration.mjs start|status|logs|stop STATE_PATH [LOG_DIRECTORY|--remove-data]');
