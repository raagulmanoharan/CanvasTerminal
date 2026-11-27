import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createGateway } from './gateway.mjs';

// Boundary tests use small HTTP fixtures, not the real source authority/Theia.
// They cannot qualify ARCH-02 runtime, membership persistence or collaboration.
const scope = { tenantId: 'tenant', roomId: 'room', workspaceId: 'shared' };
async function listen(server) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); return server.address().port; }
function own(server) {
  const sockets = new Set(); server.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  return async () => { for (const socket of sockets) socket.destroy(); if (server.listening) await new Promise(resolve => server.close(resolve)); };
}
async function fixture(t) {
  const state = { authorized: true, role: 'owner', scope, sourceRequests: [], nativeRequests: [], upgrades: [], delayIntrospection: null, dripIntrospection: false };
  const source = http.createServer(async (request, response) => {
    state.sourceRequests.push({ path: request.url, headers: request.headers });
    if (request.url === '/__source-proof/session' && request.method === 'GET') {
      if (state.dripIntrospection) {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.write(' ');
        const timer = setInterval(() => response.write(' '), 100);
        response.once('close', () => clearInterval(timer));
        return;
      }
      const wasAuthorized = state.authorized && request.headers.cookie === 'canvas_source_proof=valid';
      const delay = state.delayIntrospection; state.delayIntrospection = null;
      if (delay) await delay();
      response.writeHead(wasAuthorized ? 200 : 403, { 'Content-Type': 'application/json' });
      return response.end(JSON.stringify(wasAuthorized ? { ok: true, value: { userId: 'alice', scope: state.scope, role: state.role, membershipVersion: 1 } } : { ok: false, error: { code: 'revoked', retryable: false, message: 'revoked' } }));
    }
    response.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': ['canvas_source_proof=new; Path=/; HttpOnly; SameSite=Strict', 'theia-connection-token=leak; Path=/', 'canvas_source_proof=domain; Domain=.localhost; Path=/', 'canvas_source_proof=spaced; Domain =shared.ide.localhost; Path=/'] });
    response.end(JSON.stringify({ path: request.url }));
  });
  const native = http.createServer((request, response) => {
    state.nativeRequests.push({ path: request.url, headers: request.headers });
    response.writeHead(200, { 'Content-Type': 'text/plain', 'Set-Cookie': ['theia-connection-token=native-new; Path=/', 'canvas_source_proof=leak; Path=/', 'theia-connection-token=domain; Domain=.localhost; Path=/', 'theia-connection-token=spaced; Domain =shared.ide.localhost; Path=/'] });
    if (request.url === '/stream') { response.write('first'); return; }
    response.end('actual proxy reached the native HTTP fixture');
  });
  for (const [destination, server] of [['source', source], ['theia', native]]) server.on('upgrade', (request, socket) => {
    state.upgrades.push({ destination, headers: request.headers, path: request.url });
    const accept = createHash('sha1').update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  });
  const stopSource = own(source), stopNative = own(native);
  const sourcePort = await listen(source), nativePort = await listen(native);
  // Reserve a local port, then transfer it to the proof gateway with an exact origin.
  const reservation = http.createServer(); const port = await listen(reservation); await new Promise(resolve => reservation.close(resolve));
  const origin = `http://shared.ide.localhost:${port}`;
  const gateway = createGateway({ runId: 'gateway-boundary-test', scope, origin, source: { hostname: '127.0.0.1', port: sourcePort }, theia: { hostname: '127.0.0.1', port: nativePort } });
  gateway.server.listen(port, '127.0.0.1'); await once(gateway.server, 'listening');
  t.after(async () => { await gateway.close(); await stopSource(); await stopNative(); });
  const headers = { host: `shared.ide.localhost:${port}`, origin, cookie: 'canvas_source_proof=valid; theia-connection-token=native; unrelated=private', authorization: 'Bearer must-not-forward', 'x-forwarded-user': 'owner', 'x-canvas-internal': 'forged' };
  function request(path, options = {}) {
    return new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, path, method: options.method || 'GET', headers: { ...headers, ...options.headers } }, res => {
        let body = ''; res.on('data', part => body += part); res.on('error', reject); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      }); req.on('error', reject); req.end(options.body);
    });
  }
  function upgrade(path = '/socket.io/?EIO=4&transport=websocket', extra = {}) {
    return new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, path, headers: { ...headers, connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-key': 'MDEyMzQ1Njc4OWFiY2RlZg==', 'sec-websocket-version': '13', ...extra } });
      req.on('upgrade', (res, socket) => { socket.on('error', () => {}); resolve({ status: res.statusCode, socket }); });
      req.on('response', res => { res.resume(); resolve({ status: res.statusCode }); }); req.on('error', reject); req.end();
    });
  }
  return { state, request, upgrade, headers, port, origin, source, gateway };
}

