import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createGateway } from '/workspace/canvas-ide-source-orchestration/proofs/source-collaboration/gateway/gateway.mjs';

const observations = [];
const target = '/workspace/canvas-ide-source-orchestration';
const artifact = process.env.CANVAS_GATEWAY_Q_OBSERVATIONS || '/tmp/canvas-arch02-gateway-independent-current-observations.json';
const scope = { tenantId: 'tenant', roomId: 'room', workspaceId: 'shared' };
function save() {
  writeFileSync(artifact, JSON.stringify({ boundary: 'Real local HTTP/TCP proxy fixtures only; no actual Theia, source authority, provider, browser or ARCH-02 qualification.',
    gatewaySha256: createHash('sha256').update(readFileSync(`${target}/proofs/source-collaboration/gateway/gateway.mjs`)).digest('hex'), observations }, null, 2) + '\n');
}
function observe(value) { observations.push(value); save(); }
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
// Deliberate proxy revocation emits IncomingMessage 'error: aborted' before
// 'close'. events.once(..., 'close') rejects on that expected error, so wait
// explicitly for the required close event while retaining the error listener.
const closed = stream => new Promise(resolve => stream.once('close', resolve));
async function listen(server) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); return server.address().port; }
function own(server) {
  const sockets = new Set();
  server.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
  return async () => { for (const socket of sockets) socket.destroy(); if (server.listening) await new Promise(resolve => server.close(resolve)); };
}
async function fixture(t) {
  const state = { scope: { ...scope }, role: 'editor', authorized: true, nativeHits: [], sourceHits: [], upgrades: [], introspections: 0,
    introspectionMode: 'normal', delayOnce: null, cookieDomainWhitespace: false, timers: new Set() };
  const source = http.createServer(async (request, response) => {
    state.sourceHits.push({ path: request.url, headers: request.headers });
    if (request.url === '/__source-proof/session' && request.method === 'GET') {
      state.introspections++;
      const captured = { authorized: state.authorized && request.headers.cookie === 'canvas_source_proof=q-fixture',
        value: { userId: 'q-user', scope: { ...state.scope }, role: state.role, membershipVersion: 7 } };
      if (state.delayOnce) { const callback = state.delayOnce; state.delayOnce = null; await callback(); }
      if (state.introspectionMode === 'trickle') {
        response.writeHead(200, { 'content-type': 'application/json' }); response.write('{');
        const timer = setInterval(() => response.write(' '), 200); state.timers.add(timer);
        response.on('close', () => { clearInterval(timer); state.timers.delete(timer); });
        return;
      }
      response.writeHead(captured.authorized ? 200 : 403, { 'content-type': 'application/json' });
      return response.end(JSON.stringify(captured.authorized ? { ok: true, value: captured.value } : { ok: false, error: { code: 'revoked', retryable: false, message: 'revoked' } }));
    }
    response.writeHead(200, { 'content-type': 'application/json', 'set-cookie': [
      'canvas_source_proof=fresh-fixture; Path=/; HttpOnly',
      'theia-connection-token=wrong-destination; Path=/',
      ...(state.cookieDomainWhitespace ? ['canvas_source_proof=wide-fixture; Domain =shared.ide.localhost; Path=/'] : []),
    ] });
    response.end(JSON.stringify({ fixture: 'source', path: request.url }));
  });
  const native = http.createServer((request, response) => {
    state.nativeHits.push({ path: request.url, headers: request.headers });
    response.writeHead(200, { 'content-type': 'text/plain', 'set-cookie': [
      'theia-connection-token=native-fresh; Path=/',
      'canvas_source_proof=wrong-destination; Path=/',
      ...(state.cookieDomainWhitespace ? ['theia-connection-token=wide-fixture; Domain =shared.ide.localhost; Path=/'] : []),
    ] });
    response.write('native-fixture-reached');
    if (request.url !== '/stream') response.end();
  });
  for (const [destination, server] of [['source', source], ['native', native]]) server.on('upgrade', (request, socket) => {
    state.upgrades.push({ destination, headers: request.headers });
    socket.on('error', () => {});
    const accept = createHash('sha1').update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  });
  const stopSource = own(source), stopNative = own(native);
  const sourcePort = await listen(source), nativePort = await listen(native);
  const reservation = http.createServer(); const port = await listen(reservation); await new Promise(resolve => reservation.close(resolve));
  const origin = `http://shared.ide.localhost:${port}`;
  const gateway = createGateway({ runId: 'Q-independent-gateway-fixture', scope, origin,
    source: { hostname: '127.0.0.1', port: sourcePort }, theia: { hostname: '127.0.0.1', port: nativePort } });
  gateway.server.listen(port, '127.0.0.1'); await once(gateway.server, 'listening');
  t.after(async () => { for (const timer of state.timers) clearInterval(timer); await gateway.close(); await stopSource(); await stopNative(); });
  const headers = { host: `shared.ide.localhost:${port}`, origin,
    cookie: 'canvas_source_proof=q-fixture; theia-connection-token=q-native-fixture; unrelated=fixture',
    authorization: 'Bearer fixture-must-not-forward', 'x-forwarded-user': 'fixture-forgery', 'x-canvas-internal': 'fixture-forgery' };
  function request(path, extra = {}) {
    return new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, path, headers: { ...headers, ...extra } }, res => {
        let body = ''; res.on('data', part => body += part); res.on('error', reject);
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      }); req.on('error', reject); req.end();
    });
  }
  function upgrade(path, extra = {}) {
    return new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, path, headers: { ...headers, connection: 'Upgrade', upgrade: 'websocket',
        'sec-websocket-key': 'MDEyMzQ1Njc4OWFiY2RlZg==', 'sec-websocket-version': '13', ...extra } });
      req.on('upgrade', (res, socket) => { socket.on('error', () => {}); resolve({ status: res.statusCode, socket }); });
      req.on('response', res => { res.resume(); resolve({ status: res.statusCode }); }); req.on('error', reject); req.end();
    });
  }
  function stream() {
    return new Promise((resolve, reject) => {
      const req = http.get({ hostname: '127.0.0.1', port, path: '/stream', headers }, res => {
        res.on('error', () => {}); res.once('data', () => resolve(res));
      }); req.on('error', reject);
    });
  }
  return { state, request, upgrade, stream, source, native, gateway };
}
const nativePath = '/socket.io/?EIO=4&transport=websocket';

