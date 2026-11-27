import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { SOURCE_COOKIE, decodeResult, decodeSessionInfo, decodeScope, sameScope } from '../../../packages/source-runtime/index.js';

// A private architecture-proof proxy. Authentication belongs to the real source
// service; Theia never receives that service's session credential.
export { SOURCE_COOKIE };
const THEIA_COOKIE = 'theia-connection-token';
const ordinaryHeaders = new Set(['accept', 'accept-language', 'content-type', 'content-length', 'content-encoding', 'if-none-match', 'if-modified-since', 'range', 'if-range', 'cache-control', 'pragma', 'user-agent', 'origin']);
const websocketHeaders = new Set(['sec-websocket-key', 'sec-websocket-version', 'sec-websocket-protocol', 'sec-websocket-extensions']);
const hopHeaders = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade']);

function cookieValue(request, name) {
  const matches = (request.headers.cookie || '').split(';').map(x => x.trim()).filter(x => x.startsWith(`${name}=`));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(name.length + 1);
  return value && !/[\x00-\x20\x7f;]/.test(value) ? `${name}=${value}` : null;
}
function reject(response, status, code) {
  if (response.destroyed) return;
  if (response.headersSent) return response.destroy();
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify({ ok: false, error: { code, retryable: status === 503, message: code } }));
}
function rejectSocket(socket, status = 403) {
  if (!socket.destroyed) socket.end(`HTTP/1.1 ${status} Rejected\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`);
}
function validateConfig(config) {
  const origin = new URL(config.origin);
  if (origin.protocol !== 'http:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash || !(['localhost', '127.0.0.1'].includes(origin.hostname) || origin.hostname.endsWith('.localhost'))) throw new Error('Gateway requires an explicit local proof origin');
  if (origin.origin !== config.origin || !config.runId) throw new Error('Invalid gateway proof identity');
  for (const target of [config.source, config.theia]) {
    if (!target || typeof target.hostname !== 'string' || !/^[A-Za-z0-9.-]+$/.test(target.hostname) || !Number.isInteger(target.port) || target.port < 1 || target.port > 65535) throw new Error('Invalid configured upstream');
  }
  return { ...config, scope: decodeScope(config.scope), authority: origin.host };
}
function requestHeaders(request, config, destination, upgrade = false) {
  const headers = { host: config.authority };
  for (const [name, value] of Object.entries(request.headers)) {
    if (ordinaryHeaders.has(name) || (upgrade && websocketHeaders.has(name)) || (destination === 'source' && name === 'x-content-sha256')) headers[name] = value;
  }
  const cookie = cookieValue(request, destination === 'source' ? SOURCE_COOKIE : THEIA_COOKIE);
  if (cookie) headers.cookie = cookie;
  if (upgrade) { headers.connection = 'Upgrade'; headers.upgrade = 'websocket'; }
  return headers;
}
function responseHeaders(headers, destination, upgrade = false) {
  const output = {};
  for (const [name, value] of Object.entries(headers)) if (!hopHeaders.has(name) && name !== 'set-cookie') output[name] = value;
  const name = destination === 'source' ? SOURCE_COOKIE : THEIA_COOKIE;
  const cookies = headers['set-cookie'] || [];
  const allowed = (Array.isArray(cookies) ? cookies : [cookies]).filter(value => value.startsWith(`${name}=`) && !value.split(';').slice(1).some(attribute => attribute.split('=', 1)[0].trim().toLowerCase() === 'domain'));
  if (allowed.length) output['set-cookie'] = allowed;
  if (upgrade) { output.connection = 'Upgrade'; output.upgrade = 'websocket'; }
  return output;
}
const loginPage = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Collaborative source proof</title><style>body{max-width:34rem;margin:10vh auto;padding:1rem;background:#121720;color:#e8edf4;font:17px system-ui}label,input,select,button{display:block}input,select,button{box-sizing:border-box;width:100%;padding:.7rem;margin:.5rem 0 1.3rem}p{line-height:1.5;color:#b9c6d5}button{cursor:pointer}</style><h1>Collaborative source proof</h1><p>Two independent people, one source workspace. This local architecture proof uses a private fixture key.</p><form><label>Person<select name="principal"><option value="alice">Alice · owner</option><option value="bob">Bob · editor</option><option value="vera">Vera · viewer</option></select></label><label>Fixture key<input name="proofKey" type="password" required autocomplete="off"></label><button>Open workspace</button><p role="status"></p></form><script>document.querySelector('form').addEventListener('submit',async event=>{event.preventDefault();const button=event.target.querySelector('button');button.disabled=true;try{const response=await fetch('/__source-proof/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(event.target)))});if(!response.ok)throw new Error('Sign in rejected');location.assign('/');}catch{document.querySelector('[role=status]').textContent='Sign in failed. Check the fixture key and service availability.';}finally{button.disabled=false;}});</script></html>`;

export function createGateway(input) {
  const config = validateConfig(input);
  const active = new Set();
  const openSockets = new Set();
  let closing = false;
  function route(request) {
    if (request.headers.host !== config.authority || !request.url?.startsWith('/') || request.url.startsWith('//') || request.url.includes('\\')) return null;
    const url = new URL(request.url, config.origin);
    if (url.origin !== config.origin) return null;
    const origin = request.headers.origin;
    if (origin && origin !== config.origin) return null;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && origin !== config.origin) return null;
    const destination = url.pathname.startsWith('/api/v1/') || url.pathname === '/__source-proof/session' || url.pathname === '/source-sync' ? 'source' : 'theia';
    return { url, destination };
  }
  function session(cookie) {
    if (!cookie) return Promise.resolve(null);
    return new Promise(resolveSession => {
      let settled = false, deadline;
      const finish = value => { if (!settled) { settled = true; clearTimeout(deadline); resolveSession(value); } };
      const request = http.request({ hostname: config.source.hostname, port: config.source.port, method: 'GET', path: '/__source-proof/session', headers: { host: config.authority, cookie, origin: config.origin }, timeout: 2000 }, response => {
        let body = '', bytes = 0;
        response.on('data', chunk => { bytes += chunk.length; if (bytes > 8192) { response.destroy(); finish(null); } else body += chunk; });
        response.on('error', () => finish(null));
        response.on('end', () => {
          try {
            const data = decodeResult(JSON.parse(body), decodeSessionInfo);
            if (response.statusCode !== 200 || !data.ok || !sameScope(data.value.scope, config.scope)) return finish(null);
            finish(data.value);
          } catch { finish(null); }
        });
      });
      // Socket timeouts measure inactivity. A slow response body must not extend
      // the membership deadline or keep an old upgraded connection authorized.
      deadline = setTimeout(() => { request.destroy(); finish(null); }, 2000);
      deadline.unref();
      request.on('timeout', () => { request.destroy(); finish(null); });
      request.on('error', () => finish(null));
      request.end();
    });
  }
  function track(cookie, destroy, native = false) {
    const item = { cookie, destroy, native };
    active.add(item);
    return () => active.delete(item);
  }
  async function revalidate() {
    if (closing || !active.size) return;
    // Start bounded checks on every tick, even if an earlier check is slow.
    // At most the deadline's worth of polls overlap; old successes never add
    // removed entries back, and one slow session cannot postpone another poll.
    const byCookie = new Map();
    for (const item of active) { const list = byCookie.get(item.cookie) || []; list.push(item); byCookie.set(item.cookie, list); }
    await Promise.allSettled([...byCookie].map(async ([cookie, items]) => {
      const current = await session(cookie);
      for (const item of items) if (active.has(item) && (!current || (item.native && current.role === 'viewer'))) { active.delete(item); item.destroy(); }
    }));
  }
  async function handle(request, response) {
    const match = route(request);
    if (!match) return reject(response, 403, 'forbidden');
    const { pathname } = match.url;
    if (pathname === '/__source-proof/health' && request.method === 'GET') {
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return response.end(JSON.stringify({ service: 'ARCH-02 gateway', runId: config.runId }));
    }
    if (pathname === '/__source-proof/login' && request.method === 'GET') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
      return response.end(loginPage);
    }
    if (pathname === '/source-sync') return reject(response, 426, 'invalid_source_update');
    if (pathname.startsWith('/__source-proof/') && pathname !== '/__source-proof/session') return reject(response, 404, 'invalid_source_update');
    const cookie = cookieValue(request, SOURCE_COOKIE);
    let authorized = true;
    if (match.destination === 'theia') {
      const untrackPending = track(cookie, () => response.destroy(), true);
      let identity;
      try { identity = await session(cookie); } finally { untrackPending(); }
      authorized = Boolean(identity);
      if (identity?.role === 'viewer') return reject(response, 403, 'forbidden');
    }
    if (!authorized) {
      if (request.method === 'GET' && pathname === '/' && request.headers.accept?.includes('text/html')) {
        response.writeHead(303, { location: '/__source-proof/login', 'Cache-Control': 'no-store' }); return response.end();
      }
      return reject(response, 401, 'forbidden');
    }
    if (request.aborted || response.destroyed || closing) return;
    const target = config[match.destination];
    const upstream = http.request({ hostname: target.hostname, port: target.port, path: request.url, method: request.method, headers: requestHeaders(request, config, match.destination) }, incoming => {
      if (response.destroyed) return incoming.destroy();
      response.writeHead(incoming.statusCode, responseHeaders(incoming.headers, match.destination));
      incoming.on('error', () => response.destroy());
      incoming.pipe(response);
    });
    const untrack = match.destination === 'theia' ? track(cookie, () => { upstream.destroy(); response.destroy(); }, true) : () => {};
    response.on('close', () => { untrack(); if (!response.writableEnded) upstream.destroy(); });
    request.on('aborted', () => upstream.destroy());
    upstream.on('error', () => { untrack(); reject(response, 503, 'storage_unavailable'); });
    request.pipe(upstream);
  }
  const server = http.createServer({ maxHeaderSize: 16 * 1024 }, (request, response) => { handle(request, response).catch(() => reject(response, 400, 'invalid_source_update')); });
  server.on('connection', socket => { openSockets.add(socket); socket.on('close', () => openSockets.delete(socket)); });
  server.on('clientError', (_error, socket) => rejectSocket(socket, 400));
  server.on('upgrade', (request, socket, head) => {
    (async () => {
      const match = route(request);
      if (!match || request.headers.origin !== config.origin || request.method !== 'GET' || request.headers.upgrade?.toLowerCase() !== 'websocket') return rejectSocket(socket);
      if (match.destination === 'source' && match.url.pathname !== '/source-sync') return rejectSocket(socket);
      if (match.url.pathname.startsWith('/__source-proof/')) return rejectSocket(socket);
      const cookie = cookieValue(request, SOURCE_COOKIE);
      const native = match.destination === 'theia';
      const untrackPending = track(cookie, () => socket.destroy(), native);
      let identity;
      try { identity = await session(cookie); } finally { untrackPending(); }
      if (!identity) return rejectSocket(socket, 401);
      if (native && identity.role === 'viewer') return rejectSocket(socket, 403);
      if (socket.destroyed || closing) return;
      const target = config[match.destination];
      const upstream = http.request({ hostname: target.hostname, port: target.port, path: request.url, method: 'GET', headers: requestHeaders(request, config, match.destination, true) });
      let upstreamSocket;
      const untrack = track(cookie, () => { upstream.destroy(); upstreamSocket?.destroy(); socket.destroy(); }, native);
      socket.on('close', () => { untrack(); upstream.destroy(); upstreamSocket?.destroy(); });
      socket.on('error', () => { upstream.destroy(); upstreamSocket?.destroy(); });
      upstream.on('upgrade', (response, connected, firstBytes) => {
        upstreamSocket = connected;
        upstream.setTimeout(0); connected.setTimeout(0);
        if (socket.destroyed || closing) return connected.destroy();
        const headers = responseHeaders(response.headers, match.destination, true);
        socket.write(`HTTP/1.1 ${response.statusCode} Switching Protocols\r\n${Object.entries(headers).flatMap(([name, value]) => (Array.isArray(value) ? value : [value]).map(item => `${name}: ${item}`)).join('\r\n')}\r\n\r\n`);
        if (firstBytes.length) socket.write(firstBytes);
        if (head.length) connected.write(head);
        connected.on('error', () => socket.destroy());
        connected.on('close', () => socket.destroy());
        socket.pipe(connected).pipe(socket);
      });
      upstream.on('response', response => { response.resume(); untrack(); rejectSocket(socket, response.statusCode || 502); });
      upstream.on('error', () => { untrack(); rejectSocket(socket, 503); });
      upstream.setTimeout(5000, () => { upstream.destroy(); socket.destroy(); });
      upstream.end();
    })().catch(() => rejectSocket(socket, 400));
  });
  const timer = setInterval(() => { void revalidate(); }, 1000);
  timer.unref();
  return {
    server,
    async close() {
      closing = true; clearInterval(timer);
      for (const item of active) item.destroy(); active.clear();
      for (const socket of openSockets) socket.destroy();
      if (server.listening) await new Promise(resolveClose => server.close(resolveClose));
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const config = JSON.parse(await readFile(process.env.GATEWAY_CONFIG_FILE, 'utf8'));
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) throw new Error('Invalid gateway port');
  const gateway = createGateway(config);
  gateway.server.listen(config.port, '0.0.0.0', () => console.log(JSON.stringify({ service: 'ARCH-02 private gateway', runId: config.runId, port: config.port })));
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { void gateway.close().then(() => process.exit(0)); });
}
