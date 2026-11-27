#!/usr/bin/env node
// Independent Q runner. Preparation is inert; live execution requires explicit handoff flags.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import http from 'node:http';

const argv = process.argv.slice(2);
const flags = new Map();
for (let i = 0; i < argv.length; i++) {
  assert.ok(argv[i].startsWith('--'), 'Expected named arguments');
  const name = argv[i].slice(2);
  flags.set(name, argv[i + 1]?.startsWith('--') || i + 1 === argv.length ? true : argv[++i]);
}
const usage = {
  runner: 'ARCH-01 independent Q browser/native verification', executionStatus: 'not_run',
  invocation: 'node /tmp/canvas-arch01-independent.mjs --execute --repo PATH --commit FULL_SHA --state FILE --run-id RUN_ID --mode candidate|mutant --out NEW_DIRECTORY [--cleanup]',
  preconditions: ['Frozen commit', 'Explicitly handed-off fresh task-owned containers', 'No preexisting fixture app process', 'Candidate and mutant use separate runs'],
  effectsOnlyWithExecute: ['Two real Chromium processes', 'UI edits and native terminal jobs in handed-off fixture containers', 'Local fixture sessions and HTTP/WS probes', 'Artifacts in the new output directory', 'Optional label-scoped teardown only with --cleanup'],
  boundary: 'Real local Theia routing only. No provider, E2B, collaboration/durable-save or production tenant-security claim.'
};
if (!flags.has('execute')) { console.log(JSON.stringify(usage, null, 2)); process.exit(0); }
for (const key of ['repo','commit','state','run-id','mode','out','theia-image','gateway-image','build-manifest']) assert.equal(typeof flags.get(key), 'string', `--${key} is required`);
assert.match(flags.get('commit'), /^[a-f0-9]{40}$/);
assert.ok(['candidate','mutant'].includes(flags.get('mode')));
const repo = resolve(flags.get('repo'));
const out = resolve(flags.get('out'));
const statePath = resolve(flags.get('state'));
const expectedCommit = flags.get('commit');
const expectedTheiaImage = flags.get('theia-image');
const expectedGatewayImage = flags.get('gateway-image');
const buildManifest = JSON.parse(await readFile(resolve(flags.get('build-manifest')), 'utf8'));
assert.equal(buildManifest.commit, expectedCommit);
assert.equal(buildManifest.sourceUncommitted, false);
assert.equal(shaManifest(buildManifest.files), buildManifest.contextSha256);
function shaManifest(files) { return createHash('sha256').update(JSON.stringify(files)).digest('hex'); }
const mode = flags.get('mode');
const sha = value => createHash('sha256').update(value).digest('hex');
const run = (program, args, options = {}) => execFileSync(program, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 20000, ...options });
const git = (...args) => run('git', args, { cwd: repo }).trim();
assert.equal(git('rev-parse','HEAD'), expectedCommit, 'Frozen source revision changed');
assert.equal(git('diff','--name-only','HEAD'), '', 'Tracked source is dirty');
const state = JSON.parse(await readFile(statePath, 'utf8'));
assert.equal(state.imageId, expectedTheiaImage);
assert.equal(state.gatewayImageId, expectedGatewayImage);
assert.equal(state.runId, flags.get('run-id'), 'Explicit resource handoff does not match');
assert.equal(state.mode, mode === 'candidate' ? 'explicit' : 'global-focus-mutant');
await mkdir(out, { recursive: false });
const report = {
  schemaVersion: 1, verifier: 'Q', scenario: 'ARCH-01', testedCommit: expectedCommit,
  startedAt: new Date().toISOString(), mode, sourceDirty: false, initialGitStatus: git('status','--porcelain'),
  result: 'running', checks: [], timeline: [], browserErrors: [], artifacts: [],
  boundary: usage.boundary, productReleaseGatesPassed: [], architectureProofsVerified: [],
  fixtureAuthentication: 'Public local-only Alice(A)/Bob(B) principals; no production identity claim',
  resources: { runId: state.runId, statePath, port: state.port },
  expectedFailureObserved: false,
  limitations: ['Candidate results require a separate actual-misroute mutant record and independent review before ARCH-01 acceptance.', 'No provider, sandbox, durability, collaboration, capacity or G0 gate is inferred.']
};
report.command = [process.execPath,...process.argv.slice(1)];
const runnerBytes=await readFile(new URL(import.meta.url));
report.runnerSha256=sha(runnerBytes);
await writeFile(join(out,'runner.mjs'),runnerBytes);
const clients = new Map();
const allBrowsers = new Set();
const markers = { a: 'ALPHA', b: 'BETA' };
const members = { a: 'alphaOnly', b: 'betaOnly' };
const principals = { a: 'alice', b: 'bob' };
const nonce = randomBytes(5).toString('hex');
const properties = { a: `qa_a_${nonce}`, b: `qa_b_${nonce}` };
const values = { a: `Q_A_${nonce}`, b: `Q_B_${nonce}` };
let chromium;
let disconnectWaitMs = 12000;
function event(kind, details = {}) { report.timeline.push({ at: new Date().toISOString(), kind, ...details }); }
async function jsonArtifact(name, value) { await writeFile(join(out, name), JSON.stringify(value, null, 2) + '\n'); }
async function check(id, title, action) {
  const item = { id, title, startedAt: new Date().toISOString(), result: 'running' };
  report.checks.push(item); console.log(`START ${id} ${title}`);
  try { item.observation = await action(); item.result = 'passed'; console.log(`PASS ${id}`); }
  catch (error) { item.result = 'failed'; item.error = error.message; throw error; }
  finally { item.finishedAt = new Date().toISOString(); await jsonArtifact('report.partial.json', report); }
}
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function poll(action, predicate, label, timeout = 30000) {
  const deadline = Date.now() + timeout;
  let value, lastError;
  do {
    try { value = await action(); if (predicate(value)) return value; } catch (error) { lastError = error; }
    await pause(250);
  } while (Date.now() < deadline);
  throw new Error(`Timeout: ${label}; ${lastError?.message || 'required observation absent'}`);
}
function docker(...args) { return run('docker', args); }
function inspect(name) { return JSON.parse(docker('inspect', name))[0]; }
function owned(workspace) {
  const item = state.containers[workspace]; assert.ok(item?.name);
  const observed = inspect(item.name);
  assert.equal(observed.Config.Labels?.['org.canvas-ide.proof.run'], state.runId);
  assert.equal(observed.Id, item.id);
  return observed;
}
function containerNode(workspace, script, args = []) {
  owned(workspace);
  return docker('exec', state.containers[workspace].name, 'node', '--input-type=module', '-e', script, ...args);
}
function file(workspace, path) {
  assert.ok(path.startsWith('/workspace/repo/') || path.startsWith('/opt/canvas/'));
  return containerNode(workspace, 'import fs from "node:fs";process.stdout.write(fs.readFileSync(process.argv[1],"utf8"));', [path]);
}
function optionalJson(workspace, path) {
  const text = containerNode(workspace, 'import fs from "node:fs";const p=process.argv[1];process.stdout.write(fs.existsSync(p)?fs.readFileSync(p,"utf8"):"null");', [path]);
  return JSON.parse(text);
}
function processIdentity(workspace, snapshot) {
  assert.ok(Number.isInteger(snapshot.pid) && snapshot.pid > 0);
  const value = JSON.parse(containerNode(workspace,
    'import fs from "node:fs";const p=process.argv[1],s=fs.readFileSync(`/proc/${p}/stat`,"utf8");console.log(JSON.stringify({startTicks:s.slice(s.lastIndexOf(")")+2).split(" ")[19],command:fs.readFileSync(`/proc/${p}/cmdline`,"utf8").replaceAll("\\0"," ")}));', [String(snapshot.pid)]));
  assert.ok(value.command.includes('/workspace/repo/app.mjs'));
  return { containerId: state.containers[workspace].id, pid: snapshot.pid, startedAt: snapshot.startedAt, startTicks: value.startTicks };
}
function targetOracle(value, workspace) {
  if (value.workspaceId !== workspace || value.marker !== markers[workspace]) {
    const error = new Error(`Actual target mismatch: requested ${workspace}/${markers[workspace]}, observed ${value.workspaceId}/${value.marker}`);
    error.code = 'TARGET_MISMATCH'; error.expectedWorkspace = workspace; error.observedWorkspace = value.workspaceId; throw error;
  }
  assert.equal(value.generation, 1);
  assert.equal(value.cwd, '/workspace/repo');
  return value;
}
function hostname(workspace, surface = 'ide', generation = 1) { return `${workspace}-g${generation}.${surface}.localhost:${state.port}`; }
function origin(workspace, surface = 'ide') { return `http://${hostname(workspace, surface)}`; }
async function wire(workspace, path, options = {}) {
  return new Promise((resolve, reject) => {
    const host = options.host || hostname(workspace, options.surface || 'ide');
    const request = http.request({ hostname: '127.0.0.1', port: state.port, path, method: options.method || 'GET',
      headers: { Host: host, ...(options.cookie ? { Cookie: options.cookie } : {}), ...(options.origin ? { Origin: options.origin } : {}),
        ...(options.body ? { 'Content-Type': 'application/json' } : {}) }, timeout: 8000 }, response => {
      let body = ''; response.on('data', chunk => { body += chunk; if (body.length > 256000) request.destroy(new Error('Unexpected oversized HTTP response')); });
      response.on('end', () => resolve({ status: response.statusCode, body, setCookie: response.headers['set-cookie'] }));
    });
    request.on('error', reject); request.on('timeout', () => request.destroy(new Error('HTTP timeout')));
    request.end(options.body || undefined);
  });
}
function wsText(buffer) {
  if (buffer.length < 2) return null;
  const opcode = buffer[0] & 15; let length = buffer[1] & 127, offset = 2;
  if (length === 126) { if (buffer.length < 4) return null; length = buffer.readUInt16BE(2); offset = 4; }
  if (length === 127) return null;
  if (buffer[1] & 128 || buffer.length < offset + length) return null;
  return { opcode, text: buffer.subarray(offset, offset + length).toString('utf8') };
}
async function websocketProbe(workspace, path, { cookie, requestOrigin = origin(workspace), host = hostname(workspace) } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false, socket;
    const finish = (error, value) => { if (settled) return; settled = true; clearTimeout(timer); socket?.destroy(); request.destroy(); error ? reject(error) : resolve(value); };
    const request = http.request({ hostname: '127.0.0.1', port: state.port, path, headers: { Host: host, Origin: requestOrigin, Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': randomBytes(16).toString('base64'), ...(cookie ? { Cookie: cookie } : {}) } });
    const timer = setTimeout(() => finish(new Error('WebSocket handshake timeout')), 8000);
    request.on('response', response => { response.resume(); finish(null, { status: response.statusCode, engineOpen: false }); });
    request.on('upgrade', (response, connected, head) => {
      socket = connected; let bytes = head;
      const observe = () => { const frame = wsText(bytes); if (!frame) return; finish(null, { status: response.statusCode, engineOpen: frame.opcode === 1 && /^0\{/.test(frame.text) && frame.text.includes('"sid"') }); };
      socket.on('data', chunk => { bytes = Buffer.concat([bytes, chunk]); observe(); });
      socket.on('error', error => finish(error)); socket.on('end', () => finish(null, { status: response.statusCode, engineOpen: false })); observe();
    });
    request.on('error', error => finish(error)); request.end();
  });
}
async function cookieFor(workspace, surface = 'ide') {
  return (await clients.get(workspace).context.cookies(origin(workspace, surface))).map(item => `${item.name}=${item.value}`).join('; ');
}
async function focus(workspace) {
  const client = clients.get(workspace); await client.page.bringToFront();
  const result = await wire(workspace, '/__proof/focus', { method: 'POST', cookie: await cookieFor(workspace), origin: origin(workspace) });
  assert.equal(result.status, 204); event('focus', { workspace });
}
async function currentFrame(workspace) {
  const page = clients.get(workspace).page;
  await page.locator('iframe').waitFor({ state: 'attached' });
  const frame = await (await page.locator('iframe').elementHandle()).contentFrame();
  assert.ok(frame); await frame.getByText('File', { exact: true }).first().waitFor({ state: 'visible', timeout: 120000 });
  const trust = frame.getByText('Yes, I trust the authors', { exact: true });
  if (await trust.isVisible()) await trust.click();
  return frame;
}
async function palette(workspace, query, preserveTerminalFocus = false) {
  const client = clients.get(workspace); const frame = await currentFrame(workspace);
  if (!preserveTerminalFocus) await frame.locator('body').click({ position: { x: 450, y: 25 } });
  await client.page.keyboard.press('Control+Shift+p');
  const input = frame.locator('input[aria-label="Type to narrow down results."]').filter({ visible: true }).first();
  await input.waitFor({ state: 'visible' }); await input.fill(`>${query}`);
  await frame.getByText(query, { exact: true }).waitFor({ state: 'visible', timeout: 30000 });
  await input.press('Enter');
  event('command-palette', { workspace, query });
}
async function openIdentity(workspace) {
  const frame = await currentFrame(workspace);
  const editor = frame.locator('.monaco-editor[data-uri="file:///workspace/repo/src/identity.ts"]');
  if (!(await editor.count()) || !(await editor.isVisible())) {
    // The actual Quick Open placeholder searches by filename. The rejected
    // absolute-path query remains recorded; use the independently observed
    // filename route and retain strict visible/active document identity guards.
    const page=clients.get(workspace).page;
    await frame.locator('body').click({position:{x:450,y:25}}); await page.keyboard.press('Control+p');
    const input=frame.locator('.quick-input-widget input').filter({visible:true}).first();
    await input.waitFor({state:'visible'}); await input.fill('identity.ts');
    await poll(()=>frame.locator('.quick-input-widget').innerText(),text=>text.includes('identity.ts') && text.includes('src') && !text.startsWith('0 Results'),'filename Quick Open result');
    await input.press('Enter'); await editor.waitFor({state:'visible',timeout:30000});
  }
  assert.ok((await editor.innerText()).includes(markers[workspace]), 'Wrong visible source content before typing');
  await editor.locator('[aria-roledescription="editor"]').focus();
  await frame.waitForFunction(() => document.activeElement?.closest('.monaco-editor')?.getAttribute('data-uri') === 'file:///workspace/repo/src/identity.ts', null, {timeout:15000});
  event('verified-native-editor',{workspace,uri:'file:///workspace/repo/src/identity.ts',openingRoute:'filename Quick Open or existing exact document; visible URI/content and active-editor guard'});
  return frame;
}
async function launchBrowser(workspace) {
  const browser = await chromium.launch({ executablePath: process.env.ARCH01_BROWSER_EXECUTABLE || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), headless: true, args: ['--no-sandbox','--disable-dev-shm-usage','--host-resolver-rules=MAP *.localhost 127.0.0.1'] });
  allBrowsers.add(browser);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await context.grantPermissions(['clipboard-read','clipboard-write'], { origin:origin(workspace) });
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', error => report.browserErrors.push({ workspace, message: error.message }));
  page.on('websocket', ws => { const url = new URL(ws.url()); event('browser-websocket', { workspace, origin: url.origin, pathname: url.pathname }); });
  clients.set(workspace, { browser, context, page });
  // Hold the initial actual Theia load until explicit test focus is set. This permits
  // deterministic bootstrap of the intentionally defective mutant's real backends.
  let release; const gate = new Promise(resolve => { release = resolve; });
  await page.route(`${origin(workspace)}/`, async route => { await gate; await route.continue(); });
  await page.goto(`${origin(workspace)}/__proof/login`);
  await page.getByLabel('Principal', { exact: true }).fill(principals[workspace]);
  await page.getByLabel('Fixture password', { exact: true }).fill(`local-arch01-${principals[workspace]}`);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click({ noWaitAfter: true });
  await page.waitForURL('**/__proof/view', { waitUntil: 'domcontentloaded' });
  await focus(workspace); release();
  await currentFrame(workspace); await page.unroute(`${origin(workspace)}/`);
  return { workspace, principal: principals[workspace], browserVersion: browser.version(), actualTheiaIframe: true };
}
async function startProcess(workspace) {
  await palette(workspace, 'Canvas Proof: Start Workspace Process');
  const value = await poll(() => optionalJson(workspace, '/workspace/repo/.proof/process.json'), value => value?.heartbeat >= 1, `ordinary process ${workspace}`);
  targetOracle(value, workspace); assert.equal(value.internalPort, 3000);
  const identity = processIdentity(workspace, value); await jsonArtifact(`initial-process-${workspace}.json`, { ...value, processIdentity: identity }); return { value, identity };
}
async function inspectLanguage(workspace, after = Date.now()) {
  await palette(workspace, 'Canvas Proof: Inspect Real TypeScript');
  const value = await poll(() => optionalJson(workspace, '/workspace/repo/.proof/language.json'), value => Date.parse(value?.observedAt) >= after, `fresh language report ${workspace}`, 60000);
  assert.equal(value.root, '/workspace/repo'); assert.equal(value.uri, 'file:///workspace/repo/src/identity.ts');
  assert.equal(value.extension.id, 'vscode.typescript-language-features'); assert.equal(value.extension.active, true);
  assert.equal(value.extension.version, '1.108.2'); assert.equal(value.runtime.version, '5.9.3');
  // BUG-021: public completion command API incompatibility remains open. Its raw
  // results are retained but cannot substitute for semantic UI completion below.
  if (mode === 'candidate') {
    assert.equal(value.editorConfiguration?.wordBasedSuggestions, 'off', 'Native semantic completion needs resolved word suggestions off');
    assert.equal(value.editorConfiguration?.snippetSuggestions, 'none', 'Native semantic completion needs resolved snippets none');
    assert.ok(value.hovers.join('\n').includes(values[workspace]));
  }
  assert.ok(value.hovers.join('\n').includes(markers[workspace]));
  const line = file(workspace, '/workspace/repo/src/identity.ts').split('\n').findIndex(line => line.startsWith('export const identity'));
  assert.ok(value.definitions.some(definition => definition.uri === value.uri && (definition.range?.start?.line ?? definition.range?.[0]?.line) === line));
  await jsonArtifact(`language-${workspace}-${Date.now()}.json`, value);
  const ui = mode === 'candidate' ? await semanticUiCompletion(workspace) : null;
  return { workspace, nativeUiCompletion: ui, publicCompletionApiStatus: 'BUG-021 remains open; raw observation retained', definitionLine: line };
}
async function semanticUiCompletion(workspace) {
  const frame = await openIdentity(workspace); const page = clients.get(workspace).page;
  const text = file(workspace, '/workspace/repo/src/identity.ts');
  const useLine = text.split('\n').findIndex(line => line === 'identity.'); assert.ok(useLine >= 0);
  await page.keyboard.press('Control+g');
  const position = frame.locator('.quick-input-widget input').filter({ visible: true }).first();
  await position.waitFor({ state:'visible' });
  // Human editor navigation is conventionally one-based; public provider API
  // calls remain correctly zero-based in the separately inspected extension.
  await position.fill(`:${useLine+1}:10`); await position.press('Enter');
  await page.keyboard.press('Control+Space');
  const suggest = frame.locator('.suggest-widget.visible').first(); await suggest.waitFor({ state:'visible',timeout:30000 });
  await poll(() => suggest.locator('.monaco-list-row').allInnerTexts(), rows => rows.some(row => row.includes(members[workspace])) && rows.some(row => row.includes(properties[workspace])), `real semantic UI suggestions ${workspace}`, 30000);
  const rows = await suggest.locator('.monaco-list-row').allInnerTexts();
  assert.ok(!rows.some(row => row.includes(members[workspace === 'a' ? 'b' : 'a'])));
  assert.ok(!rows.some(row => row.includes(properties[workspace === 'a' ? 'b' : 'a'])));
  const observation = { workspace, path:'/workspace/repo/src/identity.ts', uiLine:useLine+1, uiColumn:10, observedRows:rows, requiredMember:members[workspace], requiredVerifierProperty:properties[workspace] };
  await jsonArtifact(`semantic-ui-${workspace}-${Date.now()}.json`,observation);
  await page.screenshot({ path:join(out,`semantic-ui-${workspace}-${Date.now()}.png`) });
  await page.keyboard.press('Escape'); return observation;
}
async function preview(workspace) {
  const response = await wire(workspace, `/api/v1/workspaces/${workspace}/preview?generation=1`, { cookie: await cookieFor(workspace), origin: origin(workspace) });
  assert.equal(response.status, 200); const value = JSON.parse(response.body); targetOracle(value, workspace); assert.equal(value.internalPort, 3000); return value;
}
async function previewBrowser(workspace) {
  const page = await clients.get(workspace).context.newPage();
  await page.goto(`${origin(workspace,'preview')}/__proof/login`);
  await page.getByLabel('Principal', { exact: true }).fill(principals[workspace]);
  await page.getByLabel('Fixture password', { exact: true }).fill(`local-arch01-${principals[workspace]}`);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/__proof/view'); await page.goto(`${origin(workspace,'preview')}/`);
  const value = JSON.parse(await page.locator('body').innerText()); targetOracle(value, workspace); assert.equal(value.internalPort, 3000);
  await page.screenshot({ path: join(out, `preview-${workspace}.png`) }); await page.close(); return value;
}
async function terminalOutput(workspace, expectedNonce) {
  const client=clients.get(workspace); const frame=await currentFrame(workspace);
  const sentinel=`Q_CLIPBOARD_SENTINEL_${workspace}_${nonce}`;
  // This dedicated test browser receives a known value before any clipboard read.
  // Never record or inspect an unrelated preexisting/shared clipboard value.
  await client.page.evaluate(value=>navigator.clipboard.writeText(value),sentinel);
  await palette(workspace,'View: Show All Opened Terminals');
  const terminalPick=frame.locator('.quick-input-widget').getByText('Canvas scoped command',{exact:true}).filter({visible:true}).first();
  await terminalPick.waitFor({state:'visible'}); await terminalPick.click();
  await frame.waitForFunction(()=>document.activeElement?.classList.contains('xterm-helper-textarea'),null,{timeout:10000});
  await palette(workspace,'Terminal: Select All',true);
  await frame.waitForFunction(()=>document.activeElement?.classList.contains('xterm-helper-textarea'),null,{timeout:10000});
  // Native copy preserves terminal context; reopening the palette does not.
  await client.page.keyboard.press('Control+c');
  const transcript=await poll(()=>client.page.evaluate(()=>navigator.clipboard.readText()),text=>text!==sentinel && text.includes('CANVAS_COMMAND') && text.includes(expectedNonce),`actual terminal output ${workspace}`);
  assert.ok(transcript.includes(markers[workspace]));
  assert.ok(!transcript.includes(`command-${workspace==='a'?'b':'a'}-${nonce}`));
  await writeFile(join(out,`terminal-output-${workspace}.txt`),transcript);
  await client.page.screenshot({path:join(out,`terminal-output-${workspace}.png`)});
  await client.page.evaluate(()=>navigator.clipboard.writeText(''));
  return {source:'Actual active Theia terminal buffer copied through native Select All and the documented Ctrl+C copy binding',nonce:expectedNonce,sha256:sha(transcript),bytes:Buffer.byteLength(transcript)};
}
async function closeBrowsers() { for (const browser of allBrowsers) await browser.close(); allBrowsers.clear(); clients.clear(); }

try {
  await check('A01-01', 'Frozen source, actual isolated backends, image/source parity and fresh fixtures', async () => {
    const snapshots = {};
    for (const entry of buildManifest.files) {
      assert.ok(!entry.path.includes('..') && /^(apps\/theia|proofs\/workspace-routing)\//.test(entry.path));
      assert.equal(sha(await readFile(join(repo,entry.path))),entry.sha256,`Build context mismatch: ${entry.path}`);
    }
    assert.equal(sha(await readFile(join(repo,'scripts/proofs/build-theia.mjs'))),buildManifest.buildRunnerSha256);
    await jsonArtifact('source-manifest.json',buildManifest);
    const imageLabels = {};
    for (const imageId of [expectedTheiaImage,expectedGatewayImage]) {
      const value=JSON.parse(docker('image','inspect',imageId))[0]; assert.equal(value.Id,imageId);
      const labels=value.Config.Labels || {};
      assert.equal(labels['org.canvas-ide.source-revision'],expectedCommit);
      assert.equal(labels['org.canvas-ide.source-context-sha256'],buildManifest.contextSha256);
      assert.equal(labels['org.canvas-ide.source-uncommitted'],'false');
      imageLabels[imageId]=Object.fromEntries(Object.entries(labels).filter(([key])=>key.startsWith('org.canvas-ide.')));
    }
    const networks={};
    for (const [kind,name] of [['private',state.network],['edge',state.edgeNetwork]]) {
      const value=JSON.parse(docker('network','inspect',name))[0];
      assert.equal(value.Labels?.['org.canvas-ide.proof.run'],state.runId);
      assert.equal(value.Internal,kind==='private');
      networks[kind]={name,id:value.Id,internal:value.Internal,containers:Object.keys(value.Containers||{})};
    }
    assert.deepEqual([...networks.private.containers].sort(),Object.values(state.containers).map(item=>item.id).sort());
    assert.deepEqual(networks.edge.containers,[state.containers.gateway.id]);
    for (const workspace of ['a','b']) {
      const value = owned(workspace); assert.equal(value.State.Running, true); assert.equal(value.Image, state.imageId);
      assert.deepEqual(value.Mounts, [], 'Proof may not mount the host/user repository');
      assert.deepEqual(Object.keys(value.NetworkSettings.Networks),[state.network]);
      assert.ok(Object.values(value.NetworkSettings.Ports || {}).every(ports => ports === null), 'Backends must not publish host ports');
      assert.equal(optionalJson(workspace, '/workspace/repo/.proof/process.json'), null, 'Use a fresh handed-off run, not an already running author app');
      const identity = JSON.parse(file(workspace, '/workspace/repo/workspace.json'));
      assert.equal(identity.workspaceId, workspace); assert.equal(identity.marker, markers[workspace]);
      const map = [
        ['apps/theia/package.json','/opt/canvas/theia/package.json'], ['apps/theia/package-lock.json','/opt/canvas/theia/package-lock.json'],
        ['proofs/workspace-routing/entrypoint.mjs','/opt/canvas/proof/entrypoint.mjs'],
        ['proofs/workspace-routing/proof-extension/extension.cjs','/opt/canvas/proof/proof-extension/extension.cjs'],
        ['proofs/workspace-routing/proof-extension/extension.cjs','/opt/canvas/plugins/canvas-ide.workspace-routing-proof/extension.cjs'],
        ['proofs/workspace-routing/fixture/app.mjs','/workspace/repo/app.mjs'],
        ['proofs/workspace-routing/fixture/app.mjs','/opt/canvas/proof/fixture/app.mjs']
      ];
      const parity = [];
      for (const [sourcePath, imagePath] of map) {
        const expected = sha(await readFile(join(repo, sourcePath)));
        assert.equal(sha(file(workspace, imagePath)), expected, `Stale image file: ${sourcePath}`); parity.push({ sourcePath, sha256: expected });
      }
      const app = JSON.parse(file(workspace, '/opt/canvas/theia/package.json'));
      const frontendTimeout = app.theia.backend.config.frontendConnectionTimeout;
      assert.ok(Number.isFinite(frontendTimeout) && frontendTimeout >= 0 && frontendTimeout <= 30000, 'Record a finite proof frontend timeout');
      disconnectWaitMs = Math.max(disconnectWaitMs, frontendTimeout + 5000);
      const versions = JSON.parse(containerNode(workspace, 'import fs from "node:fs";const root="/opt/canvas/theia/node_modules/";console.log(JSON.stringify({node:process.version,theia:JSON.parse(fs.readFileSync(root+"@theia/core/package.json","utf8")).version,monaco:JSON.parse(fs.readFileSync(root+"@theia/monaco-editor-core/package.json","utf8")).version}));'));
      assert.equal(versions.theia, '1.77.0');
      snapshots[workspace] = { containerId: value.Id, namespacePid: value.State.Pid, image: value.Image, mounts: value.Mounts, ports: value.NetworkSettings.Ports, networks: Object.keys(value.NetworkSettings.Networks), repository: '/workspace/repo', internalTheiaPort: 3001, internalAppPort: 3000, frontendTimeout, versions, parity };
      await writeFile(join(out, `before-${workspace}-identity.ts`), file(workspace, '/workspace/repo/src/identity.ts'));
    }
    assert.notEqual(snapshots.a.containerId, snapshots.b.containerId); assert.notEqual(snapshots.a.namespacePid, snapshots.b.namespacePid);
    const gateway = owned('gateway'); assert.equal(gateway.Image, expectedGatewayImage);
    assert.deepEqual(Object.keys(gateway.NetworkSettings.Networks).sort(),[state.network,state.edgeNetwork].sort());
    assert.equal(sha(file('gateway','/opt/canvas/gateway.mjs')), sha(await readFile(join(repo,'proofs/workspace-routing/gateway.mjs'))));
    const bindings = Object.values(gateway.NetworkSettings.Ports || {}).flat().filter(Boolean);
    assert.ok(bindings.length > 0 && bindings.every(binding => binding.HostIp === '127.0.0.1' && binding.HostPort === String(state.port)));
    await jsonArtifact('environment.json', { runId: state.runId, imageLabels, networks, buildContextSha256:buildManifest.contextSha256, backends: snapshots, gateway: { containerId: gateway.Id, image: gateway.Image, bindings }, disconnectWaitMs, extensionInventory: JSON.parse(await readFile(join(repo,'proofs/workspace-routing/extension-inventory.json'),'utf8')) });
    const require = createRequire(join(repo, 'package.json')); ({ chromium } = require('playwright'));
    report.environment = { node: process.version, playwright: require('playwright/package.json').version, disconnectWaitMs };
    return { realBackends: 2, sameRepositoryPath: '/workspace/repo', sameInternalPorts: [3001,3000], sourceImageParity: true, hostPorts: 'gateway loopback only' };
  });
  if (mode === 'mutant') {
    await check('M01-setup', 'Real apps started via native terminal path before mutant assertion', async () => {
      const results = [];
      for (const workspace of ['a','b']) { results.push(await launchBrowser(workspace)); results.push(await startProcess(workspace)); }
      return results;
    });
    await check('A01-11', 'Same target oracle must reject a real global-focus misroute', async () => {
      await focus('b');
      const response = await wire('a', '/api/v1/workspaces/a/preview?generation=1', { cookie: await cookieFor('a'), origin: origin('a') });
      assert.equal(response.status, 200, 'A failed startup/route is not mutant detection');
      const value = JSON.parse(response.body); await jsonArtifact('mutant-actual-response.json', { requestedWorkspace: 'a', focus: 'b', response: value });
      targetOracle(value, 'a');
      throw new Error('Mutant escaped detection: target oracle unexpectedly passed');
    });
  } else {
    await check('A01-02', 'Two independently authenticated real Theia browser processes', async () => {
      const results = []; for (const workspace of ['a','b']) results.push(await launchBrowser(workspace)); return results;
    });
    await check('A01-03', 'Real UI edits and explicit saves affect only their requested filesystem', async () => {
      const expected = {};
      for (const workspace of ['a','b']) {
        const other = workspace === 'a' ? 'b' : 'a'; const untouched = file(other, '/workspace/repo/src/identity.ts');
        const original = file(workspace, '/workspace/repo/src/identity.ts');
        expected[workspace] = original.replace('export const identity = { ', `export const identity = { ${properties[workspace]}: '${values[workspace]}' as const, `) + `// independent ${nonce} ${workspace}\n`;
        assert.notEqual(expected[workspace], original);
        await openIdentity(workspace);
        const page = clients.get(workspace).page; await page.keyboard.press('Control+a'); await page.keyboard.insertText(expected[workspace]); await page.keyboard.press('Control+s');
        await poll(() => file(workspace, '/workspace/repo/src/identity.ts'), value => value === expected[workspace], `actual UI save ${workspace}`);
        assert.equal(file(other, '/workspace/repo/src/identity.ts'), untouched, 'Other workspace changed during save');
        await writeFile(join(out, `after-${workspace}-identity.ts`), expected[workspace]);
        await page.screenshot({ path: join(out, `editor-${workspace}.png`) });
        event('ui-save', { workspace, path: '/workspace/repo/src/identity.ts', sha256: sha(expected[workspace]) });
      }
      return Object.fromEntries(Object.entries(expected).map(([workspace,text]) => [workspace, { sha256: sha(text), newLanguageProperty: properties[workspace] }]));
    });
    await check('A01-04', 'Actual language providers see newly edited per-workspace types', async () => {
      const values = []; for (const workspace of ['a','b']) values.push(await inspectLanguage(workspace)); return values;
    });
    const started = {};
    await check('A01-05a', 'Ordinary foreground app starts from each stock Theia terminal', async () => {
      for (const workspace of ['a','b']) started[workspace] = await startProcess(workspace); return started;
    });
    await check('A01-06', 'Real same-port application previews remain explicitly scoped', async () => {
      const values = {}; for (const workspace of ['a','b']) values[workspace] = { scopedActualApp: await preview(workspace), separatePreviewHost: await previewBrowser(workspace) }; return values;
    });
    await check('A01-05b/A01-07', 'Delayed native commands and language/preview operations survive rapid focus changes', async () => {
      const commandNonces = { a: `command-a-${nonce}`, b: `command-b-${nonce}` };
      for (const workspace of ['a','b']) {
        await palette(workspace, 'Canvas Proof: Run Workspace Command');
        const frame = await currentFrame(workspace);
        await frame.getByText('Workspace command nonce',{exact:true}).waitFor({state:'visible'});
        const input = frame.locator('.quick-input-widget input').filter({ visible: true }).first();
        await input.waitFor({ state: 'visible' }); await input.fill(commandNonces[workspace]); await input.press('Enter');
        event('delayed-command-submitted', { workspace, nonce: commandNonces[workspace] });
        assert.equal(optionalJson(workspace, '/workspace/repo/.proof/command.json'), null, 'Delayed command must still be pending at the first focus change');
        await focus(workspace === 'a' ? 'b' : 'a');
      }
      const languages = Promise.all(['a','b'].map(workspace => inspectLanguage(workspace))).then(value => ({ ok:true,value }),error => ({ ok:false,error }));
      for (let i = 0; i < 20; i++) {
        const workspace = i % 2 ? 'b' : 'a'; await focus(workspace);
        await Promise.all([preview('a'), preview('b')]); await pause(100);
      }
      const settledLanguages = await languages; if (!settledLanguages.ok) throw settledLanguages.error;
      const languageResults = settledLanguages.value;
      const commands = {};
      for (const workspace of ['a','b']) {
        const value = await poll(() => optionalJson(workspace, '/workspace/repo/.proof/command.json'), value => value?.nonce === commandNonces[workspace], `scoped command ${workspace}`);
        targetOracle(value, workspace); assert.equal(value.nonce, commandNonces[workspace]); commands[workspace] = value;
        await jsonArtifact(`command-${workspace}.json`, value);
        commands[workspace].terminalOutput = await terminalOutput(workspace,commandNonces[workspace]);
        const actual = file(workspace, '/workspace/repo/src/identity.ts'); assert.ok(actual.includes(properties[workspace]) && !actual.includes(properties[workspace === 'a' ? 'b' : 'a']));
      }
      return { focusChanges: 20, delayedCommands: commands, languageResults };
    });
    await check('A01-09/A01-10', 'Existing HTTP and real Socket.IO positives precede server-side scope/origin/generation rejections', async () => {
      const observations = [];
      const fingerprints = Object.fromEntries(['a','b'].map(workspace => [workspace, { source: sha(file(workspace,'/workspace/repo/src/identity.ts')), command: sha(file(workspace,'/workspace/repo/.proof/command.json')), identity: processIdentity(workspace, optionalJson(workspace,'/workspace/repo/.proof/process.json')) }]));
      for (const workspace of ['a','b']) {
        const other = workspace === 'a' ? 'b' : 'a'; const cookie = await cookieFor(workspace);
        assert.ok(cookie.includes('canvas_arch01=') && cookie.includes('theia-connection-token='), 'Positive socket needs gateway and native Theia authentication');
        const path = `/api/v1/workspaces/${workspace}/socket?generation=1&EIO=4&transport=websocket`;
        const positive = await websocketProbe(workspace, path, { cookie }); assert.equal(positive.status, 101); assert.equal(positive.engineOpen, true);
        observations.push({ workspace, case: 'real-diagnostic-socket-alias-positive', ...positive });
        for (const [name, endpoint, options] of [
          ['missing-session', `/api/v1/workspaces/${workspace}/preview?generation=1`, {}],
          ['other-workspace', `/api/v1/workspaces/${other}/preview?generation=1`, { cookie }],
          ['wrong-generation', `/api/v1/workspaces/${workspace}/preview?generation=2`, { cookie }],
          ['wrong-origin', `/api/v1/workspaces/${workspace}/preview?generation=1`, { cookie, origin: origin(other) }],
          ['wrong-principal-session', `/api/v1/workspaces/${other}/preview?generation=1`, { cookie, host: hostname(other) }],
          ['wrong-workspace-post', `/api/v1/workspaces/${other}/socket?generation=1`, { cookie, method: 'POST', body: '{"nonce":"forbidden-write"}' }]
        ]) {
          const response = await wire(workspace, endpoint, options); assert.ok([401,403,404].includes(response.status), name); observations.push({ workspace, case: name, status: response.status });
        }
        for (const [name, endpoint, options] of [
          ['socket-other-workspace', path.replace(`/workspaces/${workspace}/`,`/workspaces/${other}/`), { cookie }],
          ['socket-missing-session', path, {}],
          ['socket-wrong-origin', path, { cookie, requestOrigin: origin(other) }],
          ['socket-stale-generation', path.replace('generation=1','generation=2'), { cookie }],
          ['socket-other-host-cookie', path.replace(`/workspaces/${workspace}/`,`/workspaces/${other}/`), { cookie, host: hostname(other), requestOrigin: origin(other) }]
        ]) {
          const response = await websocketProbe(workspace, endpoint, options); assert.ok([401,403,404].includes(response.status), name); assert.equal(response.engineOpen,false); observations.push({ workspace, case: name, ...response });
        }
        const invalidHost = await wire(workspace, '/', { host: hostname(workspace,'ide',2), cookie }); assert.equal(invalidHost.status,403);
      }
      for (const workspace of ['a','b']) {
        assert.equal(sha(file(workspace,'/workspace/repo/src/identity.ts')), fingerprints[workspace].source);
        assert.equal(sha(file(workspace,'/workspace/repo/.proof/command.json')), fingerprints[workspace].command);
        assert.deepEqual(processIdentity(workspace, optionalJson(workspace,'/workspace/repo/.proof/process.json')), fingerprints[workspace].identity);
      }
      await jsonArtifact('routing-negative-controls.json', observations); return observations;
    });
    await check('BUG-019', 'Malformed local-session bodies cannot crash or restart the gateway', async () => {
      const initial = owned('gateway'); const observations = [];
      for (const body of ['null','[]','true','42','"not an object"','{']) {
        const response = await wire('a','/__proof/session',{method:'POST',body}); assert.ok([400,403].includes(response.status)); observations.push({body,status:response.status});
        const health = await wire('a','/__proof/health'); assert.equal(health.status,200); assert.equal(JSON.parse(health.body).runId,state.runId);
        const current = owned('gateway'); assert.equal(current.State.Pid,initial.State.Pid); assert.equal(current.State.StartedAt,initial.State.StartedAt);
      }
      await preview('a'); await preview('b'); return observations;
    });
    await check('A01-08', 'Actual workspace removal and both-browser departure preserve the same foreground jobs beyond timeout', async () => {
      const before = Object.fromEntries(['a','b'].map(workspace => [workspace, optionalJson(workspace,'/workspace/repo/.proof/process.json')]));
      const page = clients.get('a').page;
      await page.getByRole('button',{name:'Close view',exact:true}).click(); await page.locator('iframe').waitFor({state:'detached'});
      event('workspace-frontend-removed',{workspace:'a',action:'Close view removes iframe; no Kill Terminal'});
      await pause(disconnectWaitMs);
      const afterView = optionalJson('a','/workspace/repo/.proof/process.json'); assert.ok(afterView.heartbeat >= before.a.heartbeat + 3);
      assert.deepEqual(processIdentity('a',afterView),started.a.identity);
      await page.getByRole('button',{name:'Reopen view',exact:true}).click(); await currentFrame('a'); await preview('a');
      const beforeDeparture = Object.fromEntries(['a','b'].map(workspace => [workspace, optionalJson(workspace,'/workspace/repo/.proof/process.json')]));
      await closeBrowsers(); event('both-browser-processes-closed'); await pause(disconnectWaitMs);
      const afterDeparture = {};
      for (const workspace of ['a','b']) {
        const value = optionalJson(workspace,'/workspace/repo/.proof/process.json'); assert.ok(value.heartbeat >= beforeDeparture[workspace].heartbeat + 3, `Heartbeat stopped after browser departure: ${workspace}`);
        assert.deepEqual(processIdentity(workspace,value),started[workspace].identity); afterDeparture[workspace] = value;
        await launchBrowser(workspace); const observed = await previewBrowser(workspace); assert.equal(observed.pid,started[workspace].identity.pid); assert.equal(observed.startedAt,started[workspace].identity.startedAt);
      }
      await jsonArtifact('lifecycle-observations.json',{disconnectWaitMs,before,afterView,beforeDeparture,afterDeparture,identities:Object.fromEntries(['a','b'].map(workspace=>[workspace,started[workspace].identity]))});
      return { waitedAfterViewRemovalMs:disconnectWaitMs,waitedAfterBothBrowserProcessClosureMs:disconnectWaitMs,sameProcessIdentities:true,heartbeatsAdvanced:true };
    });
    await check('BUG-020', 'Signal/spawn failures in the build runner remain failures with flushed output', async () => {
      const log = run(process.execPath,['--test','--test-isolation=none','--test-reporter=tap','scripts/proofs/logged-process.test.mjs'],{cwd:repo});
      await writeFile(join(out,'logged-process-regressions.txt'),log); assert.match(log,/# fail 0/); return {command:'node --test --test-isolation=none --test-reporter=tap scripts/proofs/logged-process.test.mjs',exitCode:0};
    });
    await check('A01-12', 'All required candidate observations are reconciled without browser errors', async () => {
      assert.deepEqual(report.browserErrors,[]); assert.equal(git('rev-parse','HEAD'),expectedCommit); assert.equal(git('diff','--name-only','HEAD'),'');
      return { candidateChecksPassed:true, mutantRequiredSeparately:true, cleanupRequested:flags.has('cleanup') };
    });
    report.result = 'passed';
  }
} catch (error) {
  report.result = 'failed'; report.failure = { message:error.message,stack:error.stack,code:error.code };
  report.expectedFailureObserved = mode === 'mutant' && error.code === 'TARGET_MISMATCH' && error.expectedWorkspace === 'a' && error.observedWorkspace === 'b';
  process.exitCode = 1; console.error(error.stack || error);
  for (const [workspace,client] of clients) {
    try {
      await client.page.screenshot({path:join(out,`failure-${workspace}.png`)});
      const frame=await (await client.page.locator('iframe').elementHandle())?.contentFrame();
      if(frame)await jsonArtifact(`failure-ui-${workspace}.json`,{active:await frame.evaluate(()=>document.activeElement?.outerHTML.slice(0,1000)),visibleText:(await frame.locator('body').innerText()).slice(-12000)});
    }catch(captureError){event('failure-capture-error',{workspace,message:captureError.message});}
  }
} finally {
  await closeBrowsers().catch(error => { report.browserCleanupError=error.message; process.exitCode=1; report.result='failed'; });
  if (flags.has('cleanup')) {
    try {
      const log = run(process.execPath,[join(repo,'scripts/proofs/workspace-routing.mjs'),'stop',statePath],{cwd:repo});
      await writeFile(join(out,'cleanup.txt'),log); report.resourceDisposition='Removed only handed-off resources after observations via label-checked launcher';
    } catch(error) { report.cleanupError=error.message; report.result='failed'; process.exitCode=1; }
  } else report.resourceDisposition='Explicitly retained handed-off task resources for review; lead must execute recorded scoped stop command';
  report.cleanupCommand=[process.execPath,join(repo,'scripts/proofs/workspace-routing.mjs'),'stop',statePath];
  report.finishedAt=new Date().toISOString(); report.finalGitStatus=git('status','--porcelain');
  await writeFile(join(out,'timeline.json'),JSON.stringify(report.timeline,null,2)+'\n');
  for(const name of await readdir(out)) {
    if(name==='report.json' || name==='report.partial.json')continue;
    const data=await readFile(join(out,name)); report.artifacts.push({path:join(out,name),sha256:sha(data),bytes:data.length});
  }
  await jsonArtifact('report.json',report);
  console.log(JSON.stringify({result:report.result,mode,expectedFailureObserved:report.expectedFailureObserved,report:join(out,'report.json'),sourceCommit:expectedCommit}));
}
