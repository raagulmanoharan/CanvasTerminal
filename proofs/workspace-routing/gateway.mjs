import http from 'node:http';
import net from 'node:net';
import { randomBytes, timingSafeEqual } from 'node:crypto';

// Local architecture-proof authentication. Not a production identity provider.
const port = Number(process.env.PORT || 4311);
const mode = process.env.PROOF_ROUTER_MODE || 'explicit';
if (!['explicit', 'global-focus-mutant'].includes(mode)) throw new Error('Invalid router mode');
const targets = Object.freeze({ a: { host: 'workspace-a', generation: 1, principal: 'alice' }, b: { host: 'workspace-b', generation: 1, principal: 'bob' } });
const sessions = new Map();
let focusedWorkspace = 'a';
const credential = principal => `local-arch01-${principal}`;
const equal = (a, b) => typeof a === 'string' && typeof b === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
function targetFor(request) {
  const host = request.headers.host?.split(':')[0];
  const match = /^([ab])-g([1-9][0-9]*)\.(ide|preview)\.localhost$/.exec(host || '');
  if (!match) return null;
  const [, workspaceId, generation, surface] = match;
  if (Number(generation) !== targets[workspaceId].generation) return null;
  return { workspaceId, generation: Number(generation), surface, ...targets[workspaceId] };
}
function sessionFor(request, target) {
  const cookies = Object.fromEntries((request.headers.cookie || '').split(';').map(value => value.trim().split('=')));
  const session = sessions.get(cookies.canvas_arch01);
  if (!session || session.expiresAt < Date.now() || session.workspaceId !== target.workspaceId || session.generation !== target.generation) return null;
  return session;
}
function resolvedPath(request, target) {
  const url = new URL(request.url, 'http://localhost');
  const explicit = /^\/api\/v1\/workspaces\/([^/]+)\/(preview|socket|route)$/.exec(url.pathname);
  if (url.pathname.startsWith('/api/v1/') && !explicit) return null;
  if (explicit && explicit[1] !== target.workspaceId) return null;
  if (url.searchParams.has('workspaceId') && url.searchParams.get('workspaceId') !== target.workspaceId) return null;
  if (url.searchParams.has('generation') && url.searchParams.get('generation') !== String(target.generation)) return null;
  if (explicit?.[2] === 'preview') return { path: '/', port: 3000, kind: 'preview' };
  if (explicit?.[2] === 'socket') {
    url.searchParams.delete('generation'); url.searchParams.delete('workspaceId');
    return { path: `/socket.io/?${url.searchParams}`, port: 3001, kind: 'socket' };
  }
  if (explicit?.[2] === 'route') return { kind: 'route' };
  return { path: request.url, port: target.surface === 'preview' ? 3000 : 3001, kind: target.surface };
}
function headersFor(request, route) {
  const headers = { ...request.headers };
  delete headers.cookie;
  // Preserve the harness's own anti-cross-site connection token only for Theia.
  // The gateway identity cookie and all cookies on preview requests stay private.
  if (route.port === 3001) {
    const nativeCookie = (request.headers.cookie || '').split(';').map(value => value.trim()).filter(value => value.startsWith('theia-connection-token='));
    if (nativeCookie.length === 1) headers.cookie = nativeCookie[0];
  }
  delete headers.authorization;
  delete headers['x-forwarded-for'];
  delete headers['x-forwarded-host'];
  return headers;
}
function reject(response, status, reason) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify({ error: reason }));
}
function originAllowed(request) {
  return !request.headers.origin || request.headers.origin === `http://${request.headers.host}`;
}
const loginPage = `<!doctype html><meta charset="utf-8"><title>ARCH-01 local sign in</title><style>body{max-width:34rem;margin:10vh auto;font:18px system-ui;background:#111827;color:white}input,button{display:block;margin:1rem 0;padding:.7rem}code{color:#9ed9ba}</style><h1>ARCH-01 local proof</h1><p>This is a private fixture identity service. Use the documented local principal for this workspace.</p><form><label>Principal<input name="principal" autocomplete="username" required></label><label>Fixture password<input name="password" type="password" autocomplete="current-password" required></label><button>Sign in</button><p role="status"></p></form><script>document.querySelector('form').onsubmit=async event=>{event.preventDefault();const form=new FormData(event.target);const r=await fetch('/__proof/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(form))});if(r.ok)location.href='/__proof/view';else document.querySelector('[role=status]').textContent='Sign in rejected';}</script>`;
async function handleRequest(request, response) {
  const target = targetFor(request);
  if (!target) return reject(response, 403, 'unknown_workspace_or_generation');
  if (!originAllowed(request)) return reject(response, 403, 'origin_mismatch');
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/favicon.ico' && request.method === 'GET') { response.writeHead(204); return response.end(); }
  if (pathname === '/__proof/health' && request.method === 'GET') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return response.end(JSON.stringify({ service: 'ARCH-01 gateway', runId: process.env.PROOF_RUN_ID, mode }));
  }
  if (pathname === '/__proof/login' && request.method === 'GET') {
    response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' }); return response.end(loginPage);
  }
  if (pathname === '/__proof/session' && request.method === 'POST') {
    let body = '';
    for await (const part of request) { body += part; if (body.length > 4096) return reject(response, 413, 'body_too_large'); }
    let input;
    try { input = JSON.parse(body); } catch { return reject(response, 400, 'invalid_json'); }
    if (!input || typeof input !== 'object' || Array.isArray(input) || typeof input.principal !== 'string' || typeof input.password !== 'string') return reject(response, 400, 'invalid_credentials_shape');
    if (input.principal !== target.principal || !equal(input.password, credential(target.principal))) return reject(response, 403, 'invalid_credentials_or_scope');
    const token = randomBytes(32).toString('hex');
    sessions.set(token, { principal: input.principal, workspaceId: target.workspaceId, generation: target.generation, expiresAt: Date.now() + 60 * 60 * 1000 });
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Set-Cookie': `canvas_arch01=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=3600` });
    return response.end(JSON.stringify({ principal: input.principal, workspaceId: target.workspaceId, generation: target.generation }));
  }
  const session = sessionFor(request, target);
  if (!session) return reject(response, 401, 'unauthorized_scope');
  const route = resolvedPath(request, target);
  if (!route) return reject(response, 403, 'target_scope_mismatch');
  if (pathname === '/__proof/focus' && request.method === 'POST') {
    focusedWorkspace = target.workspaceId;
    response.writeHead(204); return response.end();
  }
  if (pathname === '/__proof/view' && request.method === 'GET' && target.surface === 'ide') {
    response.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
    return response.end(`<!doctype html><html><head><meta charset="utf-8"><title>Workspace ${target.workspaceId.toUpperCase()} · actual Theia</title><style>body{margin:0;background:#14171d;color:#eee;font:14px system-ui}header{height:46px;display:flex;align-items:center;gap:16px;padding:0 18px}button{padding:6px 12px}iframe{width:100%;height:calc(100vh - 46px);border:0}span{margin-left:auto;color:#aeb8c6}</style></head><body><header><b>Workspace ${target.workspaceId.toUpperCase()} · generation ${target.generation}</b><button id="close">Close view</button><button id="open">Reopen view</button><span>ARCH-01 · real Theia · ${session.principal}</span></header><div id="mount"></div><script>const mount=document.getElementById('mount');function open(){if(!mount.firstChild){const frame=document.createElement('iframe');frame.src='/';frame.title='Theia workspace ${target.workspaceId.toUpperCase()}';mount.append(frame)}}document.getElementById('close').onclick=()=>mount.replaceChildren();document.getElementById('open').onclick=open;window.addEventListener('focus',()=>fetch('/__proof/focus',{method:'POST'}));open();</script></body></html>`);
  }
  if (route.kind === 'route') {
    response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return response.end(JSON.stringify({ workspaceId: target.workspaceId, generation: target.generation, principal: session.principal, surface: target.surface, routing: mode }));
  }
  const backend = mode === 'global-focus-mutant' ? targets[focusedWorkspace] : target;
  const upstream = http.request({ hostname: backend.host, port: route.port, path: route.path, method: request.method, headers: headersFor(request, route) }, result => {
    response.writeHead(result.statusCode, result.headers); result.pipe(response);
  });
  upstream.on('error', error => { if (!response.headersSent) reject(response, 502, 'backend_unavailable'); else response.destroy(); console.error('proxy_error', error.code); });
  request.pipe(upstream);
}
const server = http.createServer((request, response) => {
  handleRequest(request, response).catch(error => {
    console.error('request_error', error.name);
    if (!response.headersSent && !response.destroyed) reject(response, 400, 'invalid_request'); else response.destroy();
  });
});
server.on('upgrade', (request, socket, head) => {
  try {
  const target = targetFor(request);
  const route = target && resolvedPath(request, target);
  if (!target || !route || !sessionFor(request, target) || !originAllowed(request) || route.kind === 'route') {
    socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'); return;
  }
  const backend = mode === 'global-focus-mutant' ? targets[focusedWorkspace] : target;
  const upstream = net.connect(route.port, backend.host, () => {
    const headers = headersFor(request, route);
    upstream.write(`${request.method} ${route.path} HTTP/${request.httpVersion}\r\n${Object.entries(headers).map(([key, value]) => `${key}: ${value}`).join('\r\n')}\r\n\r\n`);
    if (head.length) upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
  socket.on('close', () => upstream.destroy());
  } catch {
    socket.end('HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
  }
});
server.listen(port, '0.0.0.0', () => console.log(JSON.stringify({ service: 'ARCH-01 private gateway', port, mode })));
