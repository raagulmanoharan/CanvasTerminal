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

export { fixture };