test('independent: each configured scope coordinate guards native HTTP and both upgrade routes', async t => {
  const f = await fixture(t);
  assert.equal((await f.request('/')).status, 200);
  const nativeControl = await f.upgrade(nativePath), sourceControl = await f.upgrade('/source-sync');
  assert.equal(nativeControl.status, 101); assert.equal(sourceControl.status, 101);
  nativeControl.socket.destroy(); sourceControl.socket.destroy();
  const results = [];
  for (const coordinate of ['tenantId', 'roomId', 'workspaceId']) {
    f.state.scope = { ...scope, [coordinate]: `foreign-${coordinate}` };
    const native = await f.request('/'); const nativeWs = await f.upgrade(nativePath); const sourceWs = await f.upgrade('/source-sync');
    results.push({ coordinate, native: native.status, nativeWs: nativeWs.status, sourceWs: sourceWs.status });
    assert.equal(native.status, 401); assert.equal(nativeWs.status, 401); assert.equal(sourceWs.status, 401);
  }
  assert.equal(f.state.nativeHits.length, 1); assert.equal(f.state.upgrades.length, 2);
  observe({ id: 'full-scope', passed: true, results });
});

test('independent: viewer denial covers native assets and commands while source reads stay reachable', async t => {
  const f = await fixture(t); f.state.role = 'viewer';
  for (const path of ['/', '/index.js', '/services', '/stream']) assert.equal((await f.request(path)).status, 403);
  assert.equal((await f.upgrade(nativePath)).status, 403);
  assert.equal((await f.request('/api/v1/workspaces/shared/source/snapshot')).status, 200);
  const source = await f.upgrade('/source-sync'); assert.equal(source.status, 101); source.socket.destroy();
  assert.equal(f.state.nativeHits.length, 0);
  observe({ id: 'BUG-025-viewer', passed: true, nativeHits: 0, sourceReadAllowed: true, boundary: 'Native proxy admission only, no PTY execution attempted.' });
});

test('independent: editor downgrade closes native HTTP and WS but leaves source WS alive across two polls', { timeout: 8000 }, async t => {
  const f = await fixture(t);
  const native = await f.upgrade(nativePath), source = await f.upgrade('/source-sync'), stream = await f.stream();
  const closes = Promise.all([closed(native.socket), closed(stream)]);
  const started = Date.now(); f.state.role = 'viewer'; await closes; await delay(1200);
  assert.equal(source.socket.destroyed, false); assert.equal((await f.request('/')).status, 403);
  assert.equal((await f.request('/api/v1/workspaces/shared/source/snapshot')).status, 200);
  observe({ id: 'BUG-025-downgrade', passed: true, nativeHttpClosed: true, nativeWsClosed: true, sourceWsRemainedOpen: true, elapsedMs: Date.now() - started });
  source.socket.destroy();
});