test('native/source requests and response cookies remain separated', async t => {
  const f = await fixture(t);
  const native = await f.request('/'); assert.equal(native.status, 200);
  assert.equal(f.state.nativeRequests[0].headers.cookie, 'theia-connection-token=native');
  for (const name of ['authorization', 'x-forwarded-user', 'x-canvas-internal']) assert.equal(f.state.nativeRequests[0].headers[name], undefined);
  assert.deepEqual(native.headers['set-cookie'], ['theia-connection-token=native-new; Path=/']);
  const source = await f.request('/api/v1/workspaces/shared/source/blobs/abc', { headers: { 'x-content-sha256': 'abc' } });
  assert.equal(source.status, 200);
  const received = f.state.sourceRequests.at(-1); assert.equal(received.headers.cookie, 'canvas_source_proof=valid');
  assert.equal(received.headers['x-content-sha256'], 'abc'); assert.equal(received.headers.authorization, undefined);
  assert.deepEqual(source.headers['set-cookie'], ['canvas_source_proof=new; Path=/; HttpOnly; SameSite=Strict']);
});

test('host, origin, duplicate cookies and unauthenticated native access fail closed', async t => {
  const f = await fixture(t);
  assert.equal((await f.request('/', { headers: { host: 'wrong.localhost' } })).status, 403);
  assert.equal((await f.request('/', { headers: { origin: 'http://foreign.localhost' } })).status, 403);
  assert.equal((await f.request('/__source-proof/session', { method: 'POST', headers: { origin: '' }, body: '{}' })).status, 403);
  assert.equal((await f.request('/', { headers: { cookie: '' } })).status, 401);
  assert.equal((await f.request('/', { headers: { cookie: 'canvas_source_proof=valid; canvas_source_proof=valid' } })).status, 401);
  assert.equal(f.state.nativeRequests.length, 0);
  assert.equal((await f.request('/', { headers: { cookie: '', accept: 'text/html' } })).headers.location, '/__source-proof/login');
});

test('native and source WebSocket handshakes preserve only their own credentials', async t => {
  const f = await fixture(t);
  const a = await f.upgrade(); assert.equal(a.status, 101); t.after(() => a.socket.destroy());
  const b = await f.upgrade('/source-sync'); assert.equal(b.status, 101); t.after(() => b.socket.destroy());
  assert.equal(f.state.upgrades[0].headers.cookie, 'theia-connection-token=native');
  assert.equal(f.state.upgrades[1].headers.cookie, 'canvas_source_proof=valid');
  for (const item of f.state.upgrades) { assert.equal(item.headers.authorization, undefined); assert.equal(item.headers['x-forwarded-user'], undefined); }
  assert.equal((await f.upgrade('/source-sync', { origin: 'http://foreign.localhost' })).status, 403);
  assert.equal((await f.upgrade('/api/v1/workspaces/shared/source/events')).status, 403);
});

