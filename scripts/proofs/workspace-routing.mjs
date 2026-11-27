import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import net from 'node:net';
import http from 'node:http';

const root = fileURLToPath(new URL('../../', import.meta.url));
const action = process.argv[2] || 'status';
const statePath = resolve(process.argv[3] || `${root}/.local/arch01-state.json`);
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trim();
const readState = async () => JSON.parse(await readFile(statePath, 'utf8'));
const inspect = name => JSON.parse(docker('inspect', name))[0];
function safeResource(state, name) {
  const resource = inspect(name);
  if (resource.Config.Labels?.['org.canvas-ide.proof.run'] !== state.runId) throw new Error(`Resource ownership mismatch: ${name}`);
  return resource;
}
async function assertPortAvailable(port) {
  const probe = net.createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(port, '127.0.0.1', resolve); });
  await new Promise(resolve => probe.close(resolve));
}
async function waitGateway(state) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const observed = await new Promise(resolve => {
      const request = http.get({ hostname: '127.0.0.1', port: state.port, path: '/__proof/health', headers: { Host: `a-g1.ide.localhost:${state.port}` }, timeout: 1000 }, response => {
        let body = ''; response.on('data', chunk => body += chunk); response.on('end', () => { try { resolve(JSON.parse(body)); } catch { resolve(null); } });
      });
      request.on('error', () => resolve(null)); request.on('timeout', () => { request.destroy(); resolve(null); });
    });
    if (observed?.runId === state.runId && observed.service === 'ARCH-01 gateway' && observed.mode === state.mode) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Gateway did not return this run identity; inspect its recorded container logs');
}
async function startGateway(state) {
  const name = `${state.runId}-gateway`;
  const id = docker('run', '-d', '--name', name, '--label', `org.canvas-ide.proof.run=${state.runId}`, '--network', state.edgeNetwork, '--memory', '256m', '--cpus', '0.5', '-p', `127.0.0.1:${state.port}:4311`, '-e', `PROOF_ROUTER_MODE=${state.mode}`, '-e', `PROOF_RUN_ID=${state.runId}`, state.gatewayImageId);
  state.containers.gateway = { name, id };
  state.origins = Object.fromEntries(['a', 'b'].map(workspace => [workspace, { ide: `http://${workspace}-g1.ide.localhost:${state.port}`, preview: `http://${workspace}-g1.preview.localhost:${state.port}` }]));
  await writeFile(statePath, JSON.stringify(state, null, 2));
  docker('network', 'connect', state.network, name);
}
if (action === 'start') {
  try { await readFile(statePath); throw new Error(`Existing state ${statePath}; use its stop command first`); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const port = Number(process.env.ARCH01_PORT || 4321);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid loopback port');
  const mode = process.env.ARCH01_ROUTER_MODE || 'explicit';
  if (!['explicit', 'global-focus-mutant'].includes(mode)) throw new Error('Invalid router mode');
  await assertPortAvailable(port);
  const runId = `arch01-${randomBytes(5).toString('hex')}`;
  const state = { runId, image: 'canvas-arch01-theia:local', imageId: docker('image', 'inspect', 'canvas-arch01-theia:local', '--format', '{{.Id}}'), gatewayImage: 'canvas-arch01-gateway:local', gatewayImageId: docker('image', 'inspect', 'canvas-arch01-gateway:local', '--format', '{{.Id}}'), port, mode, network: `${runId}-net`, edgeNetwork: `${runId}-edge`, containers: {}, createdAt: new Date().toISOString() };
  await mkdir(dirname(statePath), { recursive: true });
  docker('network', 'create', '--internal', '--label', `org.canvas-ide.proof.run=${runId}`, state.network);
  await writeFile(statePath, JSON.stringify(state, null, 2));
  try {
    docker('network', 'create', '--label', `org.canvas-ide.proof.run=${runId}`, state.edgeNetwork);
    for (const workspace of ['a', 'b']) {
      const name = `${runId}-${workspace}`;
      const id = docker('run', '-d', '--name', name, '--label', `org.canvas-ide.proof.run=${runId}`, '--network', state.network, '--network-alias', `workspace-${workspace}`, '--memory', '3g', '--cpus', '1.5', '-e', `CANVAS_WORKSPACE=${workspace}`, state.imageId);
      state.containers[workspace] = { name, id };
      await writeFile(statePath, JSON.stringify(state, null, 2));
    }
    await startGateway(state);
    await writeFile(statePath, JSON.stringify(state, null, 2));
    await waitGateway(state);
    console.log(JSON.stringify({ ...state, statePath }, null, 2));
  } catch (error) {
    console.error(`Start failed; retained state supports scoped cleanup: node scripts/proofs/workspace-routing.mjs stop ${statePath}`);
    throw error;
  }
} else if (action === 'gateway') {
  const state = await readState();
  if (state.containers.gateway) {
    safeResource(state, state.containers.gateway.name);
    docker('rm', '-f', state.containers.gateway.name);
    delete state.containers.gateway;
    await writeFile(statePath, JSON.stringify(state, null, 2));
  }
  state.port = Number(process.env.ARCH01_PORT || state.port);
  if (!Number.isInteger(state.port) || state.port < 1024 || state.port > 65535) throw new Error('Invalid loopback port');
  state.mode = process.env.ARCH01_ROUTER_MODE || 'explicit';
  if (!['explicit', 'global-focus-mutant'].includes(state.mode)) throw new Error('Invalid router mode');
  await assertPortAvailable(state.port);
  state.gatewayImageId = docker('image', 'inspect', state.gatewayImage, '--format', '{{.Id}}');
  if (!state.edgeNetwork) {
    state.edgeNetwork = `${state.runId}-edge`;
    docker('network', 'create', '--label', `org.canvas-ide.proof.run=${state.runId}`, state.edgeNetwork);
  }
  await startGateway(state);
  await writeFile(statePath, JSON.stringify(state, null, 2));
  await waitGateway(state);
  console.log(JSON.stringify(state, null, 2));
} else if (action === 'status') {
  const state = await readState();
  const containers = Object.fromEntries(Object.entries(state.containers).map(([key, item]) => {
    const value = safeResource(state, item.name);
    return [key, { ...item, running: value.State.Running, pid: value.State.Pid, image: value.Image, ports: value.NetworkSettings.Ports, mounts: value.Mounts, networks: Object.keys(value.NetworkSettings.Networks) }];
  }));
  console.log(JSON.stringify({ ...state, containers }, null, 2));
} else if (action === 'logs') {
  const state = await readState();
  for (const [key, item] of Object.entries(state.containers)) {
    safeResource(state, item.name);
    const logs = docker('logs', '--timestamps', item.name);
    await writeFile(resolve(dirname(statePath), `${key}.log`), logs);
  }
  console.log(dirname(statePath));
} else if (action === 'stop') {
  const state = await readState();
  for (const item of Object.values(state.containers)) { safeResource(state, item.name); docker('rm', '-f', item.name); }
  for (const name of [state.network, state.edgeNetwork].filter(Boolean)) {
    const network = JSON.parse(docker('network', 'inspect', name))[0];
    if (network.Labels?.['org.canvas-ide.proof.run'] !== state.runId) throw new Error('Network ownership mismatch');
    docker('network', 'rm', name);
  }
  await rm(statePath);
  console.log(`Removed only resources owned by ${state.runId}`);
} else throw new Error(`Unknown action: ${action}`);
