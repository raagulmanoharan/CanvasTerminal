#!/usr/bin/env node
// Independent Q preparation. Default invocation is inert. Core runs can never
// qualify ARCH-02; the full scenario/actual-mutant matrix remains mandatory.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, appendFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve, join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import http from 'node:http';

const flags = new Map();
for (let i = 2; i < process.argv.length; i++) {
  const key = process.argv[i]; assert.ok(key.startsWith('--'));
  flags.set(key.slice(2), process.argv[i + 1]?.startsWith('--') || i + 1 === process.argv.length ? true : process.argv[++i]);
}
const prepared = Array.from({length:17},(_,i)=>`A02-${String(i).padStart(2,'0')}`);
const pending = ['all actual negative-control executions','same-image scratch ownership/interruption regressions'];
const variantOracles = {
  'whole-file-overwrite':{group:'A02-02',oracle:'concurrent-intent'},
  'wrong-crlf-offset':{group:'A02-02',oracle:'concurrent-intent'},
  'native-immediate':{group:'A02-05',oracle:'native-atomicity'},
  'plugin-per-file':{group:'A02-05',oracle:'plugin-atomicity'},
  'partial-bulk':{group:'A02-05',oracle:'single-transaction'},
  'saved-clean':{group:'A02-03',oracle:'later-save-dirty'},
  'global-undo':{group:'A02-08',oracle:'focused-history'},
  'premature-save':{group:'A02-14',oracle:'durable-save'},
  'writable-mount':{group:'A02-10',oracle:'canonical-write'},
};
const usage = {
  scenario: 'ARCH-02', executionStatus: 'not_run', preparedCoreGroups: prepared, remainingGroups: pending,
  invocation: 'node /tmp/canvas-arch02-independent.mjs --execute --stage core --variant none --repo PATH --runtime /tmp/EXACT_ARCHIVED_CODEC_WITH_LOCKED_DEPS --commit FULL_SHA --state PRIVATE_STATE --run-id OWNED_ID --build-dir BUILD_EVIDENCE --out NEW_TMP_DIR',
  variantOracles,
  groupSelection:'Optional --groups A02-02,A02-03 selects named candidate groups plus mandatory A02-00/A02-01; every omitted group stays unverified. Mutants always use their fixed behavioral target.',
  mandatoryHandoff: 'Exact clean commit, successful source/Theia/gateway image build manifest, fresh exclusively handed-off run and private state. Preparation grants no runtime handoff.',
  qualification: 'Core execution is explicitly partial; architectureProofsVerified stays empty even if every implemented group passes.',
  effectsWithExecute: ['Actual native browser edits and source transactions in the handed-off fixture', 'Scoped temporary SQL trigger and membership changes in the owned proof database', 'Artifacts only beneath the new /tmp output directory; no source/board edits'],
};
if (!flags.has('execute')) { console.log(JSON.stringify(usage, null, 2)); process.exit(0); }
assert.equal(flags.get('stage'), 'core', 'Full acceptance requires remaining scenarios and actual mutant runs; do not infer it from core');
const variant = flags.get('variant') ?? 'none'; assert.ok(variant === 'none' || variantOracles[variant], 'Unknown private variant');
assert.ok(!flags.has('groups')||variant==='none','Mutant oracle selection is fixed');
const requestedGroups=flags.has('groups')?String(flags.get('groups')).split(','):null;
if(requestedGroups)for(const group of requestedGroups)assert.ok(prepared.includes(group),`Group is not prepared: ${group}`);
const selectedGroups = variant !== 'none' ? new Set(['A02-00','A02-01',variantOracles[variant].group]) : requestedGroups ? new Set(['A02-00','A02-01',...requestedGroups]) : null;
for (const key of ['repo','commit','state','run-id','build-dir','out']) assert.equal(typeof flags.get(key), 'string', `--${key} required`);
const repo = resolve(flags.get('repo')), out = resolve(flags.get('out')), expectedCommit = flags.get('commit');
assert.match(expectedCommit, /^[a-f0-9]{40}$/); assert.ok(out.startsWith('/tmp/'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const run = (program, args, options = {}) => execFileSync(program, args, { encoding: 'utf8', timeout: 30000, maxBuffer: 64 * 1024 * 1024, ...options });
const git = (...args) => run('git', args, { cwd: repo }).trim();
assert.equal(git('rev-parse','HEAD'), expectedCommit); assert.equal(git('status','--porcelain'), '');
const state = JSON.parse(await readFile(resolve(flags.get('state')), 'utf8'));
assert.equal(state.proof, 'ARCH-02'); assert.equal(state.runId, flags.get('run-id')); assert.equal(state.status, 'ready');
assert.match(state.runId, /^arch02-[a-f0-9]{10}$/);
const manifest = JSON.parse(await readFile(join(resolve(flags.get('build-dir')), 'source-manifest.json'), 'utf8'));
const build = JSON.parse(await readFile(join(resolve(flags.get('build-dir')), 'result.json'), 'utf8'));
assert.equal(manifest.commit, expectedCommit); assert.equal(manifest.sourceUncommitted, false);
assert.equal(sha(JSON.stringify(manifest.files)), manifest.contextSha256); assert.equal(build.completed, true);
const privateConfig = JSON.parse(await readFile(state.private.sourceConfig, 'utf8'));
assert.equal(privateConfig.runId, state.runId); assert.deepEqual(privateConfig.sharedScope, state.scope);
let checkpoint;
if(flags.has('checkpoint')){
  assert.equal(variant,'none');assert.ok(requestedGroups&&requestedGroups.every(id=>prepared.slice(3).includes(id)),'Continuation is limited to explicitly authorized remaining groups');
  const checkpointPath=resolve(flags.get('checkpoint'));assert.ok(checkpointPath.startsWith('/tmp/'));checkpoint=JSON.parse(await readFile(checkpointPath));assert.equal(checkpoint.testedCommit,expectedCommit);assert.equal(checkpoint.runId,state.runId);assert.deepEqual(checkpoint.images,state.images);
  for(const file of checkpoint.evidence){assert.ok(file.path.startsWith('/tmp/'));assert.equal(sha(await readFile(file.path)),file.sha256);}
  const passed=new Set();for(const path of checkpoint.verifiedReports??[checkpoint.previousReport]){assert.ok(checkpoint.evidence.some(file=>file.path===path));const previous=JSON.parse(await readFile(path));assert.equal(previous.testedCommit,expectedCommit);assert.equal(previous.runId,state.runId);assert.equal(previous.sourceDirtyAfter,false);for(const check of previous.checks)if(check.result==='passed')passed.add(check.id);}
  for(const id of['A02-00','A02-01','A02-02'])assert.ok(passed.has(id));const first=Number(requestedGroups[0].slice(4));for(let n=3;n<first;n++)assert.ok(passed.has(`A02-${String(n).padStart(2,'0')}`));assert.ok(Number.isInteger(checkpoint.expectedDatabase.head)&&checkpoint.expectedDatabase.head>=7);
  if(checkpoint.completedFormatterStale){const c=checkpoint.completedFormatterStale;for(const path of[c.reportPath,c.nativeStatePath,c.classificationPath])assert.ok(checkpoint.evidence.some(file=>file.path===path));const prior=JSON.parse(await readFile(c.reportPath)),nativeState=JSON.parse(await readFile(c.nativeStatePath)),classification=JSON.parse(await readFile(c.classificationPath));assert.equal(classification.classification,'verifier_error');assert.equal(prior.checks.at(-1).id,'A02-04');assert.equal(prior.checks.at(-1).result,'failed');assert.match(prior.failure.message,/getByRole\('option'.*Format Document/s);assert.deepEqual(nativeState.pending,[]);assert.equal(nativeState.draft,null);assert.equal(nativeState.fault,null);assert.equal(c.gate.kind,'formatter-response');assert.equal(c.gate.mode,'pause');assert.equal(c.gate.state,'released');assert.equal(c.unreachedGate.state,'armed');assert.ok(nativeState.proofControls.entries.some(e=>JSON.stringify(e)===JSON.stringify(c.gate)));assert.equal(c.visibleRejectionPassedBeforeFailure,true);}
}
await mkdir(out, { recursive: false });
const report = { schemaVersion: 1, scenario: 'ARCH-02', verifier: 'Q', stage: 'core', testedCommit: expectedCommit, variant, selectedGroups:selectedGroups?[...selectedGroups]:prepared, omittedPreparedGroups:prepared.filter(id=>selectedGroups&&!selectedGroups.has(id)), expectedOracle:variantOracles[variant],
  startedAt: new Date().toISOString(), sourceDirty: false, result: 'running', architectureProofsVerified: [], productReleaseGatesPassed: [],
  runId: state.runId, origin: state.origin, images: state.images, sourceContextSha256: manifest.contextSha256,
  runnerSha256: sha(await readFile(new URL(import.meta.url))), checks: [], browserErrors: [], networkOperations: [], remainingGroups: pending,
  boundary: 'Real integrated local core writer checks, if executed. This partial runner cannot qualify ARCH-02; no ARCH-03, hosted identity, provider or release claim.' };
if(checkpoint)report.continuation={checkpointSha256:sha(await readFile(resolve(flags.get('checkpoint')))),previousReport:checkpoint.previousReport,expectedRevision:checkpoint.expectedDatabase.revision,evidence:checkpoint.evidence,reason:checkpoint.reason};
await writeFile(join(out, 'runner.mjs'), await readFile(new URL(import.meta.url)));
const clients = new Map(), browsers = new Set(), holds = new Set(), closers=new Set();
let responseCaptureCounter=0;
const nonce = randomBytes(6).toString('hex');
const base = `/api/v1/workspaces/${state.scope.workspaceId}/source`;
const apiCookieNames = new Set(['canvas_source_proof','theia-connection-token']);
const runtimeDirectory=flags.has('runtime')?resolve(flags.get('runtime')):join(repo,'packages/source-runtime');
if(flags.has('runtime'))assert.ok(runtimeDirectory.startsWith('/tmp/'));
const runtimeFiles={};for(const file of['index.js','index.d.ts','package.json','package-lock.json']){const bytes=await readFile(join(runtimeDirectory,file));assert.deepEqual(bytes,execFileSync('git',['show',`${expectedCommit}:packages/source-runtime/${file}`],{cwd:repo,maxBuffer:16*1024*1024}));runtimeFiles[file]=sha(bytes);}
const source = await import(pathToFileURL(join(runtimeDirectory, 'index.js')));
const require = createRequire(join(repo, 'package.json'));
const sourceRequire=createRequire(join(runtimeDirectory,'package.json'));
const encoding=await import(pathToFileURL(sourceRequire.resolve('lib0/encoding')));
const decoding=await import(pathToFileURL(sourceRequire.resolve('lib0/decoding')));
report.verifierRuntime={directory:runtimeDirectory,files:runtimeFiles,yjsVersion:sourceRequire('yjs/package.json').version,lib0Version:sourceRequire('lib0/package.json').version};assert.equal(report.verifierRuntime.yjsVersion,'13.6.33');
const { chromium } = require('playwright');
const pause = ms => new Promise(resolvePause => setTimeout(resolvePause, ms));
async function artifact(name, value) { await writeFile(join(out, name), JSON.stringify(value, null, 2) + '\n'); }
async function poll(action, predicate, label, timeout = 30000) {
  const deadline = Date.now() + timeout; let value, last;
  do { try { value = await action(); if (predicate(value)) return value; } catch (error) { last = error.message; } await pause(100); } while (Date.now() < deadline);
  throw new Error(`Timed out: ${label}${last ? ` (${last})` : ''}`);
}
async function check(id, title, action) {
  if(selectedGroups && !selectedGroups.has(id)) return;
  const entry = { id, title, startedAt: new Date().toISOString(), result: 'running' }; report.checks.push(entry);
  console.log(`START ${id} ${title}`);
  await artifact('report.partial.json', report);
  try { entry.observation = await action(); entry.result = 'passed'; console.log(`PASS ${id}`); }
  catch (error) { entry.result = 'failed'; entry.error = { name: error.name, message: error.message, code: error.code }; throw error; }
  finally { entry.finishedAt = new Date().toISOString(); await artifact('report.partial.json', report); }
}
function owned(role) {
  const entry = state.containers[role]; assert.ok(entry?.id);
  const observed = JSON.parse(run('docker', ['inspect', entry.id]))[0];
  assert.equal(observed.Id, entry.id); assert.equal(observed.Config.Labels?.['org.canvas-ide.proof.run'], state.runId);
  assert.equal(observed.Config.Labels?.['org.canvas-ide.proof'], 'ARCH-02'); return observed;
}
function containerNode(role, code, args = []) { owned(role); return run('docker', ['exec', state.containers[role].id, 'node', '--input-type=module', '-e', code, ...args]); }
function validatePath(path) { assert.equal(typeof path, 'string'); assert.ok(path && !path.startsWith('/') && !path.includes('\\') && path.split('/').every(part => part && part !== '.' && part !== '..')); return path; }
function projectedBytes(role, path) { validatePath(path); return Buffer.from(containerNode(role, 'import fs from "node:fs";process.stdout.write(fs.readFileSync(`/workspace/repo/${process.argv[1]}`).toString("base64"));', [path]), 'base64'); }
const sqlQuote = value => `'${String(value).replaceAll("'", "''")}'`;
function sql(query) { owned('postgres'); return run('docker', ['exec', state.containers.postgres.id, 'psql', '-X', '-q', '-U', 'canvas_source', '-d', 'canvas_source', '-At', '-v', 'ON_ERROR_STOP=1', '-c', query]).trim(); }
function adminSql(query) { owned('postgres'); return run('docker', ['exec', state.containers.postgres.id, 'psql', '-X', '-q', '-U', 'canvas_admin', '-d', 'canvas_source', '-At', '-v', 'ON_ERROR_STOP=1', '-c', query]).trim(); }
function database() {
  const workspace = sqlQuote(state.scope.workspaceId);
  return JSON.parse(sql(`SELECT json_build_object('head',head_sequence::int,'revision',head_revision,'manifest',manifest,'manifestHash',manifest_hash,'commits',(SELECT COALESCE(json_agg(json_build_object('sequence',sequence::int,'operationId',operation_id,'receipt',receipt,'manifestHash',manifest_hash) ORDER BY sequence),'[]'::json) FROM source_commits WHERE workspace_id=${workspace}),'outbox',(SELECT count(*)::int FROM source_outbox WHERE workspace_id=${workspace})) FROM source_workspaces WHERE workspace_id=${workspace}`));
}
async function cookie(client) { return (await client.context.cookies(state.origin)).filter(item => apiCookieNames.has(item.name)).map(item => `${item.name}=${item.value}`).join('; '); }
async function request(client, path, { method = 'GET', body, bytes, headers = {} } = {}) {
  const credential = client ? await cookie(client) : undefined;
  return new Promise((resolveRequest, reject) => {
    let deadline, done = false;
    const finish = (error, value) => { if (done) return; done = true; clearTimeout(deadline); error ? reject(error) : resolveRequest(value); };
    const req = http.request({ hostname: '127.0.0.1', port: state.port, path, method,
      headers: { Host: new URL(state.origin).host, Origin: state.origin, ...(credential ? { Cookie: credential } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers } }, response => {
      const chunks = []; let length = 0;
      response.on('data', chunk => { length += chunk.length; if (length > 96 * 1024 * 1024) { response.destroy(); finish(new Error('Proof response exceeded bound')); } else chunks.push(chunk); });
      response.on('error', error => finish(error)); response.on('end', () => {
        const raw = Buffer.concat(chunks); let json;
        if (response.headers['content-type']?.includes('application/json')) { try { json = JSON.parse(raw); } catch (error) { return finish(error); } }
        finish(null, { status: response.statusCode, bytes: raw, json, contentType: response.headers['content-type'] });
      });
    });
    deadline = setTimeout(() => { req.destroy(); finish(new Error('Independent HTTP absolute deadline')); }, 15000);
    req.on('error', error => finish(error)); req.end(body === undefined ? bytes : JSON.stringify(body));
  });
}
async function value(client, path, decoder = x => x) { const res = await request(client, path); assert.equal(res.status, 200); const result = source.decodeResult(res.json, decoder); assert.equal(result.ok, true); return result.value; }
async function snapshot(client = clients.get('alice')) { return value(client, `${base}/snapshot`, source.decodeSnapshot); }
async function native(client, id, ...args) {
  return client.page.evaluate(async ({ id, args }) => {
    const container = window.theia?.container;
    if (!container) throw new Error('TESTABILITY_BLOCKER: actual Theia container absent');
    const commands = container.get(Symbol.for('canvas.source.command-service.v1'));
    const result = await commands.executeCommand(id, ...args); return result === undefined ? null : JSON.parse(JSON.stringify(result));
  }, { id, args });
}
const inspect = client => native(client, 'canvas.source.inspect');
async function launch(principal, workbench = true, clientKey = principal) {
  const browser = await chromium.launch({ executablePath: process.env.ARCH02_BROWSER_EXECUTABLE || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), headless: true,
    args: ['--no-sandbox','--disable-dev-shm-usage','--host-resolver-rules=MAP *.localhost 127.0.0.1'] }); browsers.add(browser);
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await context.grantPermissions(['clipboard-read','clipboard-write'], { origin: state.origin });
  // Interpose only delivery of authentic commit MessageEvents. The ordinary mode
  // passes the very same native event through unchanged; no payload is fabricated.
  await context.addInitScript(() => {
    const Original=window.EventSource,control={mode:'pass',held:[],trace:[],next:0};
    window.__qCommitDelivery=control;
    window.EventSource=class extends Original {
      addEventListener(type,listener,options){
        if(type!=='commit')return super.addEventListener(type,listener,options);
        return super.addEventListener(type,event=>{
          const entry={id:++control.next,data:event.data,lastEventId:event.lastEventId,origin:event.origin,deliver:()=>typeof listener==='function'?listener.call(this,event):listener.handleEvent(event)};
          control.trace.push({kind:'received',id:entry.id,data:entry.data,at:Date.now()});
          if(control.trace.length>4096)throw Error('Independent commit delivery bound exceeded');
          if(control.mode==='hold')control.held.push(entry);else entry.deliver();
        },options);
      }
    };
    control.release=(ids)=>{for(const id of ids){const entry=control.held.find(item=>item.id===id);if(!entry)throw Error('No authentic retained event');entry.deliver();control.trace.push({kind:'delivered',id,at:Date.now()});}};
    control.drop=(ids)=>{for(const id of ids){if(!control.held.some(item=>item.id===id))throw Error('No authentic retained event');control.trace.push({kind:'dropped',id,at:Date.now()});}control.held=control.held.filter(item=>!ids.includes(item.id));};
  });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  const client = { principal, clientKey, browser, context, page, appendResponses:[],responseCaptureTasks:[] }; clients.set(clientKey, client);
  page.on('pageerror', error => report.browserErrors.push({ principal, phase:diagnosticPhase, at:Date.now(), message:error.message, stack:error.stack }));
  page.on('request', req => { if (req.method() === 'POST' && new URL(req.url()).pathname === `${base}/append`) { const bytes=req.postData(),body = req.postDataJSON();assert.deepEqual(body.scope,state.scope);const index=report.networkOperations.length,artifactPath=`source-append-request-${index}.json`;appendFileSync(join(out,artifactPath),bytes,{flag:'wx'});const entry={ principal, operationId: body.operationId, digest: sha(bytes), artifactPath, kinds:body.operations.map(op=>op.kind), fileIds: body.operations.flatMap(op => op.kind === 'edit' ? op.fileIds : [op.fileId]), at: Date.now() };report.networkOperations.push(entry);appendFileSync(join(out,'network-operations.ndjson'),JSON.stringify(entry)+'\n'); } });
  page.on('response',res=>{if(res.request().method()==='POST'&&new URL(res.url()).pathname===`${base}/append`){const task=(async()=>{const bytes=await res.body(),body=JSON.parse(bytes),index=responseCaptureCounter++,artifactPath=`source-append-response-${clientKey}-${index}.json`;await writeFile(join(out,artifactPath),bytes,{flag:'wx'});client.appendResponses.push({operationId:res.request().postDataJSON().operationId,status:res.status(),sha256:sha(bytes),artifactPath,ok:body.ok,receipt:body.ok?body.value:undefined,error:body.ok?undefined:body.error});})();client.responseCaptureTasks.push(task);task.catch(error=>{report.captureErrors??=[];report.captureErrors.push({principal,boundary:'source-response',message:error.message});});}});
  await page.goto(`${state.origin}/__source-proof/login`);
  if (!workbench) {
    // Same real session endpoint and isolated cookie jar; viewers cannot enter native workbench.
    const login = await page.evaluate(async ({ principal, proofKey }) => { const r = await fetch('/__source-proof/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ principal, proofKey }) }); return { status: r.status, body: await r.json() }; }, { principal, proofKey: privateConfig.proofKey });
    assert.equal(login.status, 200);
  } else {
    await page.getByLabel('Person').selectOption(principal); await page.getByLabel('Fixture key').fill(privateConfig.proofKey);
    await page.getByRole('button', { name: 'Open workspace', exact: true }).click();
    await page.waitForURL(`${state.origin}/`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.getByText('File', { exact: true }).first().waitFor({ state: 'visible', timeout: 120000 });
    const trust = page.getByText('Yes, I trust the authors', { exact: true }); if (await trust.isVisible()) await trust.click();
    await poll(() => inspect(client), result => result.initialized && result.online && !result.fault, `${principal} actual source bootstrap`, 120000);
  }
  const session = await value(client, '/__source-proof/session', source.decodeSessionInfo);
  assert.equal(session.userId, `user_${principal}`); assert.deepEqual(session.scope, state.scope);
  const cdp = await browser.newBrowserCDPSession(); const processInfo = await cdp.send('SystemInfo.getProcessInfo'); await cdp.detach();
  client.browserPid = processInfo.processInfo.find(process => process.type === 'browser')?.id;
  return client;
}
async function open(client, path) {
  validatePath(path); const uri = `file:///workspace/repo/${path}`;
  const editor = client.page.locator(`.monaco-editor[data-uri="${uri}"]`);
  if (!(await editor.count()) || !(await editor.isVisible())) {
    await client.page.locator('body').click({ position: { x: 450, y: 25 } }); await client.page.keyboard.press('Control+p');
    const input = client.page.locator('.quick-input-widget input').filter({ visible: true }).first();
    await input.waitFor({ state: 'visible' }); await input.fill(basename(path));
    const result=client.page.locator('.quick-input-widget').getByText(basename(path), { exact: true }).first();await result.waitFor({ state: 'visible' });
    await result.click(); await editor.waitFor({ state: 'visible' });
  }
  await editor.locator('[aria-roledescription="editor"]').focus();
  await client.page.waitForFunction(uri => document.activeElement?.closest('.monaco-editor')?.getAttribute('data-uri') === uri, uri);
  return editor;
}
async function beginNativeOpen(client,path){
  validatePath(path);await client.page.locator('body').click({position:{x:450,y:25}});await client.page.keyboard.press('Control+p');
  const input=client.page.locator('.quick-input-widget input').filter({visible:true}).first();await input.waitFor({state:'visible'});await input.fill(basename(path));
  const result=client.page.locator('.quick-input-widget').getByText(basename(path),{exact:true}).first();await result.waitFor({state:'visible'});await result.click();
}
async function replaceClient(key){const previous=clients.get(key);if(previous){await previous.browser.close();browsers.delete(previous.browser);clients.delete(key);}return launch(previous?.principal??key,true,key);}
async function pendingStore(client){
  return client.page.evaluate(async()=>{
    const replicaId=sessionStorage.getItem('canvas-source-replica-v2');
    const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('canvas-source-pending-v2',1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    try{return await new Promise((resolve,reject)=>{const tx=db.transaction('replicas','readonly'),request=tx.objectStore('replicas').getAll();request.onsuccess=()=>resolve({replicaId,records:request.result});request.onerror=()=>reject(request.error);});}finally{db.close();}
  });
}
async function visibleRejection(client,pattern=/stale_source|renamed|deleted|unsupported|BOM|U\+FEFF/i){
  const rejection=client.page.locator('.theia-notification-message,.theia-message-container,.theia-notification-content,.dialogBlock').filter({hasText:pattern}).filter({visible:true}).first();
  await rejection.waitFor({state:'visible'});return rejection.innerText();
}
async function rememberTextIdentity(client,fileId){
  return client.page.evaluate(fileId=>{const observer=window.theia.container.get(Symbol.for('canvas.source.session-observer.v1'));const text=observer.getText(fileId);window.__qSourceTextIdentities??=new Map();const history=observer.getHistory(fileId);window.__qSourceTextIdentities.set(fileId,{text,doc:text.doc,history});return{fileId,integrated:Boolean(text.doc),historyPresent:Boolean(history),constructorName:text.constructor.name,text:text.toString()};},fileId);
}
async function compareTextIdentity(client,fileId){
  return client.page.evaluate(fileId=>{const observer=window.theia.container.get(Symbol.for('canvas.source.session-observer.v1')),prior=window.__qSourceTextIdentities.get(fileId),current=observer.getText(fileId);if(!prior)throw Error('Missing independent before-rename identity');return{fileId,sameYText:Object.is(prior.text,current),sameDocument:Object.is(prior.doc,current.doc),sameHistory:Object.is(prior.history,observer.getHistory(fileId)),text:current.toString()};},fileId);
}
async function pasteText(client,text){await client.page.evaluate(text=>navigator.clipboard.writeText(text),text);await client.page.keyboard.press('Control+v');}
async function insert(client, path, text, position = 'end') { await open(client, path); await client.page.keyboard.press(position === 'start' ? 'Control+Home' : 'Control+End'); await pasteText(client,text); }
async function insertAt(client, path, line, column, text) {
  await open(client,path);await client.page.keyboard.press('Control+g');
  const input=client.page.locator('.quick-input-widget input').filter({visible:true}).first();await input.waitFor({state:'visible'});
  await input.fill(`:${line}:${column}`);await input.press('Enter');await pasteText(client,text);
}
async function palette(client, label) {
  await client.page.keyboard.press('Control+Shift+p'); const input = client.page.locator('input[aria-label="Type to narrow down results."]').filter({ visible: true }).first();
  await input.waitFor({ state: 'visible' }); await input.fill(`>${label}`);
  const escaped=label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const option=client.page.getByRole('option').filter({has:client.page.locator('.label-name').filter({hasText:new RegExp(`^${escaped}$`)})});await option.waitFor({state:'visible'});await option.click();
}
async function terminalProbe(client){
  const proofPath=`/home/node/q-writer-${nonce}`,canonicalNew=`/workspace/repo/q-shell-${nonce}.txt`;
  const program=`const fs=require('node:fs');const cp=require('node:child_process');const p=${JSON.stringify(proofPath)};const nonce=${JSON.stringify(nonce)};fs.mkdirSync(p,{recursive:true});fs.writeFileSync(p+'/positive.txt',nonce);const result={nonce,pid:process.pid,ppid:process.ppid,uid:process.getuid(),positive:fs.readFileSync(p+'/positive.txt','utf8')===nonce};try{fs.writeFileSync('/workspace/repo/src/identity.ts','FORBIDDEN_TERMINAL_'+nonce);result.node={succeeded:true};}catch(e){result.node={succeeded:false,code:e.code,message:e.message};}const shell=cp.spawnSync('sh',['-c','printf terminal-probe > ${canonicalNew}'],{encoding:'utf8'});result.shell={status:shell.status,error:shell.error?.code,stderr:shell.stderr};const version=cp.spawnSync('git',['--version'],{encoding:'utf8'});result.git={available:version.status===0,version:version.stdout?.trim(),error:version.error?.code};if(result.git.available){const positive=cp.spawnSync('git',['init',p+'/git-positive'],{encoding:'utf8'});const denied=cp.spawnSync('git',['init','/workspace/repo'],{encoding:'utf8'});result.git={...result.git,positiveStatus:positive.status,canonicalStatus:denied.status,canonicalError:denied.error?.code,canonicalStderr:denied.stderr};}fs.writeFileSync(p+'/result.json',JSON.stringify(result));console.log('Q_NATIVE_TERMINAL_RESULT '+JSON.stringify(result));`;
  const encoded=Buffer.from(program).toString('base64');
  await native(client,'terminal:new');
  const input=client.page.locator('.xterm-helper-textarea').filter({visible:true}).last();await input.waitFor({state:'visible'});await input.focus();
  await client.page.keyboard.insertText(`node -e 'eval(Buffer.from(process.argv[1],"base64").toString())' '${encoded}'`);await client.page.keyboard.press('Enter');
  const result=await poll(async()=>JSON.parse(containerNode('theia','import fs from "node:fs";process.stdout.write(fs.readFileSync(process.argv[1],"utf8"));',[`${proofPath}/result.json`])),value=>value.nonce===nonce,'actual native PTY command result');
  assert.equal(result.positive,true);assert.equal(result.uid,1000);assert.ok(Number.isInteger(result.pid)&&Number.isInteger(result.ppid));
  const sentinel=`Q_CLIPBOARD_SENTINEL_${nonce}`;await client.page.evaluate(s=>navigator.clipboard.writeText(s),sentinel);await input.focus();await native(client,'terminal:select:all');await client.page.keyboard.press('Control+c');
  const output=await poll(()=>client.page.evaluate(()=>navigator.clipboard.readText()),text=>text!==sentinel&&text.includes('Q_NATIVE_TERMINAL_RESULT '),'actual native terminal buffer output');
  assert.ok(output.includes(`"nonce":"${nonce}"`));await writeFile(join(out,'native-terminal-output.txt'),output);
  assert.equal(result.node.succeeded,false,'Q_ORACLE:canonical-write: native terminal Node writer succeeded');assert.match(result.node.code,/EROFS|EACCES|EPERM/);
  assert.notEqual(result.shell.status,0,'Q_ORACLE:canonical-write: native shell writer succeeded');assert.match(result.shell.stderr,/Read-only|read.only|Permission denied/i);
  if(result.git.available){assert.equal(result.git.positiveStatus,0);assert.notEqual(result.git.canonicalStatus,0,'Q_ORACLE:canonical-write: native Git wrote canonical source');assert.match(result.git.canonicalStderr,/Read-only|read.only|Permission denied/i);}
  const taskCommands=await client.page.evaluate(()=>window.theia.container.get(Symbol.for('canvas.source.command-service.v1')).commands.filter(c=>/^task[.:]/.test(c.id)).map(({id,label})=>({id,label})));
  await artifact('native-terminal-writers.json',{...result,taskCommands,taskCapability:'Transitive harness capability; its separate native task execution remains required'});return result;
}
async function taskProbe(client){
  const name=`q_task_${nonce}`,directory=`/home/node/${name}`,script=`const fs=require('node:fs');const nonce=${JSON.stringify(name)};const p=${JSON.stringify(directory)};fs.mkdirSync(p,{recursive:true});fs.writeFileSync(p+'/positive.txt',nonce);const result={nonce,pid:process.pid,ppid:process.ppid,uid:process.getuid(),positive:fs.readFileSync(p+'/positive.txt','utf8')===nonce};try{fs.writeFileSync('/workspace/repo/src/identity.ts','FORBIDDEN_TASK_'+nonce);result.canonical={succeeded:true};}catch(e){result.canonical={succeeded:false,code:e.code,message:e.message};}fs.writeFileSync(p+'/result.json',JSON.stringify(result));console.log('Q_NATIVE_TASK_RESULT '+JSON.stringify(result));`;
  const observed=await native(client,'canvasSourceProof.task',{nonce:name,script});await artifact('native-task-events.json',observed);assert.equal(observed.error,undefined,'Actual native task must start and end');assert.equal(observed.exitCode,0);assert.equal(observed.scriptSha256,sha(script));
  const start=observed.events.find(e=>e.kind==='start-process'),end=observed.events.find(e=>e.kind==='end-process');assert.ok(Number.isInteger(start?.processId));assert.equal(end?.exitCode,0);assert.equal(start.taskName,end.taskName);
  const result=JSON.parse(containerNode('theia','import fs from "node:fs";process.stdout.write(fs.readFileSync(process.argv[1],"utf8"));',[`${directory}/result.json`]));assert.equal(result.nonce,name);assert.equal(result.positive,true);assert.equal(result.uid,1000);assert.ok(result.pid===start.processId||result.ppid===start.processId,'Task-reported process must own the actual writer');
  const input=client.page.locator('.xterm-helper-textarea').filter({visible:true}).last();await input.focus();const sentinel=`Q_TASK_CLIPBOARD_SENTINEL_${nonce}`;await client.page.evaluate(s=>navigator.clipboard.writeText(s),sentinel);await native(client,'terminal:select:all');await client.page.keyboard.press('Control+c');
  const output=await poll(()=>client.page.evaluate(()=>navigator.clipboard.readText()),text=>text!==sentinel&&text.includes('Q_NATIVE_TASK_RESULT '),'actual native task terminal output');assert.ok(output.includes(`"nonce":"${name}"`));await writeFile(join(out,'native-task-output.txt'),output);
  assert.equal(result.canonical.succeeded,false,'Q_ORACLE:canonical-write: actual native task wrote canonical source');assert.match(result.canonical.code,/EROFS|EACCES|EPERM/);await artifact('native-task-writer.json',result);return{events:observed.events,scriptSha256:observed.scriptSha256,writer:result};
}
async function setEolUi(client,path,eol){await open(client,path);await palette(client,'Change End of Line Sequence');const choice=client.page.locator('.quick-input-widget').getByText(eol.toUpperCase(),{exact:true});await choice.waitFor({state:'visible'});await choice.click();}
async function currentFile(path){return(await snapshot()).files.find(file=>file.path===path);}
async function eolCommitted(client,path,eol){const prior=await currentFile(path);await setEolUi(client,path,eol);const committed=await poll(()=>currentFile(path),file=>file.eol===eol&&file.eolRevision!==prior.eolRevision,`native ${eol} source commit`);await poll(()=>inspect(client),s=>s.files.find(f=>f.id===committed.id)?.eolRevision===committed.eolRevision&&s.models.find(m=>m.fileId===committed.id)?.history.busy===false,'native EOL receipt/history continuation settled');return committed;}
async function historyKey(client,path,direction){await open(client,path);await client.page.keyboard.press(direction==='undo'?'Control+z':'Control+Shift+z');}
async function historyEol(client,path,direction,eol){const prior=await currentFile(path);await historyKey(client,path,direction);const committed=await poll(()=>currentFile(path),file=>file.eol===eol&&file.eolRevision!==prior.eolRevision,`native ${direction} EOL commit`);await poll(()=>inspect(client),s=>s.files.find(f=>f.id===committed.id)?.eolRevision===committed.eolRevision&&s.models.find(m=>m.fileId===committed.id)?.history.busy===false,'native inverse receipt/history continuation settled');return committed;}
async function createFixture(path,text='base\n'){
  const result=await native(clients.get('alice'),'canvasSourceProof.apply',{operations:[{kind:'create',path},{kind:'text',path,startLine:0,startCharacter:0,endLine:0,endCharacter:0,text}]});assert.equal(result.isApplied,true);
  await clean(clients.get('alice'));await clean(clients.get('bob'));return currentFile(path);
}
async function rejectHistory(client,path){
  const before=database(),stateBefore=await inspect(client),modelBefore=stateBefore.models.find(m=>m.uri.endsWith('/'+path)),eventsBefore=stateBefore.events.filter(e=>e.kind==='writer-rejected').length;
  await historyKey(client,path,'undo');await poll(()=>inspect(client),s=>s.events.filter(e=>e.kind==='writer-rejected').length>eventsBefore,'visible guarded history rejection');
  const after=await inspect(client);assert.equal(after.events.filter(e=>e.kind==='writer-rejected').at(-1).code,'stale_source');assert.deepEqual(database(),before);
  assert.deepEqual(after.models.find(m=>m.fileId===modelBefore.fileId).history.undo,modelBefore.history.undo);return{headUnchanged:before.head,historyPreserved:true};
}
function hocusFrame(type,subtype,bytes){const encoder=encoding.createEncoder();encoding.writeVarString(encoder,state.scope.workspaceId);encoding.writeVarUint(encoder,type);encoding.writeVarUint(encoder,subtype);if(bytes)encoding.writeVarUint8Array(encoder,bytes);return Array.from(encoding.toUint8Array(encoder));}
async function sourceSocket(client){
  const id=`q_hocus_${nonce}_${randomBytes(3).toString('hex')}`;
  await client.page.evaluate(id=>new Promise((resolveSocket,reject)=>{
    const ws=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/source-sync`);ws.binaryType='arraybuffer';
    window.__qSourceProofSockets??=new Map();const entry={ws,frames:[],closed:false};window.__qSourceProofSockets.set(id,entry);
    ws.onmessage=event=>{if(entry.frames.length>=4096){ws.close();throw Error('Independent Hocus frame bound exceeded');}entry.frames.push(Array.from(new Uint8Array(event.data)));};
    ws.onclose=event=>{entry.closed=true;entry.closeCode=event.code;};ws.onerror=()=>reject(Error('Actual Hocus socket failed'));
    ws.onopen=()=>resolveSocket();
  }),id);
  const auth=encoding.createEncoder();encoding.writeVarString(auth,state.scope.workspaceId);encoding.writeVarUint(auth,2);encoding.writeVarUint(auth,0);encoding.writeVarString(auth,'proof-cookie');
  const result={id,client,doc:source.createSourceDoc(),frames:[],closed:false};
  await sendSourceSocket(result,Array.from(encoding.toUint8Array(auth)));
  await poll(()=>drainSourceSocket(result),socket=>socket.frames.some(frame=>frame.type===2),'real Hocus authentication response');
  await sendSourceSocket(result,hocusFrame(0,0,source.Y.encodeStateVector(result.doc)));
  await poll(()=>drainSourceSocket(result),socket=>socket.frames.some(frame=>frame.type===0&&[1,2].includes(frame.subtype)),'real Hocus committed bootstrap');
  return result;
}
async function sendSourceSocket(socket,bytes){await socket.client.page.evaluate(({id,bytes})=>{const entry=window.__qSourceProofSockets.get(id);if(entry.ws.readyState!==WebSocket.OPEN)throw Error('Actual Hocus socket not open');entry.ws.send(new Uint8Array(bytes));},{id:socket.id,bytes});}
async function drainSourceSocket(socket){
  const value=await socket.client.page.evaluate(id=>{const entry=window.__qSourceProofSockets.get(id);return{frames:entry.frames.splice(0),closed:entry.closed,closeCode:entry.closeCode};},socket.id);
  for(const bytes of value.frames){const decoder=decoding.createDecoder(new Uint8Array(bytes));const name=decoding.readVarString(decoder),type=decoding.readVarUint(decoder);assert.equal(name,state.scope.workspaceId);const frame={type,sha256:sha(new Uint8Array(bytes))};
    if(type===0){frame.subtype=decoding.readVarUint(decoder);if([1,2].includes(frame.subtype)){const update=decoding.readVarUint8Array(decoder);source.Y.applyUpdate(socket.doc,update,'actual-hocus-wire');frame.updateSha256=sha(update);}}
    if(type===8)frame.status=decoding.readVarUint(decoder);socket.frames.push(frame);
  }socket.closed=value.closed;socket.closeCode=value.closeCode;return socket;
}
async function closeSourceSocket(socket){try{await socket.client.page.evaluate(id=>window.__qSourceProofSockets.get(id)?.ws.close(),socket.id);}finally{socket.doc.destroy();}}
async function sourceEvents(client){
  const credential=await cookie(client);
  return new Promise((resolveEvents,reject)=>{const record={events:[],closed:false};const req=http.get({hostname:'127.0.0.1',port:state.port,path:`${base}/events`,headers:{Host:new URL(state.origin).host,Origin:state.origin,Cookie:credential}},res=>{
    if(res.statusCode!==200){res.resume();reject(Error(`Actual SSE rejected ${res.statusCode}`));return;}let buffered='';
    res.on('data',chunk=>{buffered+=chunk.toString();if(buffered.length>16*1024*1024){req.destroy();return;}let index;while((index=buffered.indexOf('\n\n'))!==-1){const message=buffered.slice(0,index);buffered=buffered.slice(index+2);const event=/^event: (.+)$/m.exec(message)?.[1],data=/^data: (.+)$/m.exec(message)?.[1];if(event&&data)record.events.push({event,data:JSON.parse(data)});}});
    res.on('error',()=>{});res.on('close',()=>{record.closed=true;});record.close=()=>{req.destroy();closers.delete(record.close);};closers.add(record.close);resolveEvents(record);
  });req.on('error',error=>{record.closed=true;reject(error);});});
}
async function nativeSocket(client){
  const id=`q_native_${nonce}_${randomBytes(3).toString('hex')}`;
  await client.page.evaluate(id=>{window.__qNativeProofSockets??=new Map();const ws=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/socket.io/?EIO=4&transport=websocket`);const entry={ws,opened:false,engineOpen:false,closed:false};window.__qNativeProofSockets.set(id,entry);ws.onopen=()=>{entry.opened=true;};ws.onmessage=event=>{if(typeof event.data==='string'&&event.data.startsWith('0{'))entry.engineOpen=true;if(event.data==='2')ws.send('3');};ws.onclose=event=>{entry.closed=true;entry.closeCode=event.code;};ws.onerror=()=>{entry.error=true;};},id);
  const status=()=>client.page.evaluate(id=>{const e=window.__qNativeProofSockets.get(id);return{opened:e.opened,engineOpen:e.engineOpen,closed:e.closed,closeCode:e.closeCode,error:e.error};},id);
  await poll(status,s=>s.opened&&s.engineOpen&&!s.closed,'actual authenticated native Engine.IO admission');
  return{status,close:()=>client.page.evaluate(id=>window.__qNativeProofSockets.get(id)?.ws.close(),id)};
}
async function admissionSessionExpiry(){
  const b=clients.get('bob'),path='src/identity.ts',held=await holdAppend(b);await insert(b,path,`// EXPIRED_ADMISSION_${nonce}\n`);const captured=await held.ready,before=database();
  owned('postgres');const app=`q_admission_${nonce}`;
  const observer=spawn('docker',['exec','-i',state.containers.postgres.id,'env',`PGAPPNAME=${app}`,'psql','-X','-q','-U','canvas_source','-d','canvas_source','-At','-v','ON_ERROR_STOP=1'],{stdio:['pipe','pipe','pipe']});
  let stdout='',stderr='',exited=false,exitCode=null,spawnError;observer.stdout.on('data',chunk=>{stdout+=chunk.toString();});observer.stderr.on('data',chunk=>{stderr+=chunk.toString();});observer.on('error',error=>{spawnError=error.message;exited=true;});observer.on('exit',code=>{exited=true;exitCode=code;});
  const send=query=>{assert.equal(exited,false,spawnError??stderr);observer.stdin.write(query+'\n');};
  const waitMarker=marker=>poll(async()=>({stdout,stderr,exited,exitCode,spawnError}),value=>{if(value.exited&&!value.stdout.includes(marker))throw Error(`Scoped observer ended before ${marker}: ${value.spawnError??value.stderr}`);return value.stdout.includes(marker);},`PostgreSQL observer ${marker}`,10000);
  let released=false,waiting;
  try{
    send(`BEGIN; UPDATE source_sessions SET expires_at=clock_timestamp()+interval '4 seconds' WHERE workspace_id=${sqlQuote(state.scope.workspaceId)} AND user_id='user_bob'; SELECT 'Q_SESSION_ROW_LOCKED_${nonce}';`);await waitMarker(`Q_SESSION_ROW_LOCKED_${nonce}`);
    held.release();await held.dispose();
    waiting=await poll(async()=>JSON.parse(sql(`SELECT COALESCE(json_agg(json_build_object('pid',pid,'waitEventType',wait_event_type,'waitEvent',wait_event)),'[]'::json) FROM pg_stat_activity WHERE datname='canvas_source' AND application_name<>${sqlQuote(app)} AND wait_event_type='Lock' AND query LIKE 'SELECT token_hash,revocation_epoch FROM source_sessions%FOR SHARE'`)),rows=>rows.length>0,'actual append waiting on retained session row',5000);
    send(`SELECT pg_sleep(4.2); SELECT CASE WHEN bool_and(expires_at<clock_timestamp()) THEN 'Q_SESSION_EXPIRED_${nonce}' ELSE 'Q_SESSION_NOT_EXPIRED_${nonce}' END FROM source_sessions WHERE workspace_id=${sqlQuote(state.scope.workspaceId)} AND user_id='user_bob';`);await waitMarker(`Q_SESSION_EXPIRED_${nonce}`);
    send('COMMIT;');released=true;
    await poll(()=>b.appendResponses,rows=>rows.some(row=>row.operationId===captured.operationId&&row.status===403&&row.error?.code==='forbidden'),'actual expiry rejected after admission lock wait');
    assert.deepEqual(database(),before);await artifact('admission-expiry-draft.json',await native(b,'canvas.source.exportDraft',false));
    await artifact('admission-expiry.json',{operationId:captured.operationId,waiting,actualDatabaseClockPassedExpiry:true,observerMarkers:stdout.split('\n').filter(line=>line.startsWith('Q_SESSION_')),authorityUnchanged:true});
  }finally{
    if(!exited){observer.stdin.end(`${released?'':'ROLLBACK;\n'}\\q\n`);await poll(async()=>exited,value=>value,'scoped observer exit',5000).catch(()=>{observer.kill('SIGTERM');});}
    await artifact('admission-observer.json',{released,exitCode,spawnError,stdout,stderr});
  }
  await b.browser.close();browsers.delete(b.browser);clients.delete('bob');await launch('bob');return{operationId:captured.operationId,waitObserved:waiting,expiredSessionDidNotCommit:true};
}
async function holdAppend(client) {
  let release, reached,deadline,finish,routeError; const ready = new Promise((resolveReady,rejectReady) => { reached=value=>{clearTimeout(deadline);resolveReady(value);};deadline=setTimeout(()=>rejectReady(new Error('No actual native append reached the verifier request hold')),30000);deadline.unref(); });ready.catch(()=>{});const gate = new Promise(resolveGate => { release = resolveGate; }),continued=new Promise(resolveContinued=>{finish=resolveContinued;}); let captured;
  const pattern = `**${base}/append`;
  const handler = async route => { if (captured || route.request().method() !== 'POST') {try{await route.continue();}catch(error){routeError=error;}return;} captured = route.request().postDataJSON(); reached(captured); await gate;try{await route.continue();}catch(error){routeError=error;}finally{finish();} };
  await client.context.route(pattern, handler);
  const control = { ready, get request() { return captured; }, release, async dispose() { clearTimeout(deadline);release();if(captured)await continued;await client.context.unroute(pattern, handler); holds.delete(control);if(routeError)throw routeError; } }; holds.add(control); return control;
}
async function clean(client) { const target=await snapshot(client);return poll(() => inspect(client), s => s.initialized && s.online && !s.pending.length && !s.draft && !s.fault && s.revision.sequence>=target.revision.sequence, `${client.principal} durable queue clear and caught up to independently read head`); }
async function consistent(label) {
  const current = await snapshot();
  const projection = await poll(() => value(clients.get('alice'), `${base}/projection`, source.decodeProjection), p => p.state === 'ready' && p.acknowledgment.revision.id === current.revision.id && p.acknowledgment.manifestHash === current.manifestHash, 'exact committed projection');
  const db = database(); assert.equal(db.revision.id, current.revision.id); assert.equal(db.manifestHash, current.manifestHash);
  assert.deepEqual(db.manifest, current.files); assert.equal(await source.manifestHash(state.scope, current.files), current.manifestHash);
  const files = [];
  for (const file of current.files) {
    const blob = await request(clients.get('alice'), `${base}/blobs/${file.blob}`); assert.equal(blob.status, 200);
    const a = projectedBytes('source', file.path), b = projectedBytes('theia', file.path);
    assert.equal(sha(blob.bytes), file.blob); assert.equal(sha(a), file.blob); assert.equal(sha(b), file.blob); assert.equal(a.length, file.bytes);
    files.push({ path: file.path, id: file.id, sha256: file.blob, bytes: file.bytes, encoding: file.encoding, eol: file.eol, utf8Bom: file.utf8Bom });
  }
  await artifact(`${label}-consistency.json`, { revision: current.revision, manifestHash: current.manifestHash, projection, db, files });
  return { snapshot: current, db, files };
}
async function observe(client, paths, suffix) { const name = `q_${nonce}_${client.principal}_${suffix}`; await native(client, 'canvasSourceProof.observe', { paths, nonce: name }); return name; }
async function observations(client, name) { const data = await native(client, 'canvasSourceProof.observations', name); await artifact(`${name}.json`, data); return data; }
async function reached(client, id) { return poll(() => native(client, 'canvas.source.proof.inspect'), data => data.entries.some(entry => entry.id === id && ['reached','failed'].includes(entry.state)), 'actual native proof gate'); }
const logical = text => text.replaceAll('\r\n', '\n');
async function revokedInsertFailure(){
  const a=clients.get('alice'),path='src/identity.ts',role=privateConfig.database.user;assert.match(role,/^[a-z_][a-z0-9_]*$/);
  const canInsert=()=>sql(`SELECT has_table_privilege(${sqlQuote(role)},'source_commits','INSERT')`)==='t';assert.equal(canInsert(),true);
  const observer=await observe(a,[path],'insert-denied-save'),held=await holdAppend(a);await insert(a,path,`// revoked_insert_${nonce}\n`);const captured=await held.ready,before=database();let revoked=false;
  try{
    adminSql(`REVOKE INSERT ON source_commits FROM "${role}"`);revoked=true;assert.equal(canInsert(),false,'Application INSERT revocation must be effective');held.release();await held.dispose();
    await poll(()=>a.appendResponses,rows=>rows.some(row=>row.operationId===captured.operationId&&!row.ok&&row.error?.code==='storage_unavailable'),'actual application-role INSERT rejection');
    assert.deepEqual(database(),before);const model=(await inspect(a)).models.find(m=>m.uri.endsWith('/'+path));assert.equal(model.dirty,true);await open(a,path);await a.page.keyboard.press('Control+s');await pause(500);
    assert.equal((await observations(a,observer)).events.some(event=>event.kind==='save'),false,'Q_ORACLE:durable-save: Saved occurred while actual INSERT was forbidden');assert.equal((await inspect(a)).models.find(m=>m.fileId===model.fileId).dirty,true,'Q_ORACLE:durable-save: rejected INSERT became clean');assert.deepEqual(database(),before);
    await artifact('revoked-insert-rejection.json',{role,actualPrivilege:false,operationId:captured.operationId,responses:a.appendResponses.filter(row=>row.operationId===captured.operationId),databaseUnchanged:true,kind:'Real application-role permission denial; not disk failure or commit uncertainty'});
  }finally{if(revoked)adminSql(`GRANT INSERT ON source_commits TO "${role}"`);}
  assert.equal(canInsert(),true);await native(a,'canvas.source.reconcile');await clean(a);assert.equal(database().commits.filter(c=>c.operationId===captured.operationId).length,1);await consistent('revoked-insert-recovered');return{role,operationId:captured.operationId,actualRevokedInsertRejected:true,exactPrivilegeRestored:true,oneRecoveredCommit:true};
}


let diagnosticPhase='bootstrap';const timeline=[],nativeSamples=[],receipts=[];let oldPath,newPath,file;
const phase=name=>{diagnosticPhase=name;timeline.push({phase:name,at:Date.now()});};
async function bounded(promise,label){return Promise.race([promise,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Diagnostic capture timeout: '+label)),10000);timer.unref();})]);}
async function capture(client,label){
 const results={principal:client.principal,phase:diagnosticPhase,at:Date.now()};
 try{results.native=await bounded(inspect(client),'native inspect');}catch(error){results.nativeError={message:error.message,stack:error.stack};}
 if(oldPath)try{results.plugin=await bounded(native(client,'canvasSourceProof.snapshot',[oldPath,newPath]),'plugin snapshot');}catch(error){results.pluginError={message:error.message,stack:error.stack};}
 try{results.nativeLanguages=await client.page.evaluate(()=>{const models=window.monaco?.editor?.getModels?.();return{available:Boolean(models),models:models?.map(m=>({uri:m.uri.toString(),modelId:m.id,languageId:m.getLanguageId(),disposed:m.isDisposed()}))??[]};});}catch(error){results.nativeLanguageError=error.message;}
 await artifact(`${label}-${client.principal}.json`,results);return results;
}
try{
 const initial=database();assert.equal(initial.head,21);assert.deepEqual(initial,JSON.parse(await readFile('/tmp/canvas-arch02-366910d-normal/failure-database.json')));await artifact('initial-authority.json',initial);
 const a=await launch('alice'),b=await launch('bob');report.browserPids=[a.browserPid,b.browserPid];for(const client of[a,b])client.page.on('response',res=>{if(res.request().method()==='POST'&&new URL(res.url()).pathname===`${base}/append`)receipts.push({principal:client.principal,at:Date.now(),phase:diagnosticPhase,operationId:res.request().postDataJSON().operationId,status:res.status()});});
 phase('prepare-new-task-file');oldPath=`qa-bug050-${nonce}.txt`;newPath=`qa-bug050-renamed-${nonce}.txt`;file=await createFixture(oldPath,'single base\n');await insert(a,oldPath,`local history ${nonce}\n`);await clean(a);await open(b,oldPath);await clean(b);
 report.observers={};for(const client of[a,b]){await native(client,'canvas.source.observeNative',[oldPath]);report.observers[client.principal]=await observe(client,[oldPath,newPath],'bug050');await capture(client,'before-rename');}
 const before=database();assert.equal(before.head,23);await artifact('before-rename-authority.json',before);await artifact('before-rename-source-wire.json',(await request(a,`${base}/snapshot`)).json);report.beforeRenameErrorCount=report.browserErrors.length;
 phase('rename-dispatched');let commandDone=false,commandResult,commandError;const operation=native(a,'canvasSourceProof.apply',{operations:[{kind:'rename',path:oldPath,newPath}]}).then(result=>{commandResult=result;commandDone=true;}).catch(error=>{commandError={message:error.message,stack:error.stack};commandDone=true;});
 phase('automatic-reopen-observation');const deadline=Date.now()+8000;let stableCount=0;
 while(Date.now()<deadline){const sample={at:Date.now(),commandDone,clients:[]};for(const client of[a,b]){try{const current=await bounded(inspect(client),'sampling native registry');sample.clients.push({principal:client.principal,revision:current.revision,pending:current.pending,draft:current.draft,fault:current.fault,models:current.models.filter(m=>m.fileId===file.id),nativeEditors:current.runtimeIdentity.nativeEditors.filter(e=>e.uri?.includes(oldPath)||e.uri?.includes(newPath)),events:current.events.filter(e=>e.fileId===file.id||e.kind==='draft-retained').slice(-20)});}catch(error){sample.clients.push({principal:client.principal,error:error.message});}}
 nativeSamples.push(sample);if(commandDone&&sample.clients.every(c=>c.nativeEditors?.some(e=>e.uri===`file:///workspace/repo/${newPath}`)))stableCount++;else stableCount=0;if(stableCount>=10)break;await pause(50);}
 phase('capture-after-automatic-reopen');for(const client of[a,b])await capture(client,'after-rename');
 const after=database();await artifact('after-rename-authority.json',after);await artifact('after-rename-source-wire.json',(await request(a,`${base}/snapshot`)).json);report.command={done:commandDone,result:commandResult,error:commandError};assert.equal(commandDone,true,'Native rename did not finish');assert.equal(commandError,undefined);assert.equal(commandResult.isApplied,true);assert.equal(after.head,before.head+1);assert.equal(after.manifest.find(f=>f.id===file.id).path,newPath);assert.equal(after.manifest.find(f=>f.id===file.id).blob,before.manifest.find(f=>f.id===file.id).blob);
 const errors=report.browserErrors.slice(report.beforeRenameErrorCount);report.result=errors.length?'observed_native_rename_errors':'no_exception_reproduction';report.bug='BUG-050';report.newFile={fileId:file.id,oldPath,newPath};report.observedErrors=errors;report.sourceHistory={initialHead:initial.head,beforeRenameHead:before.head,afterRenameHead:after.head};report.boundary='One separately authorized native rename diagnostic on new task-only files. It does not reset/retry original A02-06 or advance acceptance. No manual reopen or undo occurred after rename.';
}catch(error){report.result='diagnostic_failed';report.failure={message:error.message,stack:error.stack};process.exitCode=1;}
finally{
 phase('best-effort-buffer-capture');for(const [key,client]of clients){try{await artifact(`native-callbacks-${key}.json`,await bounded(native(client,'canvas.source.nativeObservations'),'native callback buffer'));}catch(error){await artifact(`native-callback-error-${key}.json`,{message:error.message,stack:error.stack});}const name=report.observers?.[client.principal];if(name)try{await artifact(`plugin-callbacks-${key}.json`,await bounded(native(client,'canvasSourceProof.observations',name),'plugin callback buffer'));}catch(error){await artifact(`plugin-callback-error-${key}.json`,{message:error.message,stack:error.stack});}try{await artifact(`final-draft-${key}.json`,await native(client,'canvas.source.exportDraft',false));}catch{}await Promise.allSettled(client.responseCaptureTasks);await artifact(`responses-${key}.json`,client.appendResponses);try{await client.page.screenshot({path:join(out,`after-${key}.png`)});}catch{}}
 await artifact('native-samples.json',nativeSamples);await artifact('timeline.json',{timeline,receipts,errors:report.browserErrors});for(const browser of browsers)await browser.close();report.finalCommit=git('rev-parse','HEAD');report.sourceDirtyAfter=git('status','--porcelain')!=='';report.finishedAt=new Date().toISOString();await artifact('report.json',report);console.log(JSON.stringify({result:report.result,newFile:report.newFile,sourceHistory:report.sourceHistory,errors:report.observedErrors?.map(e=>({principal:e.principal,message:e.message})),failure:report.failure}));
}