test('independent: native and source credentials remain distinct on actual forwarded requests', async t => {
  const f = await fixture(t);
  await f.request('/'); await f.request('/api/v1/workspaces/shared/source/snapshot');
  const native = await f.upgrade(nativePath), source = await f.upgrade('/source-sync');
  native.socket.destroy(); source.socket.destroy();
  const nativeRequests = [...f.state.nativeHits, ...f.state.upgrades.filter(item => item.destination === 'native')];
  const sourceRequests = [...f.state.sourceHits, ...f.state.upgrades.filter(item => item.destination === 'source')];
  for (const request of nativeRequests) assert.equal(request.headers.cookie, 'theia-connection-token=q-native-fixture');
  for (const request of sourceRequests) assert.equal(request.headers.cookie, 'canvas_source_proof=q-fixture');
  for (const request of [...nativeRequests, ...sourceRequests]) for (const name of ['authorization', 'x-forwarded-user', 'x-canvas-internal']) assert.equal(request.headers[name], undefined);
  observe({ id: 'credential-separation', passed: true, nativeRequests: nativeRequests.length, sourceRequests: sourceRequests.length, noCredentialValuesRecorded: true });
});

test('independent: a stale owner HTTP admission cannot revive after a newer viewer check', { timeout: 7000 }, async t => {
  const f = await fixture(t); let arrived, release;
  const arrival = new Promise(resolve => { arrived = resolve; });
  f.state.delayOnce = () => { arrived(); return new Promise(resolve => { release = resolve; }); };
  const pending = f.request('/').then(result => ({ result }), error => ({ errorCode: error.code }));
  await arrival; f.state.role = 'viewer';
  const result = await pending; release(); await delay(100);
  assert.ok(result.errorCode || result.result.status === 403); assert.equal(f.state.nativeHits.length, 0);
  observe({ id: 'stale-http-downgrade', passed: true, nativeHits: 0, result });
});

test('independent: revocation closes both upgrade routes and native HTTP', { timeout: 7000 }, async t => {
  const f = await fixture(t); const native = await f.upgrade(nativePath), source = await f.upgrade('/source-sync'), stream = await f.stream();
  const closes = Promise.all([closed(native.socket), closed(source.socket), closed(stream)]);
  const started = Date.now(); f.state.authorized = false; await closes;
  assert.equal((await f.request('/')).status, 401);
  observe({ id: 'active-revoke', passed: true, allThreeClosed: true, elapsedMs: Date.now() - started });
});

test('independent: introspection has an absolute deadline even while an incomplete body trickles', { timeout: 7000 }, async t => {
  const f = await fixture(t); const native = await f.upgrade(nativePath), source = await f.upgrade('/source-sync');
  const started = Date.now(); f.state.introspectionMode = 'trickle';
  await delay(3600);
  const result = { id: 'absolute-introspection-deadline', passed: native.socket.destroyed && source.socket.destroyed,
    nativeWsClosed: native.socket.destroyed, sourceWsClosed: source.socket.destroyed, elapsedMs: Date.now() - started,
    introspectionCalls: f.state.introspections, trickleIntervalMs: 200, claimedMaximumMs: 3000, marginMs: 600 };
  observe(result);
  assert.equal(native.socket.destroyed, true, 'native access must fail closed by the claimed poll + absolute timeout bound');
  assert.equal(source.socket.destroyed, true, 'source socket must fail closed by the same bound');
});

test('independent: Set-Cookie Domain attributes with legal whitespace never cross the proxy', async t => {
  const f = await fixture(t); f.state.cookieDomainWhitespace = true;
  const native = await f.request('/'), source = await f.request('/api/v1/workspaces/shared/source/snapshot');
  const nativeCookies = native.headers['set-cookie'] ?? [], sourceCookies = source.headers['set-cookie'] ?? [];
  const forbidden = [...nativeCookies, ...sourceCookies].filter(value => /;\s*domain\s*=/i.test(value));
  observe({ id: 'host-only-cookie-domain-whitespace', passed: forbidden.length === 0,
    nativeCookieCount: nativeCookies.length, sourceCookieCount: sourceCookies.length, domainAttributesForwarded: forbidden.length,
    fixtureOnlyAttributes: forbidden.map(value => value.slice(value.indexOf(';') + 1)) });
  assert.deepEqual(forbidden, [], 'only host-only destination cookies may be returned');
});
