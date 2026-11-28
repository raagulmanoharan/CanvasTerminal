#!/usr/bin/env node
// Independent R-01 diagnostic preparation. No execution without --execute and
// an explicit exact-candidate exclusive root handoff. Does not qualify ARCH-02.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, appendFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve, join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import http from 'node:http';
import { isDeepStrictEqual } from 'node:util';


const flags = new Map();
for (let i=2;i<process.argv.length;i++) { const key=process.argv[i]; assert.ok(key.startsWith('--')); flags.set(key.slice(2),process.argv[i+1]?.startsWith('--')||i+1===process.argv.length?true:process.argv[++i]); }
const usage={scenario:'R-01',executionStatus:'not_run',ordering:'diagnostic-first; fresh none-variant fixture; subsequent full qualification starts fresh',
 invocation:'node /tmp/canvas-arch02-independent-R01-f9866e9.mjs --execute --stage risk --repo PATH --runtime EXACT_ARCHIVED_CODEC --commit FULL_SHA --state PRIVATE_STATE --run-id OWNED_ID --build-dir BUILD_EVIDENCE --out NEW_TMP_DIR',
 requires:'Root explicit diagnostic authorization plus clean frozen integrated source/images and ready exclusive handoff',
 boundary:'Real F2 TypeScript cross-file rename diagnostic only. No normal group, mutant, scratch, architecture or release gate is passed by this runner.',
 unchangedRequiredMatrix:{normal:17,actualMutants:9,externalScratch:2},frozenCoreSha256:'e0d87d4e1019f82df992cc56b29c789c349b579250957974f6200a1909ae389c'};