test('already-open native/source sockets and native HTTP streams close after revocation', { timeout: 7000 }, async t => {
  const f = await fixture(t);
  const a = await f.upgrade(), b = await f.upgrade('/source-sync');
  const aClosed = once(a.socket, 'close'), bClosed = once(b.socket, 'close');
  const streamClosed = new Promise((resolve, reject) => {
    const request = http.get({ hostname: '127.0.0.1', port: f.port, path: '/stream', headers: f.headers }, response => {
      response.on('error', () => {}); response.once('data', () => { f.state.authorized = false; }); response.once('close', resolve);
    }); request.on('error', reject);
  });
  await Promise.all([aClosed, bClosed, streamClosed]);
  assert.equal((await f.request('/')).status, 401);
});

test('a delayed stale introspection response cannot revive an invalidated pending connection', { timeout: 7000 }, async t => {
  const f = await fixture(t);
  let release, arrived;
  const arrival = new Promise(resolve => { arrived = resolve; });
  f.state.delayIntrospection = () => { arrived(); return new Promise(resolve => { release = resolve; }); };
  const pending = f.upgrade().then(value => ({ value }), error => ({ error }));
  await arrival; f.state.authorized = false;
  const result = await pending;
  release();
  assert.ok(result.error || result.value.status !== 101);
  assert.equal(f.state.upgrades.length, 0);
});

test('source failure returns a retryable typed error without leaking upstream details', async t => {
  const f = await fixture(t);
  f.source.closeAllConnections(); await new Promise(resolve => f.source.close(resolve));
  const result = await f.request('/api/v1/workspaces/shared/source/snapshot');
  assert.equal(result.status, 503);
  assert.deepEqual(JSON.parse(result.body), { ok: false, error: { code: 'storage_unavailable', retryable: true, message: 'storage_unavailable' } });
});


test('viewers cannot enter the native executable workbench', async t => {
  const f = await fixture(t); f.state.role = 'viewer';
  assert.equal((await f.request('/')).status, 403);
  assert.equal((await f.upgrade()).status, 403);
  assert.equal(f.state.nativeRequests.length, 0);
  assert.equal(f.state.upgrades.length, 0);
  assert.equal((await f.request('/api/v1/workspaces/shared/source/snapshot')).status, 200);
  const readOnly = await f.upgrade('/source-sync');
  assert.equal(readOnly.status, 101); readOnly.socket.destroy();
});

test('downgrade closes native execution access while preserving authorized source reads', { timeout: 7000 }, async t => {
  const f = await fixture(t);
  const native = await f.upgrade(), source = await f.upgrade('/source-sync');
  const closed = once(native.socket, 'close');
  f.state.role = 'viewer';
  await closed;
  assert.equal(source.socket.destroyed, false);
  assert.equal((await f.request('/')).status, 403);
  assert.equal((await f.request('/api/v1/workspaces/shared/source/snapshot')).status, 200);
  source.socket.destroy();
});

test('native access matches the full configured tenant and room scope', async t => {
  const f = await fixture(t);
  f.state.scope = { ...scope, tenantId: 'other-tenant' };
  assert.equal((await f.request('/')).status, 401);
  f.state.scope = { ...scope, roomId: 'other-room' };
  assert.equal((await f.upgrade()).status, 401);
  assert.equal(f.state.nativeRequests.length, 0);
  assert.equal(f.state.upgrades.length, 0);
});

test('authentication has an absolute deadline and slow checks cannot suppress later polls', { timeout: 6000 }, async t => {
  const f = await fixture(t);
  const native = await f.upgrade();
  const started = performance.now();
  const closed = new Promise(resolve => native.socket.once('close', resolve));
  f.state.dripIntrospection = true;
  await new Promise(resolve => setTimeout(resolve, 2200));
  assert.ok(f.state.sourceRequests.filter(r => r.path === '/__source-proof/session').length >= 3, 'later poll must start while an earlier response is still pending');
  await closed;
  assert.ok(performance.now() - started < 3600, 'slow body must not extend the one-second interval plus two-second deadline');
});
