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
  invocation: 'node /tmp/canvas-arch02-independent-core-f9866e9.mjs --execute --stage core --variant none --repo PATH --runtime /tmp/EXACT_ARCHIVED_CODEC_WITH_LOCKED_DEPS --commit FULL_SHA --state PRIVATE_STATE --run-id OWNED_ID --build-dir BUILD_EVIDENCE --out NEW_TMP_DIR',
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
  const client = { principal, clientKey, browser, context, page, appendResponses:[],responseCaptureTasks:[],observerNames:[] }; clients.set(clientKey, client);
  page.on('pageerror', error => report.browserErrors.push({ principal, at:Date.now(), group:report.checks.at(-1)?.id??null, message: error.message, stack:error.stack }));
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
async function leaveWorkbenchThroughUnload(client,label){
  // A real navigation invokes the actual browser beforeunload path. Keep the
  // same page/context so the origin's sessionStorage replica and IndexedDB live.
  // Never use page.close({runBeforeUnload:false}), synthetic disposal, or a
  // source command which bypasses a dirty editor's native close protection.
  const dialogs=[],tasks=[];let unexpected;
  const listener=dialog=>{const task=(async()=>{const entry={type:dialog.type(),message:dialog.message(),at:Date.now()};dialogs.push(entry);if(dialog.type()==='beforeunload'){entry.action='accept-real-leave-confirmation';await dialog.accept();}else{entry.action='dismiss-unexpected-dialog';unexpected=new Error(`Unexpected dialog during real browser departure: ${dialog.type()}`);await dialog.dismiss();}})();tasks.push(task);};
  client.page.on('dialog',listener);
  try{await client.page.goto('about:blank',{waitUntil:'domcontentloaded',timeout:30000});await Promise.all(tasks);assert.equal(client.page.url(),'about:blank');}
  finally{client.page.off('dialog',listener);await artifact(`${label}-unload.json`,{method:'same-page navigation through native beforeunload',dialogs,location:client.page.url(),browserPid:client.browserPid});}
  if(unexpected)throw unexpected;
}
async function reopenSameWorkbench(client){
  await client.page.goto(`${state.origin}/`,{waitUntil:'domcontentloaded',timeout:120000});
  await client.page.getByText('File',{exact:true}).first().waitFor({state:'visible',timeout:120000});
  const trust=client.page.getByText('Yes, I trust the authors',{exact:true});if(await trust.isVisible())await trust.click();
  return poll(()=>inspect(client),s=>s.initialized&&!s.fault,'same-page source bootstrap without opening the deleted file',120000);
}
async function nativePendingClose(client,path,fileId){
  const uri=`file:///workspace/repo/${path}`,before=await inspect(client);
  assert.ok(before.models.some(model=>model.fileId===fileId&&model.dirty));
  assert.equal(before.runtimeIdentity.nativeEditors.filter(editor=>editor.uri===uri).length,1,'Use exactly one real native editor for this close gesture');
  await open(client,path);
  // The pinned web workbench registers Alt+W; Ctrl+W belongs to the browser.
  await client.page.keyboard.press('Alt+w');
  const dialog=client.page.locator('.dialogBlock').filter({hasText:'Do you want to save the changes'}).filter({hasText:basename(path)}).filter({visible:true}).first();
  const outcome=await poll(async()=>{const state=await inspect(client);return{dialogVisible:await dialog.isVisible(),state};},value=>value.dialogVisible||!value.state.runtimeIdentity.nativeEditors.some(editor=>editor.uri===uri),'real close dialog or actual native editor departure');
  const result={gesture:'Alt+W',fileId,path,before,observed:outcome.state};
  if(outcome.dialogVisible){
    result.disposition='protected-by-native-save-dialog';result.dialogText=await dialog.innerText();
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await dialog.waitFor({state:'hidden'});
    result.after=await inspect(client);assert.ok(result.after.runtimeIdentity.nativeEditors.some(editor=>editor.uri===uri));assert.ok(result.after.models.some(model=>model.fileId===fileId&&model.dirty));
  }else{
    result.after=await inspect(client);result.disposition=result.after.models.some(model=>model.fileId===fileId)?'native-editor-closed-binding-retained':'native-editor-and-binding-closed';
  }
  await artifact('pending-native-close.json',result);return result;
}
async function pendingDraftAcrossViewDeparture(closeGesture=true){
  const prefix=closeGesture?'closed-pending':'reloaded-pending';
  let a=clients.get('alice');const b=clients.get('bob'),path=`qa-${prefix}-${nonce}.txt`,file=await createFixture(path,'retained closed-view base\n');
  const marker=`closed_pending_${nonce}_😀e\u0301\n`,uri=`file:///workspace/repo/${path}`;
  await open(a,path);await native(a,'canvas.source.observeNative',[path]);const baseline=database(),beforeNetwork=report.networkOperations.length;
  await a.context.setOffline(true);await insert(a,path,marker);
  const pending=await poll(()=>inspect(a),s=>s.pending.some(p=>p.files.includes(file.id)),'real offline native edit queued');
  const prior=await native(a,'canvas.source.exportDraft',false),ids=prior.operations.map(operation=>operation.operationId);
  assert.ok(ids.length);assert.equal(prior.rendered[file.id],'retained closed-view base\n'+marker);
  const stored=await poll(()=>pendingStore(a),s=>s.records.some(record=>ids.every(id=>record.pending.some(operation=>operation.operationId===id))),'strict pending store before real view departure');
  const persisted=stored.records.find(record=>ids.every(id=>record.pending.some(operation=>operation.operationId===id)));
  assert.deepEqual(persisted.pending,prior.operations);assert.equal(persisted.pendingRendered?.[file.id],prior.rendered[file.id],'Readable pending text must be durably available before browser departure');assert.equal(persisted.draft,null);assert.deepEqual(database(),baseline);
  const history=pending.models.find(model=>model.fileId===file.id)?.history;assert.ok(history?.undo.some(entry=>entry.kind==='text'));
  await artifact(`${prefix}-before.json`,{file,uri,replicaId:stored.replicaId,originalRequestSha256:prior.operations.map(operation=>({operationId:operation.operationId,sha256:sha(JSON.stringify(operation))})),rendered:prior.rendered[file.id],operations:prior.operations,history,store:persisted,native:pending,database:baseline});
  const close=closeGesture?await nativePendingClose(a,path,file.id):{disposition:'separate-pending-store-reload-case'};
  assert.deepEqual((await native(a,'canvas.source.exportDraft',false)).operations,prior.operations,'A native close must not discard queued operation identity');
  assert.equal((await native(a,'canvas.source.exportDraft',false)).rendered[file.id],prior.rendered[file.id],'A native close must not discard rendered pending work');
  await artifact(`${prefix}-native-callbacks.json`,await native(a,'canvas.source.nativeObservations'));
  if(close.disposition==='native-editor-and-binding-closed'){
    // Qualify the same-document boundary only if the real native gesture has
    // actually removed its binding. Never simulate the SF component setup.
    const deletion=await native(b,'canvasSourceProof.apply',{operations:[{kind:'delete',path}]});assert.equal(deletion.isApplied,true);await clean(b);const deleted=database();
    assert.equal(deleted.head,baseline.head+1);await a.context.setOffline(false);
    const retained=await poll(()=>inspect(a),s=>Boolean(s.draft),'actual closed-binding peer deletion retained pending work');
    const draft=await native(a,'canvas.source.exportDraft',false);await artifact(`${prefix}-same-document.json`,{draft,native:retained,database:deleted,appendResponses:a.appendResponses.filter(row=>ids.includes(row.operationId))});
    assert.deepEqual(draft.operations,prior.operations);assert.equal(draft.rendered[file.id],prior.rendered[file.id],'BUG-051: actual native binding closure lost readable pending text');assert.deepEqual(draft.unavailableFileIds??[],[]);assert.deepEqual(draft.history[file.id],history,'Same-document quarantine must retain existing local history description');
    assert.ok(!retained.models.some(model=>model.fileId===file.id));assert.ok(!retained.runtimeIdentity.nativeEditors.some(editor=>editor.uri===uri));assert.deepEqual(database(),deleted);assert.ok(ids.every(id=>!deleted.commits.some(commit=>commit.operationId===id)));
    const allowed=new Set([...deleted.manifest.filter(item=>item.encoding==='utf8').map(item=>item.id),file.id]);assert.ok(Object.keys(draft.rendered).every(id=>allowed.has(id)),'Draft must not export unrelated acknowledged tombstoned roots');
    await poll(()=>pendingStore(a),s=>s.records.some(record=>record.draft&&JSON.stringify(record.draft)===JSON.stringify(draft)),'closed-binding draft persisted before reload');
    const networkAtReload=report.networkOperations.length;await leaveWorkbenchThroughUnload(a,`${prefix}-live-draft`);await reopenSameWorkbench(a);assert.deepEqual(await native(a,'canvas.source.exportDraft',false),draft);assert.equal((await pendingStore(a)).replicaId,stored.replicaId);await pause(1100);assert.equal(report.networkOperations.length,networkAtReload);assert.deepEqual(database(),deleted);
    await artifact(`${prefix}-live-draft-reload.json`,{draft:await native(a,'canvas.source.exportDraft',false),native:await inspect(a),store:await pendingStore(a)});
    a=await replaceClient('alice');await consistent('native-closed-pending-recovered');
    const reloadRecovery=await pendingDraftAcrossViewDeparture(false);
    return{nativeCloseDisposition:close.disposition,sameDocumentClosedBindingVerified:true,originalOperationIds:ids,existingHistoryDescriptionPreserved:true,reloadRecovery};
  }
  // A protected close remains protected. Depart the actual browser document,
  // with its genuine confirmation, before the peer commits the deletion.
  await leaveWorkbenchThroughUnload(a,`${prefix}-first`);
  const deletion=await native(b,'canvasSourceProof.apply',{operations:[{kind:'delete',path}]});assert.equal(deletion.isApplied,true);await clean(b);const deleted=database();
  assert.equal(deleted.head,baseline.head+1);assert.ok(!deleted.manifest.some(item=>item.id===file.id||item.path===path));
  await artifact(`${prefix}-deletion.json`,{result:deletion,database:deleted});
  await a.context.setOffline(false);await reopenSameWorkbench(a);
  await poll(()=>a.appendResponses,rows=>rows.some(row=>ids.includes(row.operationId)&&!row.ok&&row.error?.code==='stale_source'),'actual restored pending request rejected for deleted identity');
  const restored=await poll(()=>inspect(a),s=>Boolean(s.draft),'restored no-binding pending work quarantined');
  const draft=await native(a,'canvas.source.exportDraft',false),afterStore=await pendingStore(a);
  await artifact(`${prefix}-recovery.json`,{draft,native:restored,store:afterStore,appendResponses:a.appendResponses.filter(row=>ids.includes(row.operationId)),network:report.networkOperations.slice(beforeNetwork)});
  assert.equal(afterStore.replicaId,stored.replicaId,'Recovery must use the same browser replica');
  assert.deepEqual(draft.operations,prior.operations);assert.equal(draft.rendered[file.id],prior.rendered[file.id],'BUG-051: reload of a deleted pending FileId lost readable rendered work');assert.deepEqual(draft.unavailableFileIds??[],[]);
  const allowed=new Set([...deleted.manifest.filter(item=>item.encoding==='utf8').map(item=>item.id),file.id]);assert.ok(Object.keys(draft.rendered).every(id=>allowed.has(id)),'Draft must not export unrelated acknowledged tombstoned roots');
  assert.equal(draft.reason,'stale_source');assert.ok(ids.includes(draft.rejected));assert.equal(restored.pending.length,0);
  assert.ok(!restored.models.some(model=>model.fileId===file.id));assert.ok(!restored.runtimeIdentity.nativeEditors.some(editor=>editor.uri===uri));assert.ok(!restored.runtimeIdentity.canonicalUris.includes(uri));
  assert.deepEqual(database(),deleted);assert.ok(ids.every(id=>!deleted.commits.some(commit=>commit.operationId===id)));
  for(const operation of prior.operations){const requests=report.networkOperations.slice(beforeNetwork).filter(entry=>entry.operationId===operation.operationId);if(requests.length){for(const requestEntry of requests)assert.deepEqual(JSON.parse(await readFile(join(out,requestEntry.artifactPath))),operation);}}
  assert.ok(report.networkOperations.slice(beforeNetwork).some(entry=>entry.operationId===ids[0]));
  await poll(()=>pendingStore(a),s=>s.records.some(record=>record.draft&&JSON.stringify(record.draft)===JSON.stringify(draft)),'exact quarantined draft persisted before second reload');
  // This is persistence of the explicit recovery packet. Cross-reload live
  // UndoManager identity/history is not asserted or inferred from this packet.
  const networkAtDraftReload=report.networkOperations.length;await leaveWorkbenchThroughUnload(a,`${prefix}-second`);await reopenSameWorkbench(a);
  const reloaded=await native(a,'canvas.source.exportDraft',false);assert.deepEqual(reloaded,draft);assert.equal((await pendingStore(a)).replicaId,stored.replicaId);
  await pause(1100);assert.equal(report.networkOperations.length,networkAtDraftReload,'Reloading an explicit draft must not silently submit its rejected work');assert.deepEqual(database(),deleted);
  await artifact(`${prefix}-second-reload.json`,{draft:reloaded,native:await inspect(a),store:await pendingStore(a),database:database()});
  a=await replaceClient('alice');assert.ok(!(await snapshot()).files.some(item=>item.id===file.id||item.path===path));await consistent('closed-pending-recovered');
  return{nativeCloseDisposition:close.disposition,deletedFileId:file.id,originalOperationIds:ids,originalRequestsPreserved:true,actualServiceRejection:'stale_source',sameBrowserReplica:true,readableDraftPreserved:true,explicitDraftSurvivedSecondReload:true,inMemoryHistoryBeforeDeparture:history,crossReloadLiveHistoryClaim:false};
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
async function formatterInsertionBarrier(writer,readers,path,text,label,guard){
  // A02-04 only. Bind a real native insertion to its own receipt and model
  // installation; an arbitrary clean snapshot is not evidence for new input.
  const before=database(),file=before.manifest.find(item=>item.path===path);assert.ok(file);assert.equal(file.encoding,'utf8');assert.equal(file.eol,'lf');assert.equal(file.utf8Bom,false);
  const blob=await request(writer,`${base}/blobs/${file.blob}`);assert.equal(blob.status,200);assert.equal(sha(blob.bytes),file.blob);const beforeText=blob.bytes.toString('utf8'),nativeBefore={};
  for(const client of readers){nativeBefore[client.principal]=await poll(()=>inspect(client),s=>s.initialized&&s.online&&!s.pending.length&&!s.draft&&!s.fault&&s.revision.id===before.revision.id&&s.revision.sequence===before.head&&s.files.find(item=>item.id===file.id)?.version===file.version&&s.models.find(model=>model.fileId===file.id)?.text===beforeText,`${label}: ${client.principal} exact committed pre-insertion model`);}
  if(guard){assert.equal(file.version,guard.fileVersion);assert.equal(nativeBefore.alice.models.find(model=>model.fileId===file.id).version,guard.modelVersion);}
  await artifact(`${label}-before.json`,{authority:before,file,blobSha256:file.blob,expectedText:beforeText,native:nativeBefore,guard:guard??null});
  const networkStart=report.networkOperations.length;await insert(writer,path,text);
  const sent=await poll(()=>report.networkOperations.slice(networkStart).filter(item=>item.principal===writer.principal&&item.fileIds.includes(file.id)),rows=>rows.length>0,`${label}: new native append captured`);
  const ids=[...new Set(sent.map(item=>item.operationId))];assert.equal(ids.length,1);const operationId=ids[0],wire=JSON.parse(await readFile(join(out,sent[0].artifactPath)));
  assert.equal(wire.operationId,operationId);assert.equal(wire.operations.length,1);assert.equal(wire.operations[0].kind,'edit');assert.deepEqual(wire.operations[0].fileIds,[file.id]);
  const responses=await poll(()=>writer.appendResponses.filter(item=>item.operationId===operationId),rows=>rows.length>0,`${label}: exact native append response`),response=responses[0];await artifact(`${label}-response.json`,{operationId,request:sent[0],response});
  assert.equal(response.status,200);assert.equal(response.ok,true);assert.equal(response.receipt.operationId,operationId);assert.equal(response.receipt.durability,'committed');
  const receipt=response.receipt,after=database(),committedFile=after.manifest.find(item=>item.id===file.id),expectedText=beforeText+text;
  assert.equal(receipt.revision.sequence,before.head+1);assert.equal(after.head,receipt.revision.sequence);assert.equal(after.revision.id,receipt.revision.id);assert.equal(after.commits.filter(item=>item.operationId===operationId).length,1);assert.deepEqual(after.commits.find(item=>item.operationId===operationId).receipt,receipt);assert.equal(committedFile.version,file.version+1);
  const nativeAfter={};
  for(const client of readers){const beforeModel=nativeBefore[client.principal].models.find(model=>model.fileId===file.id);nativeAfter[client.principal]=await poll(()=>inspect(client),s=>{const model=s.models.find(item=>item.fileId===file.id);return s.initialized&&s.online&&!s.pending.length&&!s.draft&&!s.fault&&s.revision.id===receipt.revision.id&&s.revision.sequence===receipt.revision.sequence&&s.files.find(item=>item.id===file.id)?.version===committedFile.version&&model?.text===expectedText&&model.version===beforeModel.version+1&&s.publication.some(item=>item.id===receipt.revision.id)&&s.events.some(event=>event.kind==='commit'&&event.operationId===operationId&&event.sequence===receipt.revision.sequence);},`${label}: ${client.principal} exact receipt/text/version/publication installed`);}
  const actualBlob=await request(writer,`${base}/blobs/${committedFile.blob}`);assert.equal(actualBlob.status,200);assert.equal(sha(actualBlob.bytes),committedFile.blob);assert.equal(actualBlob.bytes.toString('utf8'),expectedText);
  assert.deepEqual(database(),after);assert.deepEqual([...new Set(report.networkOperations.slice(networkStart).filter(item=>item.principal===writer.principal).map(item=>item.operationId))],[operationId]);
  const result={operationId,receipt,request:sent[0],fileId:file.id,sourceBefore:before,sourceAfter:after,expectedText,nativeBefore,nativeAfter};await artifact(`${label}-installed.json`,result);return result;
}
async function eolPeerInsertionBarrier(writer,reader,path,text,heldRequest){
  // A02-07 only: Alice's actual EOL request stays held while Bob's distinct
  // native text operation commits and is installed in both actual models.
  const label='eol-peer-before-release',before=database(),file=before.manifest.find(item=>item.path===path);assert.ok(file);assert.equal(file.encoding,'utf8');assert.equal(file.eol,'lf');assert.equal(file.utf8Bom,false);
  assert.equal(heldRequest.operations.length,1);assert.deepEqual(heldRequest.operations[0],{kind:'set_eol',fileId:file.id,expectedVersion:file.version,expectedEolRevision:file.eolRevision,eol:'crlf'});assert.equal(before.commits.some(commit=>commit.operationId===heldRequest.operationId),false);
  const blob=await request(writer,`${base}/blobs/${file.blob}`);assert.equal(blob.status,200);assert.equal(sha(blob.bytes),file.blob);const beforeText=blob.bytes.toString('utf8'),nativeBefore={};
  const pendingMatches=(client,s)=>client===reader?s.pending.length===1&&s.pending[0].operationId===heldRequest.operationId&&s.pending[0].files.includes(file.id)&&s.models.find(model=>model.fileId===file.id)?.history.busy===true:s.pending.length===0;
  for(const client of[writer,reader])nativeBefore[client.principal]=await poll(()=>inspect(client),s=>s.initialized&&s.online&&!s.draft&&!s.fault&&pendingMatches(client,s)&&s.revision.id===before.revision.id&&s.revision.sequence===before.head&&s.files.find(item=>item.id===file.id)?.version===file.version&&s.models.find(model=>model.fileId===file.id)?.text===beforeText,`${label}: ${client.principal} exact source/model with original held EOL`);
  await artifact(`${label}-before.json`,{authority:before,file,heldRequest,expectedText:beforeText,native:nativeBefore});
  const networkStart=report.networkOperations.length;await insert(writer,path,text);
  const sent=await poll(()=>report.networkOperations.slice(networkStart).filter(item=>item.principal===writer.principal&&item.fileIds.includes(file.id)),rows=>rows.length>0,`${label}: exact new peer text append`);
  const ids=[...new Set(sent.map(item=>item.operationId))];assert.equal(ids.length,1);const operationId=ids[0],wire=JSON.parse(await readFile(join(out,sent[0].artifactPath)));assert.equal(wire.operationId,operationId);assert.equal(wire.operations.length,1);assert.equal(wire.operations[0].kind,'edit');assert.deepEqual(wire.operations[0].fileIds,[file.id]);
  const responses=await poll(()=>writer.appendResponses.filter(item=>item.operationId===operationId),rows=>rows.length>0,`${label}: exact peer durable response`),response=responses[0];await artifact(`${label}-response.json`,{operationId,request:sent[0],response});assert.equal(response.status,200);assert.equal(response.ok,true);assert.equal(response.receipt.operationId,operationId);assert.equal(response.receipt.durability,'committed');
  const receipt=response.receipt,after=database(),committedFile=after.manifest.find(item=>item.id===file.id),expectedText=beforeText+text;assert.equal(receipt.revision.sequence,before.head+1);assert.equal(after.head,receipt.revision.sequence);assert.equal(after.revision.id,receipt.revision.id);assert.equal(after.commits.filter(item=>item.operationId===operationId).length,1);assert.deepEqual(after.commits.find(item=>item.operationId===operationId).receipt,receipt);assert.equal(committedFile.version,file.version+1);assert.equal(committedFile.eol,file.eol);assert.equal(committedFile.eolRevision,file.eolRevision);
  const nativeAfter={};for(const client of[writer,reader]){const beforeModel=nativeBefore[client.principal].models.find(model=>model.fileId===file.id);nativeAfter[client.principal]=await poll(()=>inspect(client),s=>{const model=s.models.find(item=>item.fileId===file.id);return s.initialized&&s.online&&!s.draft&&!s.fault&&pendingMatches(client,s)&&s.revision.id===receipt.revision.id&&s.revision.sequence===receipt.revision.sequence&&s.files.find(item=>item.id===file.id)?.version===committedFile.version&&model?.text===expectedText&&model.version===beforeModel.version+1&&s.publication.some(item=>item.id===receipt.revision.id)&&s.events.some(event=>event.kind==='commit'&&event.operationId===operationId&&event.sequence===receipt.revision.sequence);},`${label}: ${client.principal} exact peer receipt/text/version/publication installed`);}
  const actualBlob=await request(writer,`${base}/blobs/${committedFile.blob}`);assert.equal(actualBlob.status,200);assert.equal(sha(actualBlob.bytes),committedFile.blob);assert.equal(actualBlob.bytes.toString('utf8'),expectedText);assert.deepEqual(database(),after);assert.equal(after.commits.some(commit=>commit.operationId===heldRequest.operationId),false);assert.equal(reader.appendResponses.some(row=>row.operationId===heldRequest.operationId),false);assert.deepEqual([...new Set(report.networkOperations.slice(networkStart).filter(item=>item.principal===writer.principal).map(item=>item.operationId))],[operationId]);
  const result={operationId,receipt,heldOperationId:heldRequest.operationId,request:sent[0],fileId:file.id,sourceBefore:before,sourceAfter:after,expectedText,nativeBefore,nativeAfter};await artifact(`${label}-installed.json`,result);return result;
}
async function receiptInsertionBarrier(writer,readers,path,text,label){
  // Only named A02-08/A02-15 sequential preconditions. Observe the same native
  // paste and its durable installation; do not mutate history or add Undo stops.
  const before=database(),file=before.manifest.find(item=>item.path===path);assert.ok(file);assert.equal(file.encoding,'utf8');assert.equal(file.utf8Bom,false);assert.ok(['lf','crlf'].includes(file.eol));assert.equal(text.includes('\r'),false);
  const blob=await request(writer,`${base}/blobs/${file.blob}`);assert.equal(blob.status,200);assert.equal(sha(blob.bytes),file.blob);const beforeText=blob.bytes.toString('utf8'),nativeBefore={};
  for(const client of readers){await open(client,path);nativeBefore[client.principal]=await poll(()=>inspect(client),s=>s.initialized&&s.online&&!s.pending.length&&!s.draft&&!s.fault&&s.revision.id===before.revision.id&&s.revision.sequence===before.head&&s.files.find(item=>item.id===file.id)?.version===file.version&&s.models.find(model=>model.fileId===file.id)?.text===beforeText,`${label}: ${client.principal} exact committed pre-insertion model`);}
  await artifact(`${label}-before.json`,{authority:before,file,blobSha256:file.blob,expectedText:beforeText,native:nativeBefore});
  const networkStart=report.networkOperations.length;await insert(writer,path,text);
  const sent=await poll(()=>report.networkOperations.slice(networkStart).filter(item=>item.principal===writer.principal&&item.fileIds.includes(file.id)),rows=>rows.length>0,`${label}: new native append captured`);
  const ids=[...new Set(sent.map(item=>item.operationId))];assert.equal(ids.length,1);const operationId=ids[0],wire=JSON.parse(await readFile(join(out,sent[0].artifactPath)));assert.equal(wire.operationId,operationId);assert.equal(wire.operations.length,1);assert.equal(wire.operations[0].kind,'edit');assert.deepEqual(wire.operations[0].fileIds,[file.id]);
  const responses=await poll(()=>writer.appendResponses.filter(item=>item.operationId===operationId),rows=>rows.length>0,`${label}: exact native append response`),response=responses[0];await artifact(`${label}-response.json`,{operationId,request:sent[0],response});assert.equal(response.status,200);assert.equal(response.ok,true);assert.equal(response.receipt.operationId,operationId);assert.equal(response.receipt.durability,'committed');
  const receipt=response.receipt,after=database(),committedFile=after.manifest.find(item=>item.id===file.id),expectedText=beforeText+(file.eol==='crlf'?text.replaceAll('\n','\r\n'):text);assert.equal(receipt.revision.sequence,before.head+1);assert.equal(after.head,receipt.revision.sequence);assert.equal(after.revision.id,receipt.revision.id);assert.equal(after.commits.filter(item=>item.operationId===operationId).length,1);assert.deepEqual(after.commits.find(item=>item.operationId===operationId).receipt,receipt);assert.equal(committedFile.version,file.version+1);assert.equal(committedFile.eol,file.eol);assert.equal(committedFile.eolRevision,file.eolRevision);
  const nativeAfter={};for(const client of readers){const beforeModel=nativeBefore[client.principal].models.find(model=>model.fileId===file.id);nativeAfter[client.principal]=await poll(()=>inspect(client),s=>{const model=s.models.find(item=>item.fileId===file.id);return s.initialized&&s.online&&!s.pending.length&&!s.draft&&!s.fault&&s.revision.id===receipt.revision.id&&s.revision.sequence===receipt.revision.sequence&&s.files.find(item=>item.id===file.id)?.version===committedFile.version&&model?.text===expectedText&&model.version===beforeModel.version+1&&s.publication.some(item=>item.id===receipt.revision.id)&&s.events.some(event=>event.kind==='commit'&&event.operationId===operationId&&event.sequence===receipt.revision.sequence);},`${label}: ${client.principal} exact receipt/text/version/publication installed`);}
  const actualBlob=await request(writer,`${base}/blobs/${committedFile.blob}`);assert.equal(actualBlob.status,200);assert.equal(sha(actualBlob.bytes),committedFile.blob);assert.equal(actualBlob.bytes.toString('utf8'),expectedText);assert.deepEqual(database(),after);assert.deepEqual([...new Set(report.networkOperations.slice(networkStart).filter(item=>item.principal===writer.principal).map(item=>item.operationId))],[operationId]);
  const result={operationId,receipt,request:sent[0],fileId:file.id,sourceBefore:before,sourceAfter:after,expectedText,nativeBefore,nativeAfter};await artifact(`${label}-installed.json`,result);return result;
}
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
  const pattern=/A peer EOL operation blocks this history action/,dismissed=[];
  const oldMessages=client.page.locator('.theia-notification-list-item-container').filter({hasText:pattern}).filter({visible:true});
  // Clear only an already-observed matching notification through its real UI,
  // so an earlier rejection cannot satisfy the next native Undo's visibility.
  while(await oldMessages.count()){
    assert.ok(dismissed.length<16,'Bounded prior history notifications');const old=oldMessages.first(),clear=old.locator('[title="Clear"][data-message-id]'),messageId=await clear.getAttribute('data-message-id');assert.equal(typeof messageId,'string');assert.ok(messageId);
    const escapedId=await client.page.evaluate(id=>CSS.escape(id),messageId),exactOld=client.page.locator('.theia-notification-list-item-container').filter({has:client.page.locator(`[data-message-id="${escapedId}"]`)});
    const observed={message:await old.innerText(),messageId};dismissed.push(observed);await clear.click();
    // The pinned native manager throttles DOM updates. Observe this exact ID
    // leaving every visible notification surface before inspecting the next one.
    await poll(()=>exactOld.filter({visible:true}).count(),count=>count===0,`prior history notification ${messageId} hidden or detached after native Clear`);observed.hiddenOrDetached=true;
  }
  assert.equal(await client.page.locator('.theia-notification-message').filter({hasText:pattern}).filter({visible:true}).count(),0);
  const before=database(),stateBefore=await inspect(client),modelBefore=stateBefore.models.find(m=>m.uri.endsWith('/'+path)),eventsBefore=stateBefore.events.filter(e=>e.kind==='writer-rejected').length;
  await historyKey(client,path,'undo');await poll(()=>inspect(client),s=>s.events.filter(e=>e.kind==='writer-rejected').length>eventsBefore,'guarded history rejection event');
  const visibleMessage=await visibleRejection(client,pattern),after=await inspect(client);assert.equal(after.events.filter(e=>e.kind==='writer-rejected').at(-1).code,'stale_source');assert.deepEqual(database(),before);
  assert.deepEqual(after.models.find(m=>m.fileId===modelBefore.fileId).history.undo,modelBefore.history.undo);await artifact(`history-rejection-${path.replaceAll('/','-')}.json`,{before:stateBefore,after,authority:before,dismissedPriorMessages:dismissed,visibleMessage});return{headUnchanged:before.head,historyPreserved:true,visibleMessage};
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
    await poll(()=>b.appendResponses,rows=>rows.some(row=>row.operationId===captured.operationId&&row.status===401&&row.error?.code==='forbidden'&&row.error?.message==='Authentication required'),'actual expiry rejected after admission lock wait');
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
async function observe(client, paths, suffix) { const name = `q_${nonce}_${client.principal}_${suffix}`; await native(client, 'canvasSourceProof.observe', { paths, nonce: name }); client.observerNames.push(name);return name; }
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

async function publicWorkspaceEditVersionRegression(){
  // BUG-060: use the real public API and both native conversion steps. The gate
  // observes their output; the verifier never supplies or repairs version DTOs.
  const a=clients.get('alice'),b=clients.get('bob'),path=`qa-workspace-version-${nonce}.txt`,uri=`file:///workspace/repo/${path}`;
  const initialToken=`ORIGINAL_${nonce}`,currentToken=`CURRENT_${nonce}`,staleToken=`STALE_${nonce}`,freshToken=`FRESH_${nonce}`,tail=`TAIL_${nonce}\n`;
  const file=await createFixture(path,initialToken+'\n'+tail);await open(a,path);await open(b,path);
  const observers={alice:await observe(a,[path],'workspace-version'),bob:await observe(b,[path],'workspace-version')};
  let stage='initial',gateId,publicOutcome={state:'not_started'};
  const model=s=>s.models.find(m=>m.fileId===file.id),document=s=>s.documents.find(d=>d.path===path);
  async function stateAt(authority,text,prior,delta,label){
    const states={};
    for(const client of[a,b]){
      states[client.principal]=await poll(async()=>({native:await inspect(client),plugin:await native(client,'canvasSourceProof.snapshot',[path])}),value=>{
        const m=model(value.native),d=document(value.plugin),expectedFile=authority.manifest.find(f=>f.id===file.id);
        return value.native.initialized&&value.native.online&&!value.native.pending.length&&!value.native.draft&&!value.native.fault&&value.native.revision.id===authority.revision.id&&value.native.revision.sequence===authority.head&&value.native.files.find(f=>f.id===file.id)?.version===expectedFile.version&&m?.uri===uri&&m.text===text&&!m.dirty&&d?.uri===uri&&d.text===text&&!d.isClosed&&!d.isDirty&&d.version===m.version&&(!prior||(m.modelId===model(prior[client.principal].native).modelId&&m.version===model(prior[client.principal].native).version+delta));
      },`${label}: ${client.principal} exact plugin/native source installation`);
    }
    const projection=await poll(()=>value(a,`${base}/projection`,source.decodeProjection),p=>p.state==='ready'&&p.acknowledgment.revision.id===authority.revision.id&&p.acknowledgment.manifestHash===authority.manifestHash,`${label}: exact committed projection ready`);
    const sourceBytes=projectedBytes('source',path),theiaBytes=projectedBytes('theia',path),expectedFile=authority.manifest.find(f=>f.id===file.id);
    assert.equal(sourceBytes.toString('utf8'),text);assert.deepEqual(theiaBytes,sourceBytes);assert.equal(sha(sourceBytes),expectedFile.blob);assert.equal(sourceBytes.length,expectedFile.bytes);assert.deepEqual(database(),authority);
    return{clients:states,mounted:{sourceSha256:sha(sourceBytes),theiaSha256:sha(theiaBytes),bytes:sourceBytes.length},projection,authority};
  }
  async function admitted(client,networkStart,before,label){
    const captured=await poll(()=>report.networkOperations.slice(networkStart).filter(entry=>entry.principal===client.principal),rows=>rows.length>0,`${label}: actual source append`);
    const ids=[...new Set(captured.map(entry=>entry.operationId))];assert.equal(ids.length,1);const operationId=ids[0],wire=JSON.parse(await readFile(join(out,captured[0].artifactPath)));
    assert.equal(wire.operationId,operationId);assert.equal(wire.operations.length,1);assert.equal(wire.operations[0].kind,'edit');assert.deepEqual(wire.operations[0].fileIds,[file.id]);
    const rows=await poll(()=>client.appendResponses.filter(row=>row.operationId===operationId),values=>values.length>0,`${label}: matching source receipt`),response=rows[0];assert.equal(response.status,200);assert.equal(response.ok,true);assert.equal(response.receipt.operationId,operationId);assert.equal(response.receipt.durability,'committed');
    const authority=database();assert.equal(authority.head,before.head+1);assert.equal(authority.revision.id,response.receipt.revision.id);assert.equal(response.receipt.revision.sequence,authority.head);assert.equal(authority.commits.filter(c=>c.operationId===operationId).length,1);assert.deepEqual(authority.commits.find(c=>c.operationId===operationId).receipt,response.receipt);assert.equal(authority.manifest.find(f=>f.id===file.id).version,before.manifest.find(f=>f.id===file.id).version+1);
    return{operationId,wire,request:captured[0],response,authority};
  }
  const replacement=(line,length,text)=>({kind:'text',path,startLine:line,startCharacter:0,endLine:line,endCharacter:length,text});
  try{
    const initialAuthority=database(),initial=await stateAt(initialAuthority,initialToken+'\n'+tail,null,0,'workspace-version initial');
    const identityBefore=await rememberTextIdentity(a,file.id);await artifact('workspace-version-before.json',{file,initial,identityBefore});
    stage='current-version-positive';const positiveStart=report.networkOperations.length,positive=await native(a,'canvasSourceProof.apply',{operations:[replacement(0,initialToken.length,currentToken)]});
    await artifact('workspace-version-current-result.json',{result:positive});assert.equal(positive.isApplied,true);
    const positiveCommit=await admitted(a,positiveStart,initialAuthority,'workspace-version current positive'),positiveState=await stateAt(positiveCommit.authority,currentToken+'\n'+tail,initial.clients,1,'workspace-version current positive');
    await artifact('workspace-version-current-success.json',{result:positive,commit:positiveCommit,state:positiveState,identity:await compareTextIdentity(a,file.id)});

    stage='captured-public-apply';gateId=await native(a,'canvas.source.proof.arm',{kind:'workspace-edit-admission',mode:'pause',fileId:file.id});
    const oldVersion=document(positiveState.clients.alice.plugin).version,staleArgs={operations:[replacement(0,currentToken.length,staleToken)]},staleNetworkStart=report.networkOperations.length;
    publicOutcome={state:'pending'};
    const pendingApply=native(a,'canvasSourceProof.apply',staleArgs).then(result=>(publicOutcome={state:'resolved',result,at:Date.now()}),error=>(publicOutcome={state:'rejected',error:{name:error.name,message:error.message,stack:error.stack},at:Date.now()}));
    const reachedState=await reached(a,gateId),capturedGate=reachedState.entries.find(entry=>entry.id===gateId);
    await artifact('workspace-version-held.json',{gate:capturedGate,args:staleArgs,publicOutcome,before:positiveState,oldPublicVersion:oldVersion});
    assert.equal(publicOutcome.state,'pending');assert.equal(capturedGate.state,'reached');assert.equal(capturedGate.payload.fileId,file.id);assert.equal(capturedGate.payload.stage,'SourceBulkEditService.before-source-admission');assert.deepEqual(capturedGate.payload.sourceRevision,positiveCommit.authority.revision);assert.equal(capturedGate.payload.modelId,model(positiveState.clients.alice.native).modelId);assert.equal(capturedGate.payload.modelVersion,oldVersion);
    assert.equal(capturedGate.payload.edits.length,1);assert.equal(capturedGate.payload.edits[0].uri,uri);assert.equal(capturedGate.payload.edits[0].versionId,oldVersion);assert.deepEqual(capturedGate.payload.edits[0].range,{startLineNumber:1,startColumn:1,endLineNumber:1,endColumn:currentToken.length+1});assert.equal(capturedGate.payload.edits[0].text,staleToken);
    assert.deepEqual(database(),positiveCommit.authority);assert.equal(report.networkOperations.slice(staleNetworkStart).filter(entry=>entry.principal==='alice').length,0);

    stage='peer-prefix-installed';const prefix=`PEER_PREFIX_${nonce}\n`,peerStart=report.networkOperations.length;await insert(b,path,prefix,'start');
    const peerCommit=await admitted(b,peerStart,positiveCommit.authority,'workspace-version peer prefix'),peerText=prefix+currentToken+'\n'+tail,peerState=await stateAt(peerCommit.authority,peerText,positiveState.clients,1,'workspace-version peer prefix');
    for(const client of[a,b]){const state=peerState.clients[client.principal].native;assert.ok(state.publication.some(item=>item.id===peerCommit.response.receipt.revision.id));assert.ok(state.events.some(event=>event.kind==='commit'&&event.operationId===peerCommit.operationId&&event.sequence===peerCommit.authority.head));}
    const heldAfterPeer=(await native(a,'canvas.source.proof.inspect')).entries.find(entry=>entry.id===gateId),callbacksBefore={alice:await observations(a,observers.alice),bob:await observations(b,observers.bob)},identityAfterPeer=await compareTextIdentity(a,file.id);
    await artifact('workspace-version-peer-installed.json',{commit:peerCommit,state:peerState,gate:heldAfterPeer,callbacks:callbacksBefore,identity:identityAfterPeer});
    assert.equal(publicOutcome.state,'pending');assert.equal(heldAfterPeer.state,'reached');assert.deepEqual(heldAfterPeer.payload,capturedGate.payload);assert.equal(model(peerState.clients.alice.native).version,oldVersion+1);assert.equal(document(peerState.clients.alice.plugin).version,oldVersion+1);assert.equal(report.networkOperations.slice(staleNetworkStart).filter(entry=>entry.principal==='alice').length,0);assert.equal(identityAfterPeer.sameYText,true);assert.equal(identityAfterPeer.sameDocument,true);assert.equal(identityAfterPeer.sameHistory,true);

    stage='released-stale-public-result';await artifact('workspace-version-before-release.json',{gate:heldAfterPeer,authority:database(),publicOutcome,aliceHistory:model(peerState.clients.alice.native).history});
    await native(a,'canvas.source.proof.release',gateId);await poll(()=>publicOutcome,value=>value.state!=='pending','actual captured public WorkspaceEdit result after release');const outcome=await pendingApply;
    const finalGate=(await native(a,'canvas.source.proof.inspect')).entries.find(entry=>entry.id===gateId);
    await artifact('workspace-version-public-rejection-result.json',{outcome,gate:finalGate});assert.equal(outcome.state,'resolved');assert.equal(outcome.result.isApplied,false,'A captured stale public WorkspaceEdit must return false');assert.equal(finalGate.outcome?.status,'rejected');assert.equal(finalGate.outcome.code,'stale_source');assert.equal(finalGate.outcome.message,'WorkspaceEdit model version is stale');assert.deepEqual(finalGate.outcome.sourceRevision,peerCommit.authority.revision);
    const rejectedState=await stateAt(peerCommit.authority,peerText,peerState.clients,0,'workspace-version rejected unchanged'),callbacksAfter={alice:await observations(a,observers.alice),bob:await observations(b,observers.bob)},identityAfterRejection=await compareTextIdentity(a,file.id);
    assert.equal(report.networkOperations.slice(staleNetworkStart).filter(entry=>entry.principal==='alice').length,0,'Rejected stale WorkspaceEdit must submit no Alice source append');
    for(const client of[a,b]){assert.deepEqual(model(rejectedState.clients[client.principal].native).history,model(peerState.clients[client.principal].native).history);assert.deepEqual(document(rejectedState.clients[client.principal].plugin),document(peerState.clients[client.principal].plugin));assert.deepEqual(callbacksAfter[client.principal].events,callbacksBefore[client.principal].events);}
    assert.equal(identityAfterRejection.sameYText,true);assert.equal(identityAfterRejection.sameDocument,true);assert.equal(identityAfterRejection.sameHistory,true);assert.equal(finalGate.state,'released');assert.deepEqual(finalGate.payload,capturedGate.payload);
    await artifact('workspace-version-rejection.json',{outcome,gate:finalGate,state:rejectedState,callbacks:callbacksAfter,identity:identityAfterRejection,noAliceAppend:true,historyUnchanged:true});

    stage='fresh-public-recovery';const recoveryStart=report.networkOperations.length,recovery=await native(a,'canvasSourceProof.apply',{operations:[replacement(1,currentToken.length,freshToken)]});await artifact('workspace-version-fresh-result.json',{result:recovery});assert.equal(recovery.isApplied,true);
    const recoveryCommit=await admitted(a,recoveryStart,peerCommit.authority,'workspace-version fresh recovery'),recovered=await stateAt(recoveryCommit.authority,prefix+freshToken+'\n'+tail,rejectedState.clients,1,'workspace-version fresh recovery');
    const identityFinal=await compareTextIdentity(a,file.id);assert.equal(identityFinal.sameYText,true);assert.equal(identityFinal.sameDocument,true);assert.equal(identityFinal.sameHistory,true);await artifact('workspace-version-recovery.json',{result:recovery,commit:recoveryCommit,state:recovered,identity:identityFinal});
    return{fileId:file.id,currentVersionPositive:positiveCommit.response.receipt,capturedPublicVersion:oldVersion,capturedGate,peerReceipt:peerCommit.response.receipt,publicStaleResult:false,noAliceAppendForStaleEdit:true,peerAuthorityProjectionAndHistoryPreserved:true,freshRecoveryReceipt:recoveryCommit.response.receipt,actualGateOutcome:finalGate.outcome??null};
  }catch(error){await artifact('workspace-version-failure.json',{stage,gateId,publicOutcome,error:{name:error.name,message:error.message,stack:error.stack}});throw error;}
}

try {
  await check('A02-00', 'Exact integrated artifacts and owned private topology', async () => {
    // BUG-041: working-tree presence is not committed evidence portability.
    const board=JSON.parse(await readFile(join(repo,'delivery/board.json'),'utf8'));let committedEvidence=0;
    for(const record of board.evidence)for(const item of record.artifacts??[]){
      assert.ok(!item.path.startsWith('/')&&!item.path.split('/').includes('..'));
      const bytes=execFileSync('git',['show',`${expectedCommit}:${item.path}`],{cwd:repo,maxBuffer:64*1024*1024});
      assert.equal(sha(bytes),item.sha256,`Committed evidence absent or corrupt: ${item.path}`);committedEvidence++;
    }
    for (const item of manifest.files) { assert.ok(!item.path.split('/').includes('..')); assert.equal(sha(await readFile(join(repo, item.path))), item.sha256, item.path); }
    const topology = {};
    for (const role of ['source','theia','gateway']) {
      assert.equal(state.images[role].commit, expectedCommit); assert.equal(state.images[role].contextSha256, manifest.contextSha256); assert.equal(state.images[role].id, build.images[role].id);
      const container = owned(role); assert.equal(container.Image, state.images[role].id);
      const image = JSON.parse(run('docker', ['image','inspect',container.Image]))[0];
      assert.equal(image.Config.Labels['org.canvas-ide.source-revision'], expectedCommit); assert.equal(image.Config.Labels['org.canvas-ide.source-context-sha256'], manifest.contextSha256);
      const ports = Object.values(container.NetworkSettings.Ports ?? {}).flatMap(value => value ?? []);
      if (role === 'gateway') assert.ok(ports.length && ports.every(port => port.HostIp === '127.0.0.1')); else assert.equal(ports.length, 0);
      topology[role] = { id: container.Id, image: container.Image, user: container.Config.User, mounts: container.Mounts.map(({ Type, Name, Destination, RW }) => ({ Type, Name, Destination, RW })), ports, networks: Object.keys(container.NetworkSettings.Networks) };
    }
    const theia = owned('theia'); assert.ok(theia.Mounts.some(m => m.Destination === '/workspace/repo' && m.Name === state.volumes.projection.name && m.RW === (variant === 'writable-mount')));
    assert.ok(!theia.Mounts.some(m => [state.volumes.cas.name, state.volumes.postgres.name].includes(m.Name) || /source\.json|postgres-password/.test(m.Destination)));
    assert.ok(theia.Config.Env.includes('CANVAS_SOURCE_PROOF_INSTRUMENTATION=1'));
    const actualVariant=theia.Config.Env.find(value=>value.startsWith('CANVAS_SOURCE_PROOF_VARIANT='))?.slice('CANVAS_SOURCE_PROOF_VARIANT='.length)??'none';
    assert.equal(actualVariant,variant==='writable-mount'?'none':variant,'Private runtime variant differs from explicitly handed-off test');
    const settings = JSON.parse(sql("SELECT json_build_object('fsync',current_setting('fsync'),'synchronous_commit',current_setting('synchronous_commit'),'full_page_writes',current_setting('full_page_writes'))"));
    assert.deepEqual(settings, { fsync:'on', synchronous_commit:'on', full_page_writes:'on' });
    const applicationRole=JSON.parse(containerNode('source',`import fs from 'node:fs';import{createRequire}from'node:module';const require=createRequire('/app/services/source/package.json');const{Pool}=require('pg');const config=JSON.parse(fs.readFileSync(process.env.SOURCE_CONFIG_FILE,'utf8'));const pool=new Pool({...config.database,max:1,connectionTimeoutMillis:5000,query_timeout:5000,application_name:'q-role-proof-'+config.runId});try{const role=(await pool.query('SELECT current_user AS "currentUser",session_user AS "sessionUser",rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user')).rows[0];const authority=(await pool.query('SELECT DISTINCT usename AS "user",application_name AS "applicationName" FROM pg_stat_activity WHERE application_name=$1',['canvas-source-'+config.runId])).rows;console.log(JSON.stringify({role,authority}));}finally{await pool.end();}`));
    assert.equal(applicationRole.role.currentUser,privateConfig.database.user);assert.equal(applicationRole.role.sessionUser,privateConfig.database.user);assert.equal(applicationRole.role.rolsuper,false,'BUG-037: actual application database role must not be superuser');assert.equal(applicationRole.role.rolcreatedb,false);assert.equal(applicationRole.role.rolcreaterole,false);assert.ok(applicationRole.authority.length>0);assert.ok(applicationRole.authority.every(entry=>entry.user===applicationRole.role.currentUser));
    await artifact('application-database-role.json',applicationRole);await artifact('topology.json', topology); return { topology, settings, applicationRole, committedEvidenceArtifacts:committedEvidence };
  });
  await check('A02-01', 'Two native browser identities and independent byte fixtures', async () => {
    const a = await launch('alice'), b = await launch('bob'); assert.notEqual(a.browserPid, b.browserPid);
    const aCookie = (await a.context.cookies()).find(c => c.name === 'canvas_source_proof'), bCookie = (await b.context.cookies()).find(c => c.name === 'canvas_source_proof');
    assert.ok(aCookie && bCookie && aCookie.value !== bCookie.value && aCookie.httpOnly && bCookie.httpOnly);
    for (const client of [a,b]) { await open(client, 'src/identity.ts'); const state = await inspect(client); for(const key of ['sharedDocConstructor','sharedTextConstructor','applicationReplicasUseSharedConstructor','replicasAreDistinct','sameMonacoRegistry','uniqueCanonicalUris','everyBoundModelInNativeRegistry'])assert.equal(state.runtimeIdentity[key],true,`Live runtime identity missing/false: ${key}`); }
    if(checkpoint){const current=await consistent('checkpoint-bootstrap');assert.deepEqual(current.db,checkpoint.expectedDatabase,'Owned fixture changed after retained failure/read-only diagnostics');await clean(a);await clean(b);return{browserPids:[a.browserPid,b.browserPid],roles:['owner','editor'],mode:'explicit-revision-checkpoint-rebootstrap',revision:current.snapshot.revision,manifestHash:current.snapshot.manifestHash,originalFixtureVerification:checkpoint.previousReport};}
    const expected = new Map([
      ['README.md',Buffer.from('# Collaborative source proof\n\nThis directory is the read-only projection of committed shared source.\n')],
      ['tsconfig.json',Buffer.from(JSON.stringify({ compilerOptions:{ target:'ES2022', module:'ESNext', moduleResolution:'node', strict:true }, include:['src/**/*.ts'] },null,2)+'\n')],
      ['src/identity.ts',Buffer.from('export const greeting = { text: "hello", onlyAlpha: true };\n')],
      ['src/consumer.ts',Buffer.from('import { greeting } from "./identity";\nexport const message = greeting.text;\n')],
      ['src/crlf.ts',Buffer.from('export const unicode = "👩🏽‍💻 café";\r\nexport const count = 1;\r\n')],
      ['empty-crlf.txt',Buffer.alloc(0)],['no-newline-crlf.txt',Buffer.from('first')],['bom-only.txt',Buffer.from([239,187,191])],
      ['src/bom.ts',Buffer.concat([Buffer.from([239,187,191]),Buffer.from('export const bom = "yes";\r\n')])],
      ['mixed.txt',Buffer.from('one\r\ntwo\n')],['lone-cr.txt',Buffer.from('one\rtwo')],['repeated-bom.txt',Buffer.concat([Buffer.from([239,187,191,239,187,191]),Buffer.from('kept')])],['sample.bin',Buffer.from([0,255,0,17])],
    ]);
    const { snapshot:snap } = await consistent('bootstrap'); assert.equal(snap.files.length, expected.size);
    for (const [path, bytes] of expected) { const file = snap.files.find(f => f.path === path); assert.ok(file); assert.equal(file.blob, sha(bytes)); assert.deepEqual(projectedBytes('theia',path),bytes); }
    for (const path of ['empty-crlf.txt','no-newline-crlf.txt','bom-only.txt','src/bom.ts']) assert.equal(snap.files.find(f=>f.path===path).eol,'crlf');
    for (const path of ['bom-only.txt','src/bom.ts']) assert.equal(snap.files.find(f=>f.path===path).utf8Bom,true);
    for (const path of ['mixed.txt','lone-cr.txt','repeated-bom.txt','sample.bin']) assert.equal(snap.files.find(f=>f.path===path).encoding,'binary');
    return { browserPids:[a.browserPid,b.browserPid], roles:['owner','editor'], fixtures:expected.size, revision:snap.revision };
  });
  await check('A02-02', 'Actual interleaved Unicode editor deltas preserve both people', async () => {
    const a=clients.get('alice'), b=clients.get('bob'), results=[];
    const typedPath='src/identity.ts',typedBefore=projectedBytes('theia',typedPath).toString();await open(a,typedPath);await a.page.keyboard.press('Control+End');await a.page.keyboard.press('x');await clean(a);await consistent('single-keystroke');assert.equal(projectedBytes('theia',typedPath).toString(),typedBefore+'x');await a.page.keyboard.press('Backspace');await clean(a);await consistent('single-keystroke-undo-input');assert.equal(projectedBytes('theia',typedPath).toString(),typedBefore);
    for (const path of ['src/identity.ts','src/crlf.ts']) {
      await open(a,path); await open(b,path);const original=logical(projectedBytes('theia',path).toString('utf8')); const held=await holdAppend(a);
      const aText=`// Q_A_${nonce} 👩🏽‍💻 café\n`, bText=`// Q_B_${nonce} 𝄞\n`;
      const offset=path.endsWith('crlf.ts')?original.indexOf('\n')+1:original.length;
      if(path.endsWith('crlf.ts'))await insertAt(a,path,2,1,aText);else await insert(a,path,aText);
      const captured=await held.ready; await insert(b,path,bText,'start'); await clean(b);
      held.release(); await held.dispose(); await clean(a); await clean(b);
      const snapshots=await Promise.all([a,b].map(c=>native(c,'canvasSourceProof.snapshot',[path])));
      assert.equal(logical(snapshots[0].documents[0].text),logical(snapshots[1].documents[0].text),'Q_ORACLE:concurrent-intent: clients diverged');
      assert.equal(logical(snapshots[0].documents[0].text),bText+original.slice(0,offset)+aText+original.slice(offset),'Q_ORACLE:concurrent-intent: actual UI text differs from independent UTF-16/LF position oracle');
      for(const text of [aText,bText])assert.equal(logical(snapshots[0].documents[0].text).split(text).length-1,1);
      const {snapshot:snap,db}=await consistent(`concurrent-${basename(path)}`); assert.equal(db.commits.filter(c=>c.operationId===captured.operationId).length,1);
      const bytes=projectedBytes('theia',path).toString('utf8'); if(path.endsWith('crlf.ts'))assert.equal(bytes.replaceAll('\r\n','').includes('\n'),false);
      results.push({path,heldOperationId:captured.operationId,revision:snap.revision,peerMarkersPreserved:true});
    }return results;
  });
  await check('A02-03','Real save barrier cannot clear a later unsaved edit',async()=>{
    const a=clients.get('alice'),path='src/identity.ts';await insert(a,path,`// before_save_${nonce}\n`);await clean(a);
    const before=await inspect(a),fileId=before.files.find(f=>f.path===path).id,name=await observe(a,[path],'save');
    const gate=await native(a,'canvas.source.proof.arm',{kind:'save-barrier',mode:'pause',fileId});await open(a,path);await a.page.keyboard.press('Control+s');
    const gateState=await reached(a,gate),entry=gateState.entries.find(e=>e.id===gate);assert.ok(Array.isArray(entry.payload.operationIds));
    const held=await holdAppend(a);await insert(a,path,`// after_barrier_${nonce}\n`);const later=await held.ready;
    assert.ok(!entry.payload.operationIds.includes(later.operationId));assert.equal(database().commits.some(c=>c.operationId===later.operationId),false);
    await native(a,'canvas.source.proof.release',gate);
    const observed=await poll(()=>observations(a,name),o=>o.events.some(e=>e.kind==='save'),'actual older plugin save callback');
    const saved=observed.events.filter(e=>e.kind==='save').at(-1);assert.equal(saved.isDirtyAtCallback,true,'Q_ORACLE:later-save-dirty: older save cleared a newer unsaved edit');
    assert.ok(saved.documents.find(d=>d.path===path).text.includes(`after_barrier_${nonce}`));
    assert.equal((await inspect(a)).models.find(m=>m.fileId===fileId).dirty,true);
    held.release();await held.dispose();await clean(a);await consistent('save-barrier');return{gate:entry.payload,laterOperationId:later.operationId,pluginDirtyAtOlderSave:true};
  });
  await check('A02-04','Actual curated formatter stale/failure boundaries',async()=>{
    const a=clients.get('alice'),b=clients.get('bob'),path='src/identity.ts';let entry,stableBefore;
    if(!checkpoint?.completedFormatterStale){await formatterInsertionBarrier(a,[a,b],path,`export const qFormat_${nonce}={one:1,two:2};\n`,'formatter-setup');}
    const fileId=(await inspect(a)).files.find(f=>f.path===path).id;
    if(checkpoint?.completedFormatterStale){entry=checkpoint.completedFormatterStale.gate;stableBefore=database();assert.deepEqual(stableBefore,checkpoint.expectedDatabase);}
    else{
    const gate=await native(a,'canvas.source.proof.arm',{kind:'formatter-response',mode:'pause',fileId});await open(a,path);await palette(a,'Format Document');
    const held=await reached(a,gate);entry=held.entries.find(e=>e.id===gate);assert.equal(entry.payload.provider,'vscode.typescript-language-features');
    const peer=await formatterInsertionBarrier(b,[a,b],path,`// formatter_peer_${nonce}\n`,'formatter-peer',entry.payload);
    const beforeRelease=await native(a,'canvas.source.proof.inspect');assert.equal(beforeRelease.entries.find(item=>item.id===gate)?.state,'reached');stableBefore=database();assert.deepEqual(stableBefore,peer.sourceAfter);
    await artifact('formatter-before-release.json',{gate:beforeRelease,peerOperationId:peer.operationId,peerReceipt:peer.receipt,authority:stableBefore,alice:peer.nativeAfter.alice,bob:peer.nativeAfter.bob});
    const networkBeforeRelease=report.networkOperations.length;await native(a,'canvas.source.proof.release',gate);
    await poll(()=>a.page.locator('body').innerText(),text=>/stale_source|formatter result was cancelled|Formatter result used a stale model/.test(text),'visible stale formatter rejection');
    assert.equal(database().head,stableBefore.head);assert.ok(projectedBytes('theia',path).toString().includes(`formatter_peer_${nonce}`));
    assert.equal(report.networkOperations.slice(networkBeforeRelease).filter(item=>item.principal==='alice').length,0,'Installed peer change must cancel the stale provider result before a formatter append');
    const afterRelease=await inspect(a),released=afterRelease.proofControls.trace.find(item=>item.id===gate&&item.event==='released'),installed=afterRelease.events.find(item=>item.kind==='commit'&&item.operationId===peer.operationId);assert.ok(installed&&released&&installed.at<=released.at,'Same-Alice-clock peer commit must precede formatter release');await artifact('formatter-after-release.json',{native:afterRelease,peerOperationId:peer.operationId,installed,released,authority:database()});
    }
    const failed=await native(a,'canvas.source.proof.arm',{kind:'formatter-response',mode:'fail',fileId});await open(a,path);await palette(a,'Format Document');await reached(a,failed);
    await poll(()=>a.page.locator('body').innerText(),text=>text.includes('Proof-injected formatter-response failure'),'visible actual formatter-result failure');assert.equal(database().head,stableBefore.head);
    await open(a,path);await palette(a,'Format Document');await poll(()=>inspect(a),s=>s.events.some(e=>e.kind==='formatter-committed'&&e.fileId===fileId),'genuine formatter commit');await clean(a);await consistent('formatter');
    return{provider:entry.payload.provider,staleResultProducedNoCommit:true,providerResultFailureProducedNoCommit:true,continuedPriorStaleSubcase:checkpoint?.completedFormatterStale??null};
  });
  await check('A02-05','Native and plugin callbacks see an entire two-file commit',async()=>{
    const a=clients.get('alice'),b=clients.get('bob'),paths=['src/identity.ts','src/consumer.ts'],names={},oldSnapshots={};
    for(const c of[a,b]){for(const path of paths)await open(c,path);await clean(c);oldSnapshots[c.principal]=await native(c,'canvasSourceProof.snapshot',paths);await native(c,'canvas.source.observeNative',paths);names[c.principal]=await observe(c,paths,'atomic');}
    const marker=`// atomic_${nonce}\n`,before=database();
    const result=await native(a,'canvasSourceProof.apply',{operations:paths.map(path=>({kind:'text',path,startLine:0,startCharacter:0,endLine:0,endCharacter:0,text:marker}))});assert.equal(result.isApplied,true);
    await clean(a);await clean(b);const db=database();assert.equal(db.head,before.head+1,'Q_ORACLE:single-transaction: semantic batch split into revisions');
    const counts={};for(const c of[a,b]){
      const final=await poll(()=>native(c,'canvasSourceProof.snapshot',paths),s=>paths.every(path=>s.documents.find(d=>d.path===path)?.text.startsWith(marker)),'actual final plugin mirrors');
      const old=oldSnapshots[c.principal];for(const path of paths){const prior=old.documents.find(d=>d.path===path),next=final.documents.find(d=>d.path===path);assert.equal(logical(next.text),marker+logical(prior.text));assert.equal(next.eol,prior.eol);assert.equal(next.version,prior.version+1);assert.equal(next.isDirty,false);}
      const nativeEvents=await native(c,'canvas.source.nativeObservations');assert.ok(nativeEvents.length);const ids=new Map((await snapshot()).files.map(f=>[f.id,f.path]));for(const event of nativeEvents){assert.equal(event.length,paths.length);for(const model of event){const path=ids.get(model.fileId),next=final.documents.find(d=>d.path===path);assert.ok(next);assert.equal(logical(model.text),logical(next.text),'Q_ORACLE:native-atomicity: native callback saw a partial commit');assert.equal(model.eol,next.eol===2?'\r\n':'\n');assert.equal(model.dirty,false);assert.equal(model.version,next.version);assert.equal(model.uri,next.uri);assert.equal(typeof model.modelId,'string');}}
      const obs=await observations(c,names[c.principal]),changes=obs.events.filter(e=>e.kind==='change'&&paths.some(path=>e.uri.endsWith('/'+path)));assert.ok(changes.length);
      const tuple=d=>[d.text,d.eol,d.version];let sawNew=false;const nonempty=new Set();
      for(const event of changes){const oldTuple=paths.every(path=>JSON.stringify(tuple(event.documents.find(d=>d.path===path)))===JSON.stringify(tuple(old.documents.find(d=>d.path===path)))),newTuple=paths.every(path=>JSON.stringify(tuple(event.documents.find(d=>d.path===path)))===JSON.stringify(tuple(final.documents.find(d=>d.path===path))));
        assert.ok(oldTuple||newTuple,'Q_ORACLE:plugin-atomicity: plugin callback saw mixed content/EOL/version tuples');assert.ok(!sawNew||newTuple,'Q_ORACLE:plugin-atomicity: plugin callback regressed after new state');
        if(event.changes?.length){assert.ok(newTuple,'Q_ORACLE:plugin-atomicity: nonempty content callback saw old/partial state');nonempty.add(paths.find(path=>event.uri.endsWith('/'+path)));}
        if(newTuple){sawNew=true;for(const path of paths)assert.equal(event.documents.find(d=>d.path===path).isDirty,false,'Q_ORACLE:plugin-atomicity: committed callback has incorrect dirty state');}
      }assert.deepEqual([...nonempty].sort(),[...paths].sort(),'Actual nonempty plugin callback required for every changed file');
      await artifact(`native-atomic-${c.principal}.json`,nativeEvents);counts[c.principal]={plugin:changes.length,nonemptyPerFile:[...nonempty],native:nativeEvents.length,nativeCallbackVersionsAvailable:nativeEvents.every(e=>e.every(m=>Number.isInteger(m.version)))};
    }await consistent('atomic');return{oneSourceRevision:true,callbackCounts:counts};
  });
  await check('A02-06','Real lifecycle batches and native widget construction remain atomic',async()=>{
    const lifecycleErrorStart=report.browserErrors.length;
    const a=clients.get('alice'),b=clients.get('bob'),oldPath=`qa-rename-${nonce}.txt`,newPath=`qa-renamed-${nonce}.txt`,deletePath=`qa-delete-${nonce}.txt`,createPath=`qa-created-${nonce}.txt`,editPath=`qa-lifecycle-edit-${nonce}.txt`;
    const singleOld=`qa-single-rename-${nonce}.txt`,singleNew=`qa-single-renamed-${nonce}.txt`,singleFile=await createFixture(singleOld,'single base\n'),localMarker=`local history ${nonce}\n`;await insert(a,singleOld,localMarker);await clean(a);await open(b,singleOld);await clean(b);
    const identityBefore={};for(const c of[a,b]){identityBefore[c.principal]=await rememberTextIdentity(c,singleFile.id);assert.equal(identityBefore[c.principal].integrated,true);assert.equal(identityBefore[c.principal].historyPresent,true);}
    const historyBefore=(await inspect(a)).models.find(m=>m.fileId===singleFile.id).history;
    await artifact('single-rename-identity-before.json',{identityBefore,historyBefore});
    const singleRename=await native(a,'canvasSourceProof.apply',{operations:[{kind:'rename',path:singleOld,newPath:singleNew}]});assert.equal(singleRename.isApplied,true);await clean(a);await clean(b);const identityAfter={};
    for(const c of[a,b]){await open(c,singleNew);identityAfter[c.principal]=await compareTextIdentity(c,singleFile.id);assert.equal(identityAfter[c.principal].sameYText,true,'Actual Y.Text object must survive rename');assert.equal(identityAfter[c.principal].sameDocument,true);assert.equal(identityAfter[c.principal].sameHistory,true);}
    const historyAfter=(await inspect(a)).models.find(m=>m.fileId===singleFile.id).history;await artifact('single-rename-identity-after.json',{identityAfter,historyAfter,browserErrors:report.browserErrors.slice(lifecycleErrorStart)});assert.deepEqual(historyAfter,historyBefore,'Single-file rename must preserve prior local history');assert.equal(report.browserErrors.slice(lifecycleErrorStart).length,0,'BUG-050: supported native rename produced an unhandled browser/plugin error');
    const undoErrorStart=report.browserErrors.length,undoBefore={authority:database(),clients:{}},undoObservers={};
    for(const c of[a,b]){undoBefore.clients[c.principal]={native:await inspect(c),plugin:await native(c,'canvasSourceProof.snapshot',[singleNew]),identity:await compareTextIdentity(c,singleFile.id)};undoObservers[c.principal]=await observe(c,[singleNew],'post-rename-undo');await native(c,'canvas.source.observeNative',[singleNew]);}
    await artifact('single-rename-undo-before.json',undoBefore);
    const renamedHead=undoBefore.authority.head;await historyKey(a,singleNew,'undo');await poll(()=>database(),d=>d.head>renamedHead,'native undo of pre-rename local intent');await clean(a);await clean(b);await consistent('single-rename-history');
    const undoAfter={authority:database(),clients:{},captureErrors:[],settling:'Actual SourcePublication completed/settled promises, then two real browser animation frames; no synthetic model mutation'};
    const captureUndo=async(principal,boundary,action)=>{try{return await action();}catch(error){undoAfter.captureErrors.push({principal,boundary,name:error.name,message:error.message,stack:error.stack});return null;}};
    for(const c of[a,b]){
      const capture=(boundary,action)=>captureUndo(c.principal,boundary,action);
      const publication=await capture('native publication settle',()=>c.page.evaluate(async()=>{const service=window.theia.container.get(Symbol.for('canvas.source.publication.v1'));let timer;try{await Promise.race([(async()=>{await service.completed();await service.settled();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));})(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Native publication settlement deadline')),15000);})]);return{depth:service.depth,lastPublication:service.trace.at(-1)??null,observedAt:Date.now()};}finally{clearTimeout(timer);}}));
      await capture('native history continuation',()=>poll(()=>inspect(c),s=>s.models.find(model=>model.fileId===singleFile.id)?.history.busy===false,'post-rename native Undo history continuation settled'));
      undoAfter.clients[c.principal]={publication,native:await capture('native state',()=>inspect(c)),plugin:await capture('plugin state',()=>native(c,'canvasSourceProof.snapshot',[singleNew])),identity:await capture('actual identity',()=>compareTextIdentity(c,singleFile.id)),nativeCallbacks:await capture('native callbacks',()=>native(c,'canvas.source.nativeObservations')),pluginCallbacks:await capture('plugin callbacks',()=>observations(c,undoObservers[c.principal])),draft:await capture('draft',()=>native(c,'canvas.source.exportDraft',false))};
    }
    undoAfter.browserErrors=report.browserErrors.slice(undoErrorStart);await artifact('single-rename-undo-after.json',undoAfter);
    // The original 658 failure was received during this Undo, but the old
    // accumulated-error assertion ran only after structural setup. Persist all
    // evidence first and stop here, before any later structural transaction.
    assert.equal(undoAfter.browserErrors.length,0,'BUG-052: native Undo after rename produced an unhandled browser/plugin error');
    assert.equal(undoAfter.captureErrors.length,0,'Native Undo checkpoint failed to settle or capture its actual state');
    assert.equal(undoAfter.authority.head,renamedHead+1);assert.equal(projectedBytes('theia',singleNew).toString(),'single base\n');
    for(const c of[a,b]){const state=undoAfter.clients[c.principal],model=state.native.models.find(value=>value.fileId===singleFile.id);assert.equal(state.publication.depth,0);assert.equal(state.identity.sameYText,true);assert.equal(state.identity.sameDocument,true);assert.equal(state.identity.sameHistory,true);assert.equal(model.text,'single base\n');assert.equal(model.history.busy,false);assert.equal(state.plugin.documents.find(value=>value.path===singleNew).text,'single base\n');}
    const undoHistory=undoAfter.clients.alice.native.models.find(model=>model.fileId===singleFile.id).history;assert.equal(undoHistory.undo.length,historyAfter.undo.length-1);assert.equal(undoHistory.redo.length,historyAfter.redo.length+1);
    const renameFile=await createFixture(oldPath,'rename base\n'),deleteFile=await createFixture(deletePath,'delete base\n');await createFixture(editPath,'edit base\n');
    const paths=[oldPath,newPath,deletePath,createPath,editPath],names={},beforeSnapshots={},beforeModels={};
    for(const c of[a,b]){for(const path of[oldPath,deletePath,editPath])await open(c,path);await clean(c);beforeSnapshots[c.principal]=await native(c,'canvasSourceProof.snapshot',paths);beforeModels[c.principal]=await inspect(c);names[c.principal]=await observe(c,paths,'lifecycle');await native(c,'canvas.source.observeNative',[oldPath,deletePath,editPath]);}
    const lifecycleBefore=database(),marker=`batch_${nonce}\n`;
    await artifact('lifecycle-before.json',{authority:lifecycleBefore,native:beforeModels,plugin:beforeSnapshots});
    const batch=await native(a,'canvasSourceProof.apply',{operations:[{kind:'text',path:editPath,startLine:0,startCharacter:0,endLine:0,endCharacter:0,text:marker},{kind:'rename',path:oldPath,newPath},{kind:'delete',path:deletePath},{kind:'create',path:createPath},{kind:'text',path:createPath,startLine:0,startCharacter:0,endLine:0,endCharacter:0,text:'created atomically\n'}]});await artifact('lifecycle-batch-result.json',{result:batch,authority:database(),alice:await inspect(a),bob:await inspect(b)});assert.equal(batch.isApplied,true);await clean(a);await clean(b);assert.equal(database().head,lifecycleBefore.head+1,'Q_ORACLE:single-transaction: lifecycle batch split into revisions');
    const afterFiles=(await snapshot()).files;assert.equal(afterFiles.find(f=>f.path===newPath).id,renameFile.id);assert.equal(afterFiles.some(f=>f.id===deleteFile.id),false);assert.equal(afterFiles.some(f=>f.path===oldPath),false);
    const callbacks={};
    for(const c of[a,b]){
      const final=await poll(()=>native(c,'canvasSourceProof.snapshot',paths),s=>s.documents.find(d=>d.path===oldPath)?.absent&&s.documents.find(d=>d.path===deletePath)?.absent&&s.documents.find(d=>d.path===newPath)?.text==='rename base\n'&&s.documents.find(d=>d.path===editPath)?.text===marker+'edit base\n','complete plugin lifecycle installation');
      const observation=await poll(()=>observations(c,names[c.principal]),s=>['rename-files','delete-files','create-files'].every(kind=>s.events.some(e=>e.kind===kind)),'real native file-operation after-events');
      const tuple=s=>s.documents.map(d=>d.absent?{path:d.path,absent:true}:{path:d.path,uri:d.uri,text:d.text,eol:d.eol,version:d.version});
      const beforeTuple=JSON.stringify(tuple(beforeSnapshots[c.principal])),finalTuple=JSON.stringify(tuple(final));let published=false;
      for(const event of observation.events){const value=JSON.stringify(tuple(event)),isOld=value===beforeTuple,isNew=value===finalTuple;assert.ok(isOld||isNew,'Q_ORACLE:plugin-atomicity: mixed lifecycle document set');assert.ok(!published||isNew,'Q_ORACLE:plugin-atomicity: lifecycle publication regressed');if(isNew){published=true;assert.ok(event.documents.every(d=>d.absent||d.isDirty===false));}if(['rename-files','delete-files','create-files'].includes(event.kind)||event.changes?.length)assert.ok(isNew,'Q_ORACLE:plugin-atomicity: committed lifecycle callback sees old/partial state');}
      assert.equal(published,true);const current=await inspect(c);assert.equal(current.runtimeIdentity.canonicalUris.includes(`file:///workspace/repo/${oldPath}`),false);assert.equal(current.runtimeIdentity.canonicalUris.includes(`file:///workspace/repo/${deletePath}`),false);assert.equal(current.models.find(m=>m.fileId===renameFile.id).uri,`file:///workspace/repo/${newPath}`);
      assert.notEqual(current.models.find(m=>m.fileId===renameFile.id).modelId,beforeModels[c.principal].models.find(m=>m.fileId===renameFile.id).modelId);
      const natives=await native(c,'canvas.source.nativeObservations');assert.ok(natives.length);for(const event of natives){assert.equal(event.find(m=>m.fileId===deleteFile.id)?.absent,true,'Q_ORACLE:native-atomicity: deleted model visible in committed callback');assert.equal(event.find(m=>m.fileId===renameFile.id)?.uri,`file:///workspace/repo/${newPath}`,'Q_ORACLE:native-atomicity: old rename URI visible in committed callback');assert.equal(event.find(m=>m.uri===`file:///workspace/repo/${editPath}`)?.text,marker+'edit base\n');}
      await artifact(`native-lifecycle-${c.principal}.json`,natives);callbacks[c.principal]={plugin:observation.events.length,native:natives.length};
    }
    await consistent('lifecycle-batch');
    assert.equal(report.browserErrors.slice(lifecycleErrorStart).length,0,'BUG-050: supported native lifecycle batch produced an unhandled browser/plugin error');
    // A multi-file semantic transaction must be a visible history barrier.
    const barrierBefore=database();await historyKey(a,editPath,'undo');const barrierMessage=await visibleRejection(a,/Multi-file semantic undo is unsupported/);assert.deepEqual(database(),barrierBefore);
    const widget=[];
    for(const action of['rename','delete']){
      const path=`qa-widget-${action}-${nonce}.txt`,target=`qa-widget-${action}-new-${nonce}.txt`,file=await createFixture(path,'widget fixture\n');
      const initial=await inspect(a),gate=await native(a,'canvas.source.proof.arm',{kind:'widget-before-init',mode:'pause',fileId:file.id});
      await artifact(`widget-${action}-before.json`,{file,gate,native:initial,authority:database()});
      assert.equal(initial.models.some(model=>model.fileId===file.id),false,'Widget fixture must have no pre-existing native binding');assert.equal(initial.runtimeIdentity.canonicalUris.includes(`file:///workspace/repo/${path}`),false);
      await beginNativeOpen(a,path);const gateState=await reached(a,gate),payload=gateState.entries.find(e=>e.id===gate).payload,during=await inspect(a);
      const initialIds=new Set(initial.runtimeIdentity.nativeEditors.map(editor=>editor.editorId)),constructed=during.runtimeIdentity.nativeEditors.filter(editor=>!initialIds.has(editor.editorId));
      await artifact(`widget-${action}-reached.json`,{gateState,payload,initial,during,constructed,authority:database()});
      assert.equal(payload.fileId,file.id);assert.equal(payload.requestedUri,`file:///workspace/repo/${path}`);assert.equal(payload.stage,'MonacoEditor.init-before-second-model-reference');assert.equal(typeof payload.modelId,'string');assert.ok(Number.isInteger(payload.modelVersion));
      // The pinned provider intentionally constructs with options.model=null;
      // visibility attaches the model only after this pre-registration seam.
      // Identify the exact real control created by this one native Quick Open,
      // independently from the already-acquired source binding/model identity.
      assert.equal(constructed.length,1,'One real native control must be constructed by the isolated Quick Open');const control=constructed[0];assert.equal(typeof control.editorId,'string');assert.equal(control.modelId,null);assert.equal(control.uri,null);
      const acquired=during.models.filter(model=>model.fileId===file.id);assert.equal(acquired.length,1);assert.equal(acquired[0].modelId,payload.modelId);assert.equal(acquired[0].uri,payload.requestedUri);assert.equal(acquired[0].version,payload.modelVersion);assert.equal(acquired[0].text,'widget fixture\n');assert.equal(during.runtimeIdentity.canonicalUris.filter(uri=>uri===payload.requestedUri).length,1);assert.equal(during.runtimeIdentity.everyBoundModelInNativeRegistry,true);assert.equal(during.runtimeIdentity.sameMonacoRegistry,true);assert.equal(during.revision.id,payload.sourceRevision.id);assert.equal(gateState.entries.find(entry=>entry.id===gate).state,'reached');
      const mutation=await native(b,'canvasSourceProof.apply',{operations:[action==='rename'?{kind:action,path,newPath:target}:{kind:action,path}]});assert.equal(mutation.isApplied,true);await clean(b);const peerAuthority=database(),peerCommit=peerAuthority.commits.at(-1);
      const peerInstalled=await poll(()=>inspect(a),s=>s.revision.id===peerAuthority.revision.id&&s.events.some(event=>event.kind==='commit'&&event.operationId===peerCommit.operationId)&&s.files.find(f=>f.id===file.id)?.path===(action==='rename'?target:undefined),'peer lifecycle committed and published during actual widget interval');
      await artifact(`widget-${action}-peer-installed.json`,{control,payload,mutation,authority:peerAuthority,native:peerInstalled});
      await native(a,'canvas.source.proof.release',gate);const rejection=await visibleRejection(a,/renamed, deleted or replaced while opening/);
      const settled=await poll(()=>inspect(a),s=>!s.runtimeIdentity.nativeEditors.some(e=>e.editorId===control.editorId)&&!s.runtimeIdentity.nativeEditors.some(e=>e.modelId===payload.modelId)&&!s.runtimeIdentity.canonicalUris.includes(`file:///workspace/repo/${path}`),'exact failed native control and acquired model disposed');
      await artifact(`widget-${action}-settled.json`,{control,payload,rejection,native:settled,authority:database()});
      assert.equal(settled.runtimeIdentity.nativeEditors.some(e=>e.editorId===control.editorId),false);assert.equal(settled.runtimeIdentity.nativeEditors.some(e=>e.uri===`file:///workspace/repo/${path}`),false);assert.equal(settled.models.some(m=>m.modelId===payload.modelId),false);
      if(action==='rename'){await open(a,target);assert.equal((await currentFile(target)).id,file.id);}else assert.equal((await snapshot()).files.some(f=>f.id===file.id),false);
      widget.push({action,payload,constructedControl:control,rejection,initialEditors:initial.runtimeIdentity.nativeEditors,duringEditors:during.runtimeIdentity.nativeEditors,finalEditors:settled.runtimeIdentity.nativeEditors});
    }
    const before=database(),beforeBytes=projectedBytes('theia','src/identity.ts');let result,error;
    try{result=await native(a,'canvasSourceProof.apply',{operations:[{kind:'text',path:'src/identity.ts',startLine:0,startCharacter:0,endLine:0,endCharacter:0,text:`// MUST_NOT_APPLY_${nonce}\n`},{kind:'rename',path:'src/consumer.ts',newPath:'src/identity.ts'}]});}catch(e){error=e.message;}
    assert.ok(error||result?.isApplied===false);assert.deepEqual(database(),before);assert.deepEqual(projectedBytes('theia','src/identity.ts'),beforeBytes);
    const compoundBefore=database();let compoundResult,compoundError;
    try{compoundResult=await native(a,'canvasSourceProof.apply',{operations:[{kind:'eol',path:'src/consumer.ts',eol:2},{kind:'text',path:'src/identity.ts',startLine:0,startCharacter:0,endLine:0,endCharacter:0,text:`// UNSUPPORTED_COMPOUND_${nonce}\n`}]});}catch(e){compoundError=e.message;}
    assert.ok(compoundError||compoundResult?.isApplied===false,'Compound text/structural plus EOL must be visibly unsupported');assert.deepEqual(database(),compoundBefore);assert.deepEqual(projectedBytes('theia','src/identity.ts'),beforeBytes);
    const publicWorkspaceEditVersion=await publicWorkspaceEditVersionRegression();
    await consistent('lifecycle-final');return{singleRename:{identityBefore,identityAfter,priorLocalHistorySurvived:true,nativeUndoAfterRename:true},successfulAtomicLifecycle:true,callbacks,barrierMessage,actualWidgetIntervals:widget,rejected:true,error,compoundEolRejected:true,compoundError,publicWorkspaceEditVersion};
  });
  await check('A02-07','Native EOL metadata and both peer-text race orders',async()=>{
    let a=clients.get('alice');const b=clients.get('bob'),path='no-newline-crlf.txt',before=await currentFile(path),bytes=projectedBytes('theia',path);
    const toLf=await eolCommitted(a,path,'lf');await clean(a);await clean(b);assert.equal(toLf.blob,before.blob);assert.equal(toLf.utf8Bom,before.utf8Bom);
    const metadataOperation=report.networkOperations.filter(op=>op.fileIds.includes(before.id)).at(-1);assert.deepEqual(metadataOperation.kinds,['set_eol']);
    await eolCommitted(a,path,'crlf');await consistent('eol-empty-policy');assert.deepEqual(projectedBytes('theia',path),bytes);
    const policyFixtures=[];for(const policyPath of['empty-crlf.txt','bom-only.txt','src/bom.ts']){const original=await currentFile(policyPath);assert.ok(original,policyPath);const originalBytes=projectedBytes('theia',policyPath);const opposite=original.eol==='lf'?'crlf':'lf';await eolCommitted(a,policyPath,opposite);await eolCommitted(a,policyPath,original.eol);await clean(a);await clean(b);await consistent(`policy-${policyPath.replaceAll('/','-')}`);const restored=await currentFile(policyPath);assert.equal(restored.utf8Bom,original.utf8Bom);assert.deepEqual(projectedBytes('theia',policyPath),originalBytes);policyFixtures.push({path:policyPath,eol:restored.eol,utf8Bom:restored.utf8Bom,sha256:sha(originalBytes)});}
    const racePath='src/crlf.ts';await open(a,racePath);await open(b,racePath);const heldText=await holdAppend(a),marker=`// eol_before_text_${nonce}\n`;
    await insert(a,racePath,marker);const textRequest=await heldText.ready;await eolCommitted(b,racePath,'lf');heldText.release();await heldText.dispose();await clean(a);await clean(b);
    await consistent('eol-first-race');assert.ok(projectedBytes('theia',racePath).toString().includes(marker));assert.equal((await currentFile(racePath)).eol,'lf');assert.equal(database().commits.filter(c=>c.operationId===textRequest.operationId).length,1);
    const heldEol=await holdAppend(a);await setEolUi(a,racePath,'crlf');const eolRequest=await heldEol.ready;assert.deepEqual(eolRequest.operations.map(op=>op.kind),['set_eol']);
    const peerInsertion=await eolPeerInsertionBarrier(b,a,racePath,`// text_before_eol_${nonce}\n`,eolRequest);const peerHead=peerInsertion.receipt.revision.sequence;heldEol.release();await heldEol.dispose();
    await poll(()=>a.appendResponses,responses=>responses.some(r=>r.operationId===eolRequest.operationId&&r.status===409&&r.error?.code==='stale_source'),'actual stale EOL response');
    await poll(()=>inspect(a),s=>s.draft?.reason==='stale_source','rejected metadata draft retained');assert.equal(database().head,peerHead);assert.equal((await currentFile(racePath)).eol,'lf');
    await artifact('eol-stale-draft.json',await native(a,'canvas.source.exportDraft',false));
    await a.browser.close();browsers.delete(a.browser);clients.delete('alice');a=await launch('alice');await consistent('eol-races-reconnected');
    return{metadataOnly:true,emptyAndBomPolicyFixtures:policyFixtures,eolFirstTextPreserved:true,textFirstEolRejected:true,peerInsertionReceipt:peerInsertion.receipt,rejectedOperationId:eolRequest.operationId,draftPreservedBeforeFreshContext:true};
  });
  await check('A02-08','Native focused text history and guarded EOL receipt lineage',async()=>{
    const a=clients.get('alice'),b=clients.get('bob'),textA=`qa-history-a-${nonce}.ts`,textB=`qa-history-b-${nonce}.ts`;
    await createFixture(textA);await createFixture(textB);await receiptInsertionBarrier(a,[a],textA,`// local_A_${nonce}\n`,'history-local-a');await receiptInsertionBarrier(a,[a],textB,`// local_B_${nonce}\n`,'history-local-b');await receiptInsertionBarrier(b,[b,a],textA,`// remote_${nonce}\n`,'history-peer-a');
    const before=database().head;await historyKey(a,textA,'undo');await poll(()=>database(),db=>db.head>before,'native focused-file text undo');await consistent('focused-undo');
    assert.equal(projectedBytes('theia',textA).toString().includes(`local_A_${nonce}`),false,'Q_ORACLE:focused-history: focused A local intent not undone');assert.ok(projectedBytes('theia',textA).toString().includes(`remote_${nonce}`),'Q_ORACLE:focused-history: peer intent removed');assert.ok(projectedBytes('theia',textB).toString().includes(`local_B_${nonce}`),'Q_ORACLE:focused-history: unrelated B changed');
    const historyPath=`qa-eol-history-${nonce}.txt`;await createFixture(historyPath);const sequence=[];
    sequence.push((await eolCommitted(a,historyPath,'crlf')).eolRevision);sequence.push((await eolCommitted(a,historyPath,'lf')).eolRevision);
    for(const [direction,eol]of[['undo','crlf'],['undo','lf'],['redo','crlf'],['redo','lf'],['undo','crlf'],['redo','lf'],['undo','crlf'],['redo','lf']])sequence.push((await historyEol(a,historyPath,direction,eol)).eolRevision);
    assert.equal(new Set(sequence).size,sequence.length);
    await eolCommitted(a,historyPath,'crlf');await receiptInsertionBarrier(b,[b,a],historyPath,`peer text ${nonce}\n`,'history-peer-text');await historyEol(a,historyPath,'undo','lf');await consistent('eol-history');assert.ok(projectedBytes('theia',historyPath).toString().includes(`peer text ${nonce}`));
    const barriers=[];
    for(const [suffix,foreignEols]of[['same',['crlf']],['aba',['lf','crlf']]]){
      const path=`qa-eol-${suffix}-${nonce}.txt`;await createFixture(path);await eolCommitted(a,path,'crlf');for(const eol of foreignEols)await eolCommitted(b,path,eol);
      await clean(a);await eolCommitted(a,path,'lf');await historyEol(a,path,'undo','crlf');barriers.push({suffix,...await rejectHistory(a,path)});
    }
    const latePath=`qa-eol-late-${nonce}.txt`;const lateFile=await createFixture(latePath);await open(a,latePath);
    const gate=await native(a,'canvas.source.proof.arm',{kind:'eol-receipt',mode:'pause',fileId:lateFile.id});await setEolUi(a,latePath,'crlf');const gateState=await reached(a,gate);
    const foreign=await eolCommitted(b,latePath,'crlf');await poll(()=>inspect(a),s=>s.models.find(m=>m.fileId===lateFile.id)?.history.lineage===foreign.eolRevision,'foreign EOL observed before local continuation');
    await native(a,'canvas.source.proof.release',gate);await poll(()=>inspect(a),s=>s.models.find(m=>m.fileId===lateFile.id)?.history.busy===false,'actual local EOL continuation completed');
    assert.equal((await inspect(a)).models.find(m=>m.fileId===lateFile.id).history.lineage,foreign.eolRevision,'BUG-038: late local continuation erased foreign lineage');
    await eolCommitted(a,latePath,'lf');await historyEol(a,latePath,'undo','crlf');const lateRejection=await rejectHistory(a,latePath);await consistent('history-final');
    const typingPath=`qa-history-pending-${nonce}.txt`,typingFile=await createFixture(typingPath),oldMarker=`old_${nonce}\n`,newMarker=`new_${nonce}\n`;await receiptInsertionBarrier(a,[a],typingPath,oldMarker,'history-before-held-undo');const heldUndo=await holdAppend(a);await historyKey(a,typingPath,'undo');const undoRequest=await heldUndo.ready;
    const typingBefore=await inspect(a),typingModelBefore=typingBefore.models.find(m=>m.fileId===typingFile.id),typingAuthority=database();assert.equal(typingModelBefore.history.busy,true);assert.deepEqual(typingBefore.pending.map(p=>p.operationId),[undoRequest.operationId]);
    await insert(a,typingPath,newMarker);
    const typedWhileHeld=await poll(()=>inspect(a),s=>{const model=s.models.find(m=>m.fileId===typingFile.id);return model?.text===typingModelBefore.text+newMarker&&model.version===typingModelBefore.version+1&&model.history.busy===true&&s.pending.length===2&&s.pending[0].operationId===undoRequest.operationId&&s.pending[1].operationId!==undoRequest.operationId&&s.pending[1].files.includes(typingFile.id);},'actual new typing/model and distinct pending operation while original Undo remains held');
    const laterOperationId=typedWhileHeld.pending[1].operationId,typedStore=await poll(()=>pendingStore(a),s=>s.records.some(record=>record.pending.some(op=>op.operationId===undoRequest.operationId)&&record.pending.some(op=>op.operationId===laterOperationId)),'exact two pending operation bodies persisted before releasing held Undo'),typedRecord=typedStore.records.find(record=>record.pending.some(op=>op.operationId===laterOperationId));
    assert.deepEqual(typedRecord.pending.map(op=>op.operationId),[undoRequest.operationId,laterOperationId]);assert.deepEqual(typedRecord.pending[0],undoRequest);assert.equal(typedRecord.pending[1].operations.length,1);assert.equal(typedRecord.pending[1].operations[0].kind,'edit');assert.deepEqual(typedRecord.pending[1].operations[0].fileIds,[typingFile.id]);assert.deepEqual(database(),typingAuthority);assert.equal(a.appendResponses.some(row=>row.operationId===undoRequest.operationId),false);
    await artifact('history-typing-before-undo-release.json',{originalHeldUndo:undoRequest,laterPendingOperationId:laterOperationId,before:typingBefore,after:typedWhileHeld,pendingStore:typedRecord,authority:typingAuthority});
    assert.ok((await inspect(a)).models.find(m=>m.fileId===typingFile.id).text.includes(newMarker));heldUndo.release();await heldUndo.dispose();await clean(a);await consistent('history-typed-during-undo');assert.equal(projectedBytes('theia',typingPath).toString(),'base\n'+newMarker);
    const historyHead=database().head;await historyKey(a,typingPath,'undo');await poll(()=>database(),db=>db.head>historyHead,'native undo of later typing after older receipt continuation');await clean(a);await consistent('history-typed-during-undo-final');assert.equal(projectedBytes('theia',typingPath).toString(),'base\n');
    return{focusedTextUndo:true,preservedPeerText:true,localEolRevisionSequence:sequence,foreignBarriers:barriers,concurrentTypingDuringPendingUndo:{operationId:undoRequest.operationId,newerHistoryEntryPreserved:true},BUG038:{actualReceiptGate:gateState.entries.find(e=>e.id===gate).payload,foreignRevision:foreign.eolRevision,...lateRejection}};
  });
  await check('A02-09','Same-user foreign EOL, leading BOM and opaque files retain boundaries',async()=>{
    let a=clients.get('alice');const path=`qa-same-user-eol-${nonce}.txt`;await createFixture(path);await eolCommitted(a,path,'crlf');
    const sameUser=await launch('alice',true,'alice-peer');assert.notEqual(sameUser.browserPid,a.browserPid);assert.notEqual(await a.page.evaluate(()=>sessionStorage.getItem('canvas-source-replica-v2')),await sameUser.page.evaluate(()=>sessionStorage.getItem('canvas-source-replica-v2')));
    await eolCommitted(sameUser,path,'crlf');await clean(a);const sameValue=await rejectHistory(a,path);
    await sameUser.browser.close();browsers.delete(sameUser.browser);clients.delete('alice-peer');
    const bomPath=`qa-leading-bom-${nonce}.txt`,file=await createFixture(bomPath,'retained base\n'),before=database(),saved=await observe(a,[bomPath],'invalid-bom');await insert(a,bomPath,`\ufeffQ_BOM_${nonce}`,'start');
    const retained=await poll(()=>inspect(a),s=>Boolean(s.draft),'leading FEFF draft retained');const message=await visibleRejection(a,/BOM|FEFF|U\+FEFF|leading/i);const draft=await native(a,'canvas.source.exportDraft',false);assert.ok(draft.rendered[file.id].startsWith(`\ufeffQ_BOM_${nonce}`));assert.deepEqual(database(),before);assert.equal((await observations(a,saved)).events.some(e=>e.kind==='save'),false);await artifact('leading-bom-draft.json',draft);
    a=await replaceClient('alice');const opaque=[];
    for(const opaquePath of['mixed.txt','lone-cr.txt','repeated-bom.txt','sample.bin']){
      const beforeDb=database(),bytes=projectedBytes('theia',opaquePath);await beginNativeOpen(a,opaquePath);const error=await visibleRejection(a,/Opaque source|read.only|unsupported_writer|binary/i);let apiRejection;try{await native(a,'canvasSourceProof.save',opaquePath);}catch(error){apiRejection=error.message;}assert.match(apiRejection??'',/Opaque source|unsupported_writer|read.only/i,'Actual opaque document API opening must reject');
      const s=await inspect(a),f=s.files.find(f=>f.path===opaquePath);assert.equal(f.encoding,'binary');assert.equal(s.models.some(m=>m.fileId===f.id),false,'Opaque bytes must not be installed in an editable source model');assert.deepEqual(database(),beforeDb);assert.deepEqual(projectedBytes('theia',opaquePath),bytes);opaque.push({path:opaquePath,sha256:sha(bytes),visibleMessage:error});
    }
    return{sameUserDistinctReplica:true,sameValueForeignBarrier:sameValue,leadingBom:{reason:retained.draft.reason,message,renderedDraftPreserved:true},opaque};
  });
  await check('A02-10','Real plugin writers and canonical multipart upload are denied',async()=>{
    const a=clients.get('alice'),before=database(),bytes=projectedBytes('theia','src/identity.ts'),results=[];
    for(const kind of['vscode-fs','node-fs']){const result=await native(a,'canvasSourceProof.writeProbe',{path:'src/identity.ts',kind,text:`FORBIDDEN_${nonce}`});assert.equal(result.succeeded,false,'Q_ORACLE:canonical-write: real canonical writer succeeded');assert.ok(result.code||/read.only|permission|unsupported/i.test(result.message));results.push(result);}
    const terminal=await terminalProbe(a),task=await taskProbe(a);
    const upload=await a.page.evaluate(async nonce=>{const form=new FormData();form.append('uri','file:///workspace/repo/src/identity.ts');form.append('file',new Blob([`FORBIDDEN_UPLOAD_${nonce}`]),'identity.ts');const response=await fetch('/file-upload',{method:'POST',body:form});return{status:response.status,body:await response.text()};},nonce);
    assert.equal(upload.status,422);assert.match(upload.body,/unsupported_writer/);assert.deepEqual(database(),before);assert.deepEqual(projectedBytes('theia','src/identity.ts'),bytes);
    return{writers:results,terminal,task,upload};
  });
  await check('A02-11','Actual read-only Hocus Update and SyncStep2 denial',async()=>{
    const a=clients.get('alice'),socket=await sourceSocket(a),before=database(),snap=await snapshot(),file=snap.files.find(f=>f.path==='src/identity.ts');
    try{
      const candidate=source.cloneSourceDoc(socket.doc),vector=source.Y.encodeStateVector(candidate);source.getFileText(candidate,file.id).insert(0,`HOCUS_FORBIDDEN_${nonce}`);const update=source.Y.encodeStateAsUpdate(candidate,vector);candidate.destroy();
      const rejections=[];for(const subtype of[2,1]){const start=socket.frames.length;await sendSourceSocket(socket,hocusFrame(0,subtype,update));await poll(()=>drainSourceSocket(socket),s=>s.frames.slice(start).some(frame=>frame.type===8&&frame.status===0),'actual Hocus mutation rejection');rejections.push({subtype,frames:socket.frames.slice(start)});assert.deepEqual(database(),before);}
      assert.equal(source.getFileText(socket.doc,file.id).toString().includes(`HOCUS_FORBIDDEN_${nonce}`),false);
      await consistent('hocus-denied');await artifact('hocus-readonly.json',{frames:socket.frames,rejections});return{actualCommittedBootstrap:true,actualMutationKinds:[2,1],authorityUnchanged:true};
    }finally{await closeSourceSocket(socket);}
  });
  await check('A02-12','Offline work and authentic delivery faults recover without duplicate source effects',async()=>{
    let a=clients.get('alice');const b=clients.get('bob'),path='src/identity.ts',file=await currentFile(path),before=database(),networkBefore=report.networkOperations.length;
    await open(a,path);await a.context.setOffline(true);await poll(()=>inspect(a),s=>!s.online,'actual offline state');await poll(()=>a.page.locator('#canvas-source-status').innerText(),text=>text.includes('Source offline'),'actual offline badge');
    const offlineMarker=`// offline_${nonce}\n`;await insert(a,path,offlineMarker);const pending=await poll(()=>inspect(a),s=>s.pending.length===1,'one original offline operation');assert.equal(pending.models.find(m=>m.fileId===file.id).dirty,true);assert.deepEqual(database(),before);
    const stored=await poll(()=>pendingStore(a),s=>s.records.some(r=>r.pending.some(p=>p.operationId===pending.pending[0].operationId)),'strict IndexedDB pending operation');const wire=stored.records.flatMap(r=>r.pending).find(p=>p.operationId===pending.pending[0].operationId);await artifact('offline-original-pending.json',{operation:wire,replicaId:stored.replicaId});
    const held=await holdAppend(a);await a.context.setOffline(false);const restoredRequest=await held.ready;assert.deepEqual(restoredRequest,wire,'Reconnect must retain the exact serialized pending operation');held.release();await held.dispose();await clean(a);await clean(b);assert.equal(database().commits.filter(c=>c.operationId===wire.operationId).length,1);assert.ok(projectedBytes('theia',path).toString().includes(offlineMarker));
    // BUG-047: observe actual recovery with no new source commit, retaining the
    // exact previous diagnostic's simultaneous model/badge sampling oracle.
    const badgeHead=database().head;await a.context.setOffline(true);await poll(()=>inspect(a),s=>!s.online,'second network disconnect');await poll(()=>a.page.locator('#canvas-source-status').innerText(),s=>s.includes('Source offline'),'second offline badge');await a.context.setOffline(false);
    await poll(()=>inspect(a),s=>s.online&&!s.pending.length&&!s.fault&&!s.draft,'actual no-new-commit replay recovery');const samples=[];for(let n=0;n<30;n++){const s=await inspect(a),badge=await a.page.locator('#canvas-source-status').innerText();samples.push({online:s.online,sequence:s.revision.sequence,badge,at:Date.now()});await pause(200);}await artifact('badge-recovery-samples.json',samples);assert.ok(samples.some(s=>s.online&&s.badge.includes('Source connected')),'BUG-047: actual source is online while the native badge remains offline');assert.equal(database().head,badgeHead);
    // Commit the actual browser request at the real server, then lose its real
    // HTTP response. Retain the original body and receipt before aborting delivery.
    const responseLoss={};let finished;const completed=new Promise(resolve=>{finished=resolve;});let handlerError;const pattern=`**${base}/append`;
    const handler=async route=>{if(responseLoss.request){await route.continue();return;}responseLoss.request=route.request().postDataJSON();try{const response=await route.fetch();const bytes=await response.body();responseLoss.status=response.status();responseLoss.sha256=sha(bytes);responseLoss.response=JSON.parse(bytes);assert.equal(responseLoss.status,200);assert.equal(responseLoss.response.ok,true);await route.abort('connectionreset');}catch(error){handlerError=error;}finally{finished();}};
    await a.context.route(pattern,handler);await insert(a,path,`// response_loss_${nonce}\n`);await completed;await a.context.unroute(pattern,handler);if(handlerError)throw handlerError;
    await clean(a);assert.equal(database().commits.filter(c=>c.operationId===responseLoss.request.operationId).length,1);const beforeReplay=database();const replayed=await request(a,`${base}/append`,{method:'POST',body:responseLoss.request});assert.equal(replayed.status,200);assert.deepEqual(replayed.json,responseLoss.response);assert.deepEqual(database(),beforeReplay);await artifact('actual-append-response-loss.json',responseLoss);
    // Isolate genuine SSE delivery faults from durable replay. Abort actual
    // replay requests briefly, reorder/duplicate original MessageEvents, then
    // permit the native 900ms reconciliation loop to recover its real gap.
    await a.page.evaluate(()=>{window.__qCommitDelivery.mode='hold';window.__qCommitDelivery.held=[];window.__qCommitDelivery.trace=[];});const replayPattern=`**${base}/commits?*`;const abortReplay=route=>route.abort('internetdisconnected');await a.context.route(replayPattern,abortReplay);
    const feedBefore=(await inspect(a)).revision.sequence,markers=[`// feed_1_${nonce}\n`,`// feed_2_${nonce}\n`,`// feed_3_${nonce}\n`];
    for(const marker of markers){await insert(b,path,marker);await clean(b);}
    const heldEvents=await poll(()=>a.page.evaluate(()=>window.__qCommitDelivery.held.map(({id,data})=>({id,data}))),events=>new Set(events.map(e=>JSON.parse(e.data).receipt.revision.sequence).filter(n=>n>feedBefore)).size>=3,'three authentic committed notifications');
    const ordered=heldEvents.filter(e=>JSON.parse(e.data).receipt.revision.sequence>feedBefore).sort((x,y)=>JSON.parse(x.data).receipt.revision.sequence-JSON.parse(y.data).receipt.revision.sequence);assert.equal((await inspect(a)).revision.sequence,feedBefore,'Raw notifications alone cannot install source without validated replay');
    await a.page.evaluate(ids=>window.__qCommitDelivery.release(ids),[ordered[2].id,ordered[0].id,ordered[2].id]);await a.page.evaluate(id=>window.__qCommitDelivery.drop([id]),ordered[1].id);
    await a.context.unroute(replayPattern,abortReplay);await clean(a);for(const marker of markers)assert.ok((await inspect(a)).models.find(m=>m.fileId===file.id).text.includes(marker));
    const droppedBefore=(await inspect(a)).revision.sequence,finalMarker=`// final_dropped_${nonce}\n`;await a.page.evaluate(()=>{window.__qCommitDelivery.held=[];});await insert(b,path,finalMarker);await clean(b);
    const finalEvent=await poll(()=>a.page.evaluate(()=>window.__qCommitDelivery.held.map(({id,data})=>({id,data}))),events=>events.some(e=>JSON.parse(e.data).receipt.revision.sequence>droppedBefore),'authentic last commit event retained');await a.page.evaluate(ids=>window.__qCommitDelivery.drop(ids),finalEvent.map(e=>e.id));await clean(a);assert.ok((await inspect(a)).models.find(m=>m.fileId===file.id).text.includes(finalMarker),'Periodic replay must recover final dropped notification without a later event');
    const trace=await a.page.evaluate(()=>window.__qCommitDelivery.trace);await artifact('authentic-feed-delivery-faults.json',{trace,heldEvents,finalEvent});await a.page.evaluate(()=>{window.__qCommitDelivery.mode='pass';window.__qCommitDelivery.held=[];});await consistent('delivery-recovered');
    return{offlineOriginalOperationId:wire.operationId,persistedOriginalRequest:true,oneCommittedEffect:true,networkOperations:report.networkOperations.slice(networkBefore),responseLostAfterRealCommit:{operationId:responseLoss.request.operationId,responseSha256:responseLoss.sha256},duplicateReorderedGappedAuthenticFeed:true,finalDroppedCommitRecovered:true,BUG047:{samples: samples.length,recoveredBadge:true,noNewCommit:badgeHead}};
  });
  await check('A02-13','Rejected optimistic descendants remain exportable without recreation',async()=>{
    let a=clients.get('alice');const b=clients.get('bob'),path=`qa-pending-delete-${nonce}.txt`,file=await createFixture(path,'retained\n');await open(a,path);const saved=await observe(a,[path],'rejected-descendants');
    const held=await holdAppend(a);await insert(a,path,`first_${nonce}\n`);const first=await held.ready;await insert(a,path,`second_${nonce}\n`);const pending=await poll(()=>inspect(a),s=>s.pending.length>=2,'dependent optimistic descendant');const priorDraft=await native(a,'canvas.source.exportDraft',false),ids=priorDraft.operations.map(op=>op.operationId);assert.ok(ids.includes(first.operationId));assert.ok(ids.length>=2);assert.ok(priorDraft.rendered[file.id].includes(`first_${nonce}`)&&priorDraft.rendered[file.id].includes(`second_${nonce}`));
    const deletion=await native(b,'canvasSourceProof.apply',{operations:[{kind:'delete',path}]});assert.equal(deletion.isApplied,true);await clean(b);const committed=database();await poll(()=>inspect(a),s=>Boolean(s.draft),'actual deleted identity quarantines local descendants');held.release();await held.dispose();
    const draft=await native(a,'canvas.source.exportDraft',false);assert.deepEqual(draft.operations,priorDraft.operations);assert.equal(draft.rendered[file.id],priorDraft.rendered[file.id]);assert.equal((await inspect(a)).pending.length,0);assert.deepEqual(database(),committed);assert.ok(ids.every(id=>!committed.commits.some(c=>c.operationId===id)));assert.equal((await snapshot()).files.some(f=>f.id===file.id||f.path===path),false);assert.equal((await observations(a,saved)).events.some(e=>e.kind==='save'),false);await artifact('rejected-descendant-draft.json',draft);
    // Repeated real membership failures must not replace the first recovery log.
    sql(`UPDATE source_memberships SET revoked=true,version=version+1 WHERE workspace_id=${sqlQuote(state.scope.workspaceId)} AND user_id='user_alice'`);
    try{for(let n=0;n<2;n++){try{await native(a,'canvas.source.reconcile');}catch{}}assert.deepEqual(await native(a,'canvas.source.exportDraft',false),draft,'BUG-043: repeated authorization failure replaced original draft');}
    finally{sql(`UPDATE source_memberships SET revoked=false,version=version+1 WHERE workspace_id=${sqlQuote(state.scope.workspaceId)} AND user_id='user_alice'`);}
    assert.equal((await request(a,`${base}/snapshot`)).status,403);await artifact('rejected-descendant-storage.json',await pendingStore(a));a=await replaceClient('alice');assert.equal((await snapshot()).files.some(f=>f.id===file.id||f.path===path),false);assert.deepEqual(database(),committed);await consistent('quarantine-reconnected');
    const closedViewRecovery=await pendingDraftAcrossViewDeparture();
    return{originalOperationIds:ids,firstOperationId:first.operationId,allDescendantsQuarantined:true,renderedDraftAndOriginalLogPreserved:true,repeatedRevocationPreservedFirstDraft:true,deletedIdentityNeverRecreated:true,closedViewRecovery};
  });
  await check('A02-14','Real PostgreSQL failure cannot produce a saved operation',async()=>{
    const revokedInsert=await revokedInsertFailure();
    const a=clients.get('alice'),savedObserver=await observe(a,['src/identity.ts'],'storage-save'),held=await holdAppend(a);await insert(a,'src/identity.ts',`// storage_failure_${nonce}\n`);const captured=await held.ready,before=database();
    const functionName=`q_reject_${nonce}`,triggerName=`q_reject_${nonce}`;
    const firedMarker=`Q_STORAGE_REJECTION_${nonce}`;
    sql(`CREATE FUNCTION ${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id=${sqlQuote(state.scope.workspaceId)} AND NEW.head_sequence>OLD.head_sequence AND EXISTS(SELECT 1 FROM source_commits WHERE workspace_id=NEW.workspace_id AND sequence=NEW.head_sequence AND operation_id=${sqlQuote(captured.operationId)}) THEN RAISE LOG '${firedMarker}:%',${sqlQuote(captured.operationId)}; RAISE EXCEPTION 'Q controlled source storage rejection'; END IF; RETURN NEW; END $$; CREATE TRIGGER ${triggerName} AFTER UPDATE ON source_workspaces FOR EACH ROW EXECUTE FUNCTION ${functionName}()`);
    try{held.release();await held.dispose();await poll(()=>a.appendResponses,rows=>rows.some(row=>row.operationId===captured.operationId&&!row.ok&&row.error?.code==='storage_unavailable'),'operation-specific actual source storage failure');
      const logs=spawnSync('docker',['logs',state.containers.postgres.id],{encoding:'utf8',maxBuffer:16*1024*1024});assert.equal(logs.status,0);assert.equal(logs.error,undefined);
      const fired=(logs.stdout+'\n'+logs.stderr).split('\n').filter(line=>line.includes(`${firedMarker}:${captured.operationId}`)&&line.includes('LOG:'));
      assert.ok(fired.length,'Independent PostgreSQL log must confirm the targeted trigger fired');await artifact('database-rejection-marker.json',{operationId:captured.operationId,marker:firedMarker,observed:fired});
      assert.deepEqual(database(),before);const model=(await inspect(a)).models.find(m=>m.uri.endsWith('/src/identity.ts'));assert.equal(model.dirty,true);
      await open(a,'src/identity.ts');await a.page.keyboard.press('Control+s');await pause(500);
      assert.equal((await observations(a,savedObserver)).events.some(event=>event.kind==='save'),false,'Q_ORACLE:durable-save: native/plugin Saved occurred without a durable receipt');
      assert.equal((await inspect(a)).models.find(m=>m.fileId===model.fileId).dirty,true,'Q_ORACLE:durable-save: model clean despite rejected source transaction');assert.deepEqual(database(),before);
    }finally{sql(`DROP TRIGGER IF EXISTS ${triggerName} ON source_workspaces; DROP FUNCTION IF EXISTS ${functionName}()`);}
    await native(a,'canvas.source.reconcile');await clean(a);assert.equal(database().commits.filter(c=>c.operationId===captured.operationId).length,1);await consistent('storage-recovered');return{revokedInsert,operationId:captured.operationId,injectedDatabaseRejection:true,notDiskFailureOrCommitUncertainty:true,oneRecoveredCommit:true};
  });
  await check('A02-15','Real viewer, downgrade and revocation authority boundaries',async()=>{
    const admissionExpiry=await admissionSessionExpiry();
    const a=clients.get('alice'),b=clients.get('bob'),viewer=await launch('vera',false),before=database();
    assert.equal((await request(viewer,'/')).status,403);assert.equal((await request(viewer,`${base}/snapshot`)).status,200);
    const denied=await request(viewer,`${base}/append`,{method:'POST',body:{schemaVersion:2,scope:state.scope,operationId:`q-viewer-${nonce}`,operations:[{kind:'delete',fileId:before.manifest[0].id,expectedVersion:before.manifest[0].version}]}});assert.equal(denied.status,403);
    const upload=await request(viewer,`${base}/blobs`,{method:'POST',bytes:Buffer.from('forbidden'),headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':sha('forbidden')}});assert.equal(upload.status,403);
    assert.equal((await request(a,`/api/v1/workspaces/${privateConfig.deniedScope.workspaceId}/source/snapshot`)).status,403);
    const hocus=await sourceSocket(b),sse=await sourceEvents(b),nativeWs=await nativeSocket(b),viewerHocus=await sourceSocket(viewer),viewerSse=await sourceEvents(viewer);
    sql(`UPDATE source_memberships SET role='viewer',version=version+1 WHERE workspace_id=${sqlQuote(state.scope.workspaceId)} AND user_id='user_bob'`);
    await poll(()=>request(b,'/'),r=>r.status===403,'native viewer downgrade denial',6000);const nativeClosed=await poll(nativeWs.status,s=>s.closed,'actual native Engine.IO close on viewer downgrade',6000);assert.equal((await request(b,`${base}/snapshot`)).status,200);
    const knownFile=(await snapshot()).files.find(f=>f.path==='src/identity.ts'),blob=await request(b,`${base}/blobs/${knownFile.blob}`);assert.equal(blob.status,200);assert.equal(sha(blob.bytes),knownFile.blob);
    const replay=await value(b,`${base}/commits?afterSequence=${before.head}`,source.decodeCommitPage);assert.equal(replay.afterSequence,before.head);
    const marker=`// downgraded_read_${nonce}\n`;const admitted=await receiptInsertionBarrier(a,[a],'src/identity.ts',marker,'downgraded-read-marker'),committed=database();assert.equal(committed.revision.id,admitted.receipt.revision.id);
    await poll(()=>drainSourceSocket(hocus),s=>source.getFileText(s.doc,knownFile.id).toString().includes(marker),'actual later Hocus payload to downgraded same cookie');assert.equal(hocus.closed,false);
    await poll(async()=>sse.events,events=>events.some(e=>e.event==='commit'&&e.data.receipt.revision.sequence===committed.head),'actual later SSE payload to downgraded reader');
    const downgradedWrite=await request(b,`${base}/append`,{method:'POST',body:{schemaVersion:2,scope:state.scope,operationId:`q-downgrade-${nonce}`,operations:[{kind:'delete',fileId:knownFile.id,expectedVersion:knownFile.version}]}});assert.equal(downgradedWrite.status,403);
    sql(`UPDATE source_memberships SET revoked=true,version=version+1 WHERE workspace_id=${sqlQuote(state.scope.workspaceId)} AND user_id='user_bob'`);
    await poll(()=>request(b,`${base}/snapshot`),r=>r.status===403,'revoked source read denial',6000);
    await poll(()=>drainSourceSocket(hocus),s=>s.closed,'actual revoked Hocus close',6000);await poll(async()=>sse.events,events=>events.some(e=>e.event==='source-error'),'actual revoked SSE error',6000);await poll(async()=>sse.closed,closed=>closed,'actual revoked SSE close',6000);
    sql(`UPDATE source_sessions SET expires_at=clock_timestamp()-interval '1 second' WHERE workspace_id=${sqlQuote(state.scope.workspaceId)} AND user_id='user_vera'`);
    await poll(()=>drainSourceSocket(viewerHocus),s=>s.closed,'actual expired Hocus close',6000);await poll(async()=>viewerSse.closed,closed=>closed,'actual expired SSE close',6000);assert.equal((await request(viewer,`${base}/snapshot`)).status,401);
    sql(`UPDATE source_memberships SET role='editor',revoked=false,version=version+1 WHERE workspace_id=${sqlQuote(state.scope.workspaceId)} AND user_id='user_bob'`);
    assert.equal((await request(b,`${base}/snapshot`)).status,403,'Revoked session must not revive after membership restore');assert.deepEqual(database(),committed);
    await artifact('auth-streams.json',{downgradedHocus:hocus.frames,revokedHocusClose:hocus.closeCode,revokedSse:sse.events,expiredHocusClose:viewerHocus.closeCode,expiredSse:viewerSse.events});
    sse.close();viewerSse.close();await nativeWs.close();await closeSourceSocket(hocus);await closeSourceSocket(viewerHocus);
    return{admissionExpiry,nativeClosed,viewerNativeDenied:true,viewerSourceReadsAllowed:true,viewerMutationsDenied:true,sameCookieBlobReplayAndLaterHocusPayload:true,downgradeReadPreserved:true,revokedSessionCannotRevive:true,actualSseHocusRevocationAndExpiry:true,remaining:'Existing native streaming HTTP transfer closure remains a separate component assertion; actual native WS is covered here.'};
  });
  await check('A02-16','Final fresh browser restores committed source without new operations',async()=>{
    const before=await consistent('before-final-reconnect'),operationCount=report.networkOperations.length,oldProcesses=[...clients.values()].map(c=>({principal:c.principal,pid:c.browserPid}));
    for(const browser of browsers)await browser.close();browsers.clear();clients.clear();await pause(3500);assert.deepEqual(database(),before.db);
    const a=await launch('alice'),b=await launch('bob');await open(a,'src/identity.ts');await open(b,'src/identity.ts');await clean(a);await clean(b);const result=await consistent('final');assert.deepEqual(result.db,before.db);assert.equal(report.networkOperations.length,operationCount);assert.ok(!oldProcesses.some(p=>p.pid===a.browserPid||p.pid===b.browserPid));
    for(const c of[a,b]){const s=await inspect(c),file=result.snapshot.files.find(f=>f.path==='src/identity.ts');assert.equal(s.pending.length,0);assert.equal(s.draft,null);assert.equal(s.fault,null);assert.equal(logical(s.models.find(m=>m.fileId===file.id).text),logical(projectedBytes('theia',file.path).toString()));}
    return{revision:result.snapshot.revision,manifestHash:result.snapshot.manifestHash,oldProcesses,newProcesses:[a.browserPid,b.browserPid],noUnsolicitedAppend:true,architectureQualificationRequiresSeparateMutants:true};
  });
  report.result=variant==='none'?'partial_pass':'mutant_not_detected';if(variant!=='none')process.exitCode=2;
}catch(error){report.result='failed';report.failure={name:error.name,message:error.message,stack:error.stack};process.exitCode=1;
  const expected=variantOracles[variant];if(expected)report.detectedDefect=Boolean(report.checks.at(-1)?.id===expected.group&&error.message.includes(`Q_ORACLE:${expected.oracle}:`));
  for(const [name,client]of clients){try{if(!(await client.page.locator('input[type=password]').isVisible()))await client.page.screenshot({path:join(out,`failure-${name}.png`)});}catch{}try{await artifact(`failure-${name}-native.json`,await inspect(client));}catch{}try{await artifact(`failure-${name}-draft.json`,await native(client,'canvas.source.exportDraft',false));}catch(error){report.captureErrors??=[];report.captureErrors.push({principal:name,boundary:'export-draft',message:error.message});}
    const capture=async(label,promise)=>{try{const value=await Promise.race([promise,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Failure capture timed out: '+label)),10000);timer.unref();})]);await artifact(`failure-${name}-${label}.json`,value);}catch(error){report.captureErrors??=[];report.captureErrors.push({principal:name,boundary:label,message:error.message,stack:error.stack});}};
    await Promise.allSettled([capture('native-callbacks',native(client,'canvas.source.nativeObservations')),...client.observerNames.map(observer=>capture(`plugin-${observer}`,native(client,'canvasSourceProof.observations',observer)))]);await Promise.allSettled(client.responseCaptureTasks);await artifact(`failure-${name}-responses.json`,client.appendResponses);}
  try{await artifact('failure-database.json',database());}catch{}
}finally{
  for(const close of closers)try{close();}catch{}
  for(const held of holds)try{await held.dispose();}catch(error){report.cleanupErrors??=[];report.cleanupErrors.push({kind:'route',message:error.message});}
  for(const browser of browsers)try{await browser.close();}catch{}
  report.finalCommit=git('rev-parse','HEAD');report.sourceDirtyAfter=git('status','--porcelain')!=='';
  if(report.finalCommit!==expectedCommit||report.sourceDirtyAfter){report.result='failed';report.stateFailure='Frozen source changed';process.exitCode=1;}
  report.finishedAt=new Date().toISOString();await artifact('report.json',report);
  console.log(JSON.stringify({result:report.result,report:join(out,'report.json'),architectureProofsVerified:[],remainingGroups:pending}));
}