if(!flags.has('execute')){console.log(JSON.stringify(usage,null,2));process.exit(0);}
const allowed=new Set(['execute','stage','repo','runtime','commit','state','run-id','build-dir','out']);for(const key of flags.keys())assert.ok(allowed.has(key),'Unsupported R-01 option: '+key);
assert.equal(flags.get('stage'),'risk');for(const key of['repo','commit','state','run-id','build-dir','out'])assert.equal(typeof flags.get(key),'string','--'+key+' required');
const repo=resolve(flags.get('repo')),out=resolve(flags.get('out')),expectedCommit=flags.get('commit');
assert.match(expectedCommit,/^[a-f0-9]{40}$/);assert.ok(out.startsWith('/tmp/'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const run=(program,args,options={})=>execFileSync(program,args,{encoding:'utf8',timeout:30000,maxBuffer:64*1024*1024,...options});
const git=(...args)=>run('git',args,{cwd:repo}).trim();
assert.equal(git('rev-parse','HEAD'),expectedCommit);assert.equal(git('status','--porcelain'),'');
const state=JSON.parse(await readFile(resolve(flags.get('state')),'utf8'));
assert.equal(state.proof,'ARCH-02');assert.equal(state.runId,flags.get('run-id'));assert.equal(state.status,'ready');assert.match(state.runId,/^arch02-[a-f0-9]{10}$/);
const manifest=JSON.parse(await readFile(join(resolve(flags.get('build-dir')),'source-manifest.json'),'utf8'));
const build=JSON.parse(await readFile(join(resolve(flags.get('build-dir')),'result.json'),'utf8'));
assert.equal(manifest.commit,expectedCommit);assert.equal(manifest.sourceUncommitted,false);assert.equal(sha(JSON.stringify(manifest.files)),manifest.contextSha256);assert.equal(build.completed,true);
const privateConfig=JSON.parse(await readFile(state.private.sourceConfig,'utf8'));assert.equal(privateConfig.runId,state.runId);assert.deepEqual(privateConfig.sharedScope,state.scope);
const variant='none',checkpoint=null;
await mkdir(out,{recursive:false});
const report={schemaVersion:1,scenario:'R-01',verifier:'Q',stage:'risk',ordering:'diagnostic-first',testedCommit:expectedCommit,variant,startedAt:new Date().toISOString(),sourceDirty:false,result:'running',riskDisposition:'unproved',architectureProofsVerified:[],productReleaseGatesPassed:[],normalGroupsQualified:[],mutantsQualified:[],scratchQualified:[],
 runId:state.runId,origin:state.origin,images:state.images,sourceContextSha256:manifest.contextSha256,runnerSha256:sha(await readFile(new URL(import.meta.url))),checks:[],browserErrors:[],networkOperations:[],
 boundary:usage.boundary,unchangedRequiredMatrix:usage.unchangedRequiredMatrix};
await writeFile(join(out,'runner.mjs'),await readFile(new URL(import.meta.url)));
const clients=new Map(),browsers=new Set();let responseCaptureCounter=0;
const nonce=randomBytes(6).toString('hex');report.nonce=nonce;
const base=`/api/v1/workspaces/${state.scope.workspaceId}/source`;
const apiCookieNames = new Set(['canvas_source_proof','theia-connection-token']);
const runtimeDirectory=flags.has('runtime')?resolve(flags.get('runtime')):join(repo,'packages/source-runtime');
if(flags.has('runtime'))assert.ok(runtimeDirectory.startsWith('/tmp/'));
const runtimeFiles={};for(const file of['index.js','index.d.ts','package.json','package-lock.json']){const bytes=await readFile(join(runtimeDirectory,file));assert.deepEqual(bytes,execFileSync('git',['show',`${expectedCommit}:packages/source-runtime/${file}`],{cwd:repo,maxBuffer:16*1024*1024}));runtimeFiles[file]=sha(bytes);}
const source = await import(pathToFileURL(join(runtimeDirectory, 'index.js')));
const require = createRequire(join(repo, 'package.json'));
const sourceRequire=createRequire(join(runtimeDirectory,'package.json'));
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
async function rememberTextIdentity(client,fileId){
  return client.page.evaluate(fileId=>{const observer=window.theia.container.get(Symbol.for('canvas.source.session-observer.v1'));const text=observer.getText(fileId);window.__qSourceTextIdentities??=new Map();const history=observer.getHistory(fileId);window.__qSourceTextIdentities.set(fileId,{text,doc:text.doc,history});return{fileId,integrated:Boolean(text.doc),historyPresent:Boolean(history),constructorName:text.constructor.name,text:text.toString()};},fileId);
}
async function compareTextIdentity(client,fileId){
  return client.page.evaluate(fileId=>{const observer=window.theia.container.get(Symbol.for('canvas.source.session-observer.v1')),prior=window.__qSourceTextIdentities.get(fileId),current=observer.getText(fileId);if(!prior)throw Error('Missing independent before-rename identity');return{fileId,sameYText:Object.is(prior.text,current),sameDocument:Object.is(prior.doc,current.doc),sameHistory:Object.is(prior.history,observer.getHistory(fileId)),text:current.toString()};},fileId);
}
async function pasteText(client,text){await client.page.evaluate(text=>navigator.clipboard.writeText(text),text);await client.page.keyboard.press('Control+v');}
async function insert(client, path, text, position = 'end') { await open(client, path); await client.page.keyboard.press(position === 'start' ? 'Control+Home' : 'Control+End'); await pasteText(client,text); }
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
const diagnosticPaths=[`src/qa-r01-${nonce}-definition.ts`,`src/qa-r01-${nonce}-consumer.ts`];
const symbol=kind=>`qRename${kind}_${nonce}`;
const fixtureTexts=name=>({
  [diagnosticPaths[0]]:`export function ${name}(value: number): number {\n  return value + 1;\n}\n`,
  [diagnosticPaths[1]]:`import { ${name} } from "./qa-r01-${nonce}-definition";\nexport const qRenameUse_${nonce} = ${name}(41);\n`,
});
const uriFor=path=>`file:///workspace/repo/${path}`;
let diagnosticStage='not_started',activeGateId=null;
const diagnosticObservers={};
function unchangedFiles(before,after,affected){
  assert.equal(before.manifest.length,after.manifest.length);
  for(const file of before.manifest)if(!affected.includes(file.id))assert.deepEqual(after.manifest.find(item=>item.id===file.id),file,'Unrelated authoritative file changed');
}
function modelAt(state,path){return state.native.models.find(model=>model.uri===uriFor(path));}
function docAt(state,path){return state.plugin.documents.find(document=>document.path===path);}
async function providerIdentity(label){
  const identity=JSON.parse(containerNode('theia',String.raw`
    import fs from 'node:fs';import path from 'node:path';import{createHash}from'node:crypto';import{createRequire}from'node:module';
    const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),root='/opt/canvas/plugins';
    const installed=fs.readdirSync(root).filter(name=>fs.existsSync(path.join(root,name,'package.json'))).sort().map(directory=>{const file=path.join(root,directory,'package.json'),bytes=fs.readFileSync(file),pkg=JSON.parse(bytes);return{directory,id:pkg.publisher+'.'+pkg.name,version:pkg.version,packageSha256:hash(bytes)};});
    const extensionRoot=path.join(root,'vscode.typescript-language-features'),bytes=fs.readFileSync(path.join(extensionRoot,'package.json')),pkg=JSON.parse(bytes);
    const runtimeRoot=path.join(extensionRoot,'deps/typescript'),runtimeBytes=fs.readFileSync(path.join(runtimeRoot,'package.json')),runtime=JSON.parse(runtimeBytes),script=path.join(runtimeRoot,'lib/tsserver.js');
    const processes=[];for(const pid of fs.readdirSync('/proc').filter(name=>/^[0-9]+$/.test(name))){try{const argv=fs.readFileSync('/proc/'+pid+'/cmdline','utf8').split('\0');if(!argv.includes(script))continue;const stat=fs.readFileSync('/proc/'+pid+'/stat','utf8'),fields=stat.slice(stat.lastIndexOf(')')+2).trim().split(/\s+/);processes.push({pid:Number(pid),parentPid:Number(fields[1]),startTicks:fields[19],script});}catch{}}
    const main=pkg.main?createRequire(path.join(extensionRoot,'package.json')).resolve(path.resolve(extensionRoot,pkg.main)):null;
    console.log(JSON.stringify({installed,extension:{id:pkg.publisher+'.'+pkg.name,version:pkg.version,path:extensionRoot,packageSha256:hash(bytes),main,mainSha256:main&&fs.existsSync(main)?hash(fs.readFileSync(main)):null},runtime:{version:runtime.version,packageSha256:hash(runtimeBytes),script,scriptSha256:hash(fs.readFileSync(script))},processes,attributionLimit:'Actual installed curated extension/runtime and TS processes; native rename registration does not expose provider handle/ID in this gate.'}));
  `));
  assert.equal(identity.extension.id,'vscode.typescript-language-features');assert.equal(identity.extension.version,'1.108.2');assert.equal(identity.runtime.version,'5.9.3');
  assert.ok(identity.extension.mainSha256);assert.match(identity.runtime.scriptSha256,/^[a-f0-9]{64}$/);
  const inventory=JSON.parse(await readFile(join(repo,'proofs/workspace-routing/extension-inventory.json'))),selected=inventory.extensions.find(extension=>extension.id===identity.extension.id);
  assert.equal(selected.version,identity.extension.version);assert.equal(selected.runtime.version,identity.runtime.version);assert.equal(selected.sha256,'616bdc301fd96b060081f5d9c303b39ee032dbd00b89b55c212dffe3e68807a9');
  for(const pid of identity.processes){assert.ok(pid.pid>0&&pid.parentPid>0);assert.match(pid.startTicks,/^[0-9]+$/);}
  if(label)await artifact(`${label}-provider.json`,{...identity,inventory,buildContext:manifest.contextSha256,imageId:state.images.theia.id});
  return identity;
}
async function captureState(authority,expectedTexts,label,prior=null,changedPaths=[]){
  const states={};
  for(const client of[clients.get('alice'),clients.get('bob')]){
    states[client.principal]=await poll(async()=>({native:await inspect(client),plugin:await native(client,'canvasSourceProof.snapshot',diagnosticPaths)}),observed=>{
      if(!observed.native.initialized||!observed.native.online||observed.native.pending.length||observed.native.draft||observed.native.fault||observed.native.revision.id!==authority.revision.id||observed.native.revision.sequence!==authority.head)return false;
      return diagnosticPaths.every(path=>{const file=authority.manifest.find(file=>file.path===path),m=modelAt(observed,path),d=docAt(observed,path),old=prior&&modelAt(prior.clients[client.principal],path);
        return file&&observed.native.files.find(item=>item.id===file.id)?.version===file.version&&m?.fileId===file.id&&m.text===expectedTexts[path]&&m.eol==='\n'&&!m.dirty&&d?.text===expectedTexts[path]&&d.uri===uriFor(path)&&d.eol===1&&d.languageId==='typescript'&&!d.isDirty&&!d.isClosed&&m.version===d.version&&(!old||(m.modelId===old.modelId&&(changedPaths.includes(path)?m.version>old.version:m.version===old.version)));
      });
    },`${label}: exact native/plugin installation`,60000);
  }
  const checked=await consistent(label);assert.deepEqual(checked.db,authority);
  const mounted={};for(const path of diagnosticPaths){const a=projectedBytes('source',path),b=projectedBytes('theia',path),file=authority.manifest.find(file=>file.path===path);assert.equal(a.toString('utf8'),expectedTexts[path]);assert.deepEqual(a,b);assert.equal(sha(a),file.blob);assert.equal(a.length,file.bytes);assert.equal(file.encoding,'utf8');assert.equal(file.eol,'lf');assert.equal(file.utf8Bom,false);mounted[path]={sourceSha256:sha(a),theiaSha256:sha(b),bytes:a.length,text:a.toString('utf8')};}
  const callbacks={},identities={};for(const client of[clients.get('alice'),clients.get('bob')]){
    callbacks[client.principal]={native:await native(client,'canvas.source.nativeObservations'),plugin:diagnosticObservers[client.principal]?await native(client,'canvasSourceProof.observations',diagnosticObservers[client.principal]):null};
    identities[client.principal]=[];for(const path of diagnosticPaths){const file=authority.manifest.find(file=>file.path===path);if(diagnosticObservers[client.principal])identities[client.principal].push(await compareTextIdentity(client,file.id));}
  }
  const result={authority,clients:states,mounted,callbacks,identities,consistency:checked};await artifact(`${label}-state.json`,result);return result;
}
async function admitted(client,networkStart,before,expectedIds,label){
  const captured=await poll(()=>report.networkOperations.slice(networkStart).filter(item=>item.principal===client.principal),items=>items.length>0,`${label}: actual source append`);
  const ids=[...new Set(captured.map(item=>item.operationId))];const operationId=ids[0],wire=JSON.parse(await readFile(join(out,captured[0].artifactPath)));
  const response=await poll(()=>client.appendResponses.find(item=>item.operationId===operationId),Boolean,`${label}: exact durable source response`);
  await artifact(`${label}-response.json`,{operationId,request:captured[0],wire,response});assert.equal(response.status,200);assert.equal(response.ok,true);assert.equal(response.receipt.operationId,operationId);assert.equal(response.receipt.durability,'committed');
  const authority=database(),result={operationId,capturedOperationIds:ids,wire,request:captured[0],response,authority};await artifact(`${label}-raw-commit.json`,result);
  try{
    assert.equal(ids.length,1);assert.equal(authority.head,before.head+1);assert.equal(authority.revision.id,response.receipt.revision.id);assert.equal(response.receipt.revision.sequence,authority.head);assert.equal(authority.commits.length,before.commits.length+1);assert.deepEqual(authority.commits.slice(0,-1),before.commits);assert.equal(authority.commits.filter(commit=>commit.operationId===operationId).length,1);assert.deepEqual(authority.commits.at(-1).receipt,response.receipt);
    if(expectedIds){assert.equal(wire.operations.length,1);assert.equal(wire.operations[0].kind,'edit');assert.deepEqual([...wire.operations[0].fileIds].sort(),[...expectedIds].sort());unchangedFiles(before,authority,expectedIds);for(const id of expectedIds){const old=before.manifest.find(file=>file.id===id),after=authority.manifest.find(file=>file.id===id);assert.ok(after,'An intended file disappeared from accepted authority');assert.equal(after.version,old.version+1);for(const key of['path','encoding','eol','eolRevision','utf8Bom','executable'])assert.deepEqual(after[key],old[key]);}}
  }catch(error){
    // A matching durable receipt in authority distinguishes a real accepted
    // invariant violation from missing/uncertain transport evidence.
    if(authority.commits.some(commit=>commit.operationId===operationId&&isDeepStrictEqual(commit.receipt,response.receipt)))error.acceptedAuthorityViolation={result,expectedIds,message:error.message};
    throw error;
  }
  await artifact(`${label}-commit.json`,result);return result;
}
function rangeOffsets(text,range){
  assert.ok(range&&Number.isInteger(range.startLineNumber)&&Number.isInteger(range.startColumn)&&Number.isInteger(range.endLineNumber)&&Number.isInteger(range.endColumn));
  const lines=text.split('\n');const offset=(line,column)=>{assert.ok(line>=1&&line<=lines.length);assert.ok(column>=1&&column<=lines[line-1].length+1);return lines.slice(0,line-1).reduce((sum,item)=>sum+item.length+1,0)+column-1;};
  const start=offset(range.startLineNumber,range.startColumn),end=offset(range.endLineNumber,range.endColumn);assert.ok(end>=start);return{start,end};
}
function applyObservedRanges(text,edits){
  const spans=edits.map(edit=>({...rangeOffsets(text,edit.range),text:edit.text})).sort((a,b)=>a.start-b.start);for(let i=1;i<spans.length;i++)assert.ok(spans[i-1].end<=spans[i].start,'Provider ranges overlap');
  let result=text;for(const span of spans.toReversed())result=result.slice(0,span.start)+span.text+result.slice(span.end);return result;
}
function validateCapturedRename(gate,before,oldName,newName){
  assert.equal(gate.state,'reached');assert.equal(gate.kind,'workspace-edit-admission');assert.equal(gate.mode,'pause');assert.equal(gate.fileId,undefined);
  const payload=gate.payload,expectedIds=diagnosticPaths.map(path=>before.authority.manifest.find(file=>file.path===path).id);
  assert.equal(payload.stage,'SourceBulkEditService.before-source-admission');assert.deepEqual(payload.sourceRevision,before.authority.revision);assert.deepEqual([...payload.fileIds].sort(),expectedIds.toSorted());assert.equal(payload.fileId,undefined);assert.equal(payload.modelId,undefined);assert.equal(payload.modelVersion,undefined);assert.deepEqual(payload.fileIds,[...new Set(payload.edits.map(edit=>edit.fileId))]);
  const counts={};for(const path of diagnosticPaths){const file=before.authority.manifest.find(file=>file.path===path),m=modelAt(before.clients.alice,path),entries=payload.edits.filter(edit=>edit.fileId===file.id),text=before.mounted[path].text;assert.ok(entries.length>0);counts[path]=entries.length;
    for(const edit of entries){assert.equal(edit.uri,uriFor(path));assert.equal(edit.modelId,m.modelId);assert.equal(edit.modelVersion,m.version);assert.ok(edit.versionId===null||Number.isInteger(edit.versionId));if(edit.versionId!==null)assert.equal(edit.versionId,m.version);assert.equal(edit.eol,undefined);assert.equal(edit.text,newName);const offsets=rangeOffsets(text,edit.range);assert.equal(text.slice(offsets.start,offsets.end),oldName);}
    assert.equal(applyObservedRanges(text,entries),text.replaceAll(oldName,newName),'Actual provider result differs from independent symbol-only intent');
  }
  assert.equal(counts[diagnosticPaths[0]],1);assert.equal(counts[diagnosticPaths[1]],2);assert.equal(payload.edits.length,3);return{counts,expectedIds,actualVersionIds:payload.edits.map(edit=>({fileId:edit.fileId,versionId:edit.versionId,modelVersion:edit.modelVersion}))};
}
async function interactiveRename(oldName,newName,before,label){
  const a=clients.get('alice');await open(a,diagnosticPaths[0]);await a.page.keyboard.press('Control+Home');for(let i=0;i<17;i++)await a.page.keyboard.press('ArrowRight');
  const positionUI={activeUri:await a.page.evaluate(()=>document.activeElement?.closest('.monaco-editor')?.getAttribute('data-uri')),requestedLine:1,requestedColumn:18};assert.equal(positionUI.activeUri,uriFor(diagnosticPaths[0]));
  const gateId=await native(a,'canvas.source.proof.arm',{kind:'workspace-edit-admission',mode:'pause'});activeGateId=gateId;
  const networkStart=report.networkOperations.length;await a.page.keyboard.press('F2');
  const input=a.page.getByRole('textbox',{name:'Rename input. Type new name and press Enter to commit.',exact:true});await input.waitFor({state:'visible',timeout:60000});const actualOldName=await input.inputValue();assert.equal(actualOldName,oldName);await input.fill(newName);await a.page.screenshot({path:join(out,`${label}-rename-input.png`)});await input.press('Enter');
  const data=await reached(a,gateId),gate=data.entries.find(entry=>entry.id===gateId);await artifact(`${label}-raw-held.json`,{gate,positionUI,oldName,newName,actualOldName,before});
  const validation=validateCapturedRename(gate,before,oldName,newName);assert.equal(report.networkOperations.slice(networkStart).filter(item=>item.principal==='alice').length,0);assert.deepEqual(database(),before.authority);
  await artifact(`${label}-held.json`,{gate,validation,positionUI,oldName,newName,networkStart});return{gateId,gate,validation,networkStart};
}
async function releaseGate(held,label){
  const a=clients.get('alice');await native(a,'canvas.source.proof.release',held.gateId);
  const data=await poll(()=>native(a,'canvas.source.proof.inspect'),data=>data.entries.some(entry=>entry.id===held.gateId&&entry.state==='released'&&entry.outcome),`${label}: actual released adapter outcome`,60000);
  const gate=data.entries.find(entry=>entry.id===held.gateId);assert.deepEqual(gate.payload,held.gate.payload);activeGateId=null;await artifact(`${label}-outcome.json`,{gate});return gate;
}
async function visibleUI(client){return{visibleNotifications:await client.page.locator('.theia-notification-message,.theia-message-container,.theia-notification-content,.dialogBlock').filter({visible:true}).allTextContents(),activeUri:await client.page.evaluate(()=>document.activeElement?.closest('.monaco-editor')?.getAttribute('data-uri')??null)};}
async function assertInstalledCommit(commit,states){for(const principal of['alice','bob']){const nativeState=states.clients[principal].native;assert.ok(nativeState.publication.some(item=>item.id===commit.response.receipt.revision.id));assert.ok(nativeState.events.some(event=>event.kind==='commit'&&event.operationId===commit.operationId&&event.sequence===commit.authority.head));}}
async function diagnostic(){
  const a=clients.get('alice'),b=clients.get('bob'),original=symbol('Original'),current=symbol('Current'),raced=symbol('Raced'),recovered=symbol('Recovered');
  diagnosticStage='create-dedicated-fixtures';const beforeCreation=database(),creationStart=report.networkOperations.length;
  assert.equal(beforeCreation.head,1,'Diagnostic-first run requires untouched one-transaction seed');assert.equal(beforeCreation.commits.length,1);assert.equal(beforeCreation.manifest.length,13);
  assert.ok(diagnosticPaths.every(path=>!beforeCreation.manifest.some(file=>file.path===path)));const originalTexts=fixtureTexts(original);
  const created=await native(a,'canvasSourceProof.apply',{operations:diagnosticPaths.flatMap(path=>[{kind:'create',path},{kind:'text',path,startLine:0,startCharacter:0,endLine:0,endCharacter:0,text:originalTexts[path]}])});await artifact('r01-created-public-result.json',created);assert.equal(created.isApplied,true);
  const creation=await admitted(a,creationStart,beforeCreation,null,'r01-created');assert.equal(creation.wire.operations.length,2);assert.ok(creation.wire.operations.every(operation=>operation.kind==='create'));assert.deepEqual(creation.wire.operations.map(operation=>operation.path).sort(),diagnosticPaths.toSorted());assert.equal(creation.authority.manifest.length,beforeCreation.manifest.length+2);for(const file of beforeCreation.manifest)assert.deepEqual(creation.authority.manifest.find(item=>item.id===file.id),file);
  for(const client of[a,b])for(const path of diagnosticPaths)await open(client,path);
  const initial=await captureState(creation.authority,originalTexts,'r01-initial');
  for(const client of[a,b]){diagnosticObservers[client.principal]=await observe(client,diagnosticPaths,'r01');await native(client,'canvas.source.observeNative',diagnosticPaths);for(const path of diagnosticPaths)await rememberTextIdentity(client,creation.authority.manifest.find(file=>file.path===path).id);}
  const provider=await poll(()=>providerIdentity(null),identity=>identity.processes.length>0,'real curated TS server activation',60000);await artifact('r01-provider-before.json',provider);
  diagnosticStage='current-state-positive';const positiveHeld=await interactiveRename(original,current,initial,'r01-positive');const positiveOutcome=await releaseGate(positiveHeld,'r01-positive');
  assert.equal(positiveOutcome.outcome.status,'returned');assert.equal(positiveOutcome.outcome.isApplied,true);
  const positiveCommit=await admitted(a,positiveHeld.networkStart,initial.authority,positiveHeld.validation.expectedIds,'r01-positive'),positive=await captureState(positiveCommit.authority,fixtureTexts(current),'r01-positive',initial,diagnosticPaths);await assertInstalledCommit(positiveCommit,positive);assert.equal(report.browserErrors.length,0,'Unexpected browser error during positive control');await providerIdentity('r01-positive');
  await artifact('r01-positive-checkpoint.json',{positiveControlPassed:true,positiveCommit,positive,positiveOutcome});report.positiveControlPassed=true;

  diagnosticStage='capture-raced-provider-result';const racedHeld=await interactiveRename(current,raced,positive,'r01-race');
  diagnosticStage='peer-prefix';const prefix=`// R01_PEER_${nonce}_`+'P'.repeat(256)+'\n',peerStart=report.networkOperations.length;await insert(b,diagnosticPaths[1],prefix,'start');
  const consumerId=positive.authority.manifest.find(file=>file.path===diagnosticPaths[1]).id,peerCommit=await admitted(b,peerStart,positive.authority,[consumerId],'r01-peer'),peerTexts={...fixtureTexts(current),[diagnosticPaths[1]]:prefix+fixtureTexts(current)[diagnosticPaths[1]]};
  const peer=await captureState(peerCommit.authority,peerTexts,'r01-peer',positive,[diagnosticPaths[1]]);await assertInstalledCommit(peerCommit,peer);
  for(const principal of['alice','bob']){const old=modelAt(positive.clients[principal],diagnosticPaths[0]),now=modelAt(peer.clients[principal],diagnosticPaths[0]);assert.deepEqual(now,old,'Initiating declaration model/history changed during peer edit');assert.deepEqual(docAt(peer.clients[principal],diagnosticPaths[0]),docAt(positive.clients[principal],diagnosticPaths[0]));}
  const gateAfterPeer=(await native(a,'canvas.source.proof.inspect')).entries.find(entry=>entry.id===racedHeld.gateId);assert.equal(gateAfterPeer.state,'reached');assert.deepEqual(gateAfterPeer.payload,racedHeld.gate.payload);assert.equal(report.networkOperations.slice(racedHeld.networkStart).filter(item=>item.principal==='alice').length,0);
  const consumerEdits=gateAfterPeer.payload.edits.filter(edit=>edit.fileId===consumerId),selectedAfterPeer=consumerEdits.map(edit=>{const span=rangeOffsets(peerTexts[diagnosticPaths[1]],edit.range);return{range:edit.range,selected:peerTexts[diagnosticPaths[1]].slice(span.start,span.end)};});assert.ok(selectedAfterPeer.some(item=>item.selected!==current));
  const intended={...fixtureTexts(raced),[diagnosticPaths[1]]:prefix+fixtureTexts(raced)[diagnosticPaths[1]]},counterfactual={};for(const path of diagnosticPaths){const file=peer.authority.manifest.find(file=>file.path===path);counterfactual[path]=applyObservedRanges(peerTexts[path],gateAfterPeer.payload.edits.filter(edit=>edit.fileId===file.id));}assert.notEqual(counterfactual[diagnosticPaths[1]],intended[diagnosticPaths[1]]);
  await artifact('r01-before-release.json',{gate:gateAfterPeer,peerCommit,peer,selectedAfterPeer,intended,counterfactual,calculationBoundary:'Actual retained ranges applied only to immutable verifier strings; never supplied to the product.'});

  diagnosticStage='observe-race-release';const raceOutcome=await releaseGate(racedHeld,'r01-race'),ui=await visibleUI(a);await artifact('r01-race-visible-ui.json',ui);let raceState,raceCommit=null,renameFrom;
  if(raceOutcome.outcome.status==='rejected'||(raceOutcome.outcome.status==='returned'&&raceOutcome.outcome.isApplied===false)){
    assert.equal(report.networkOperations.slice(racedHeld.networkStart).filter(item=>item.principal==='alice').length,0,'Rejected race submitted an Alice source append: preserve and classify before further mutation');assert.deepEqual(database(),peer.authority);
    raceState=await captureState(peer.authority,peerTexts,'r01-race-rejected',peer,[]);
    for(const principal of['alice','bob']){for(const path of diagnosticPaths){assert.deepEqual(modelAt(raceState.clients[principal],path),modelAt(peer.clients[principal],path));assert.deepEqual(docAt(raceState.clients[principal],path),docAt(peer.clients[principal],path));}assert.deepEqual(raceState.callbacks[principal].native,peer.callbacks[principal].native);assert.deepEqual(raceState.callbacks[principal].plugin.events,peer.callbacks[principal].plugin.events);}
    report.riskDisposition='protected_rejection_at_tested_boundary';renameFrom=current;
  }else if(raceOutcome.outcome.status==='returned'&&raceOutcome.outcome.isApplied===true){
    try{raceCommit=await admitted(a,racedHeld.networkStart,peer.authority,racedHeld.validation.expectedIds,'r01-race-accepted');}
    catch(error){
      if(error.acceptedAuthorityViolation){
        const violation=error.acceptedAuthorityViolation;report.riskDisposition='unsafe_accepted_result';report.finding={kind:'actual_accepted_rename_violated_complete_authority_invariants',operationId:violation.result.operationId,revision:violation.result.authority.revision,message:violation.message,freshRecoveryAttempted:false};
        await artifact('r01-unsafe-authority-violation.json',{finding:report.finding,violation,peerAuthority:peer.authority,gate:raceOutcome});await artifact('report.partial.json',report);
        throw Error('R01_UNSAFE: a matching committed rename violates complete intended file/transaction/metadata invariants');
      }
      throw error;
    }
    const actualTexts={};for(const path of diagnosticPaths){const file=raceCommit.authority.manifest.find(file=>file.path===path),blob=await request(a,`${base}/blobs/${file.blob}`);assert.equal(blob.status,200);assert.equal(sha(blob.bytes),file.blob);actualTexts[path]=blob.bytes.toString('utf8');}
    await artifact('r01-race-comparison.json',{actualTexts,intended,counterfactual,actualMatchesIntended:diagnosticPaths.every(path=>actualTexts[path]===intended[path]),actualMatchesStaleCounterfactual:diagnosticPaths.every(path=>actualTexts[path]===counterfactual[path]),raceCommit,raceOutcome});
    if(!diagnosticPaths.every(path=>actualTexts[path]===intended[path])){
      report.riskDisposition='unsafe_accepted_result';report.finding={kind:'actual_committed_rename_differs_from_intent',operationId:raceCommit.operationId,revision:raceCommit.authority.revision,matchesStaleCounterfactual:diagnosticPaths.every(path=>actualTexts[path]===counterfactual[path]),freshRecoveryAttempted:false};await artifact('r01-unsafe-finding.json',report.finding);await artifact('report.partial.json',report);
      // Classify authoritative corruption before downstream projection/client
      // observations. Their failure must never replace this actual finding.
      try{raceState=await captureState(raceCommit.authority,actualTexts,'r01-race-unsafe-observation',peer,diagnosticPaths);await assertInstalledCommit(raceCommit,raceState);}catch(error){await artifact('r01-unsafe-followup-capture-error.json',{message:error.message,stack:error.stack});}
      throw Error('R01_UNSAFE: genuine native rename committed text different from independent cross-file intent');
    }
    raceState=await captureState(raceCommit.authority,actualTexts,'r01-race-accepted',peer,diagnosticPaths);await assertInstalledCommit(raceCommit,raceState);
    report.riskDisposition='correct_accepted_result_at_tested_boundary';renameFrom=raced;
  }else throw Error('R01_UNCERTAIN: unexpected actual adapter outcome');
  assert.equal(report.browserErrors.length,0,'Unexpected browser errors require classification before any recovery edit');
  for(const principal of['alice','bob'])for(const identity of raceState.identities[principal]){assert.equal(identity.sameYText,true);assert.equal(identity.sameDocument,true);assert.equal(identity.sameHistory,true);}
  await artifact('r01-safe-race-checkpoint.json',{riskDisposition:report.riskDisposition,raceOutcome,raceCommit,raceState,ui});
  diagnosticStage='fresh-current-state-control';const recoveryHeld=await interactiveRename(renameFrom,recovered,raceState,'r01-recovery'),recoveryOutcome=await releaseGate(recoveryHeld,'r01-recovery');assert.equal(recoveryOutcome.outcome.status,'returned');assert.equal(recoveryOutcome.outcome.isApplied,true);
  const recoveryCommit=await admitted(a,recoveryHeld.networkStart,raceState.authority,recoveryHeld.validation.expectedIds,'r01-recovery'),recoveryTexts={...fixtureTexts(recovered),[diagnosticPaths[1]]:prefix+fixtureTexts(recovered)[diagnosticPaths[1]]},recovery=await captureState(recoveryCommit.authority,recoveryTexts,'r01-recovery',raceState,diagnosticPaths);await assertInstalledCommit(recoveryCommit,recovery);assert.equal(report.browserErrors.length,0);await providerIdentity('r01-final');
  diagnosticStage='complete';return{riskDisposition:report.riskDisposition,positiveControlPassed:true,positiveReceipt:positiveCommit.response.receipt,actualRaceOutcome:raceOutcome.outcome,peerReceipt:peerCommit.response.receipt,renameReceipt:raceCommit?.response.receipt??null,freshControlReceipt:recoveryCommit.response.receipt,providerAttributionLimit:provider.attributionLimit,doesNotQualifyArchitecture:true};
}

const sourceInterfacePins={
  "packages/theia-source/src/browser/frontend-module.js": "07d7dfe4909c8bcc36a239b3b90800f04b111e5ab5d6eef2ddbfac655c77a58c",
  "packages/theia-source/src/browser/proof-controls.js": "08f4c800893ed8ca1a1d734e175d7a2eed2fe583122c1a62f01fd04dcfaba62f",
  "packages/theia-source/src/browser/bulk.js": "e38dc5d373d91d640452e50f6f60befaa7df3bef3f1c19136c8058331e4c05b5"
};

try {
  for(const [path,hash]of Object.entries(sourceInterfacePins)){assert.equal(sha(await readFile(join(repo,path))),hash,'Reviewed R-01 source interface changed: '+path);}
  report.sourceInterface={commit:'f9866e9b40188a6a9fc54d24749502afd60bbd9a',pins:sourceInterfacePins};
  await check('R01-00', 'Exact integrated artifacts and owned private topology', async () => {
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
  await check('R01-01', 'Two native browser identities and independent byte fixtures', async () => {
    const a = await launch('alice'), b = await launch('bob'); assert.notEqual(a.browserPid, b.browserPid);
    const aCookie = (await a.context.cookies()).find(c => c.name === 'canvas_source_proof'), bCookie = (await b.context.cookies()).find(c => c.name === 'canvas_source_proof');
    assert.ok(aCookie && bCookie && aCookie.value !== bCookie.value && aCookie.httpOnly && bCookie.httpOnly);
    for (const client of [a,b]) { await open(client, 'src/identity.ts'); const state = await inspect(client); for(const key of ['sharedDocConstructor','sharedTextConstructor','applicationReplicasUseSharedConstructor','replicasAreDistinct','sameMonacoRegistry','uniqueCanonicalUris','everyBoundModelInNativeRegistry'])assert.equal(state.runtimeIdentity[key],true,`Live runtime identity missing/false: ${key}`); }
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
  await check('R01-02','Genuine TypeScript cross-file rename with exact peer installation',diagnostic);
  assert.equal(report.browserErrors.length,0);assert.equal((report.captureErrors??[]).length,0);
  report.result='diagnostic_safe_at_tested_boundary';
}catch(error){
  report.result='failed';if(report.riskDisposition!=='unsafe_accepted_result')report.riskDisposition='incomplete_diagnostic';
  report.failure={stage:diagnosticStage,activeGateId,name:error.name,message:error.message,stack:error.stack};process.exitCode=1;
  await artifact('report.failure.json',report);
  for(const [name,client]of clients){
    const bounded=async(label,action)=>{try{let timer;try{const value=await Promise.race([action(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Failure capture timeout: '+label)),12000);})]);await artifact(`failure-${name}-${label}.json`,value);}finally{clearTimeout(timer);}}catch(failure){report.captureErrors??=[];report.captureErrors.push({principal:name,boundary:label,message:failure.message,stack:failure.stack});}};
    try{if(!(await client.page.locator('input[type=password]').isVisible()))await client.page.screenshot({path:join(out,`failure-${name}.png`)});}catch{}
    await bounded('native',()=>inspect(client));await bounded('draft',()=>native(client,'canvas.source.exportDraft',false));await bounded('native-callbacks',()=>native(client,'canvas.source.nativeObservations'));
    for(const observer of client.observerNames)await bounded(`plugin-${observer}`,()=>native(client,'canvasSourceProof.observations',observer));
    await bounded('visible-ui',()=>visibleUI(client));await Promise.allSettled(client.responseCaptureTasks);await artifact(`failure-${name}-responses.json`,client.appendResponses);
  }
  try{await artifact('failure-authority.json',database());}catch(error){report.captureErrors??=[];report.captureErrors.push({boundary:'database',message:error.message});}
  try{await consistent('failure-final');}catch(error){report.captureErrors??=[];report.captureErrors.push({boundary:'source-projection-consistency',message:error.message});}
}finally{
  // No source repair, retry, gate-release fallback, or fixture cleanup here.
  // Pending gates belong to the captured failed attempt and remain preserved.
  for(const client of clients.values())await Promise.allSettled(client.responseCaptureTasks);
  for(const browser of browsers)try{await browser.close();}catch(error){report.cleanupErrors??=[];report.cleanupErrors.push({kind:'browser-close',message:error.message});}
  report.finalCommit=git('rev-parse','HEAD');report.sourceDirtyAfter=git('status','--porcelain')!=='';
  if(report.finalCommit!==expectedCommit||report.sourceDirtyAfter){report.result='failed';report.stateFailure='Frozen source changed';process.exitCode=1;}
  if((report.captureErrors??[]).length){report.result='failed';process.exitCode=1;}
  report.finishedAt=new Date().toISOString();report.finalStage=diagnosticStage;report.activeGateId=activeGateId;
  await artifact('report.json',report);
  console.log(JSON.stringify({result:report.result,riskDisposition:report.riskDisposition,report:join(out,'report.json'),architectureProofsVerified:[],normalGroupsQualified:[],mutantsQualified:[],scratchQualified:[]}));
}
