import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {request as httpRequest} from 'node:http';
import {Client} from 'pg';
import WebSocket from 'crossws/websocket';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import {Y,LIMITS,createSourceDoc,cloneSourceDoc,fileTypeName,encodeSubmission,decodeSnapshot,decodeCommitPage,sha256} from '@canvas/source-runtime';
import {SourceServer} from '../src/server.js';

if(!process.env.SOURCE_TEST_CONFIG||!process.env.SOURCE_TEST_ADMIN)throw new Error('Real PostgreSQL proof configuration is required; this test never substitutes a mock');
const config=JSON.parse(await readFile(process.env.SOURCE_TEST_CONFIG,'utf8'));
const adminConfig=JSON.parse(await readFile(process.env.SOURCE_TEST_ADMIN,'utf8'));
const appRole=`"${config.database.user.replaceAll('"','""')}"`;
let server,admin,base,alice,bob,vera,armed,retryAfterRestart;
const gates=new Set();
const scope=config.sharedScope,route=`/api/v1/workspaces/${scope.workspaceId}/source`;
async function until(predicate,description,timeout=8000){const end=Date.now()+timeout;while(Date.now()<end){const value=await predicate();if(value)return value;await new Promise(r=>setTimeout(r,15));}throw new Error(`Timed out: ${description}`);}
function within(promise,description,timeout=8000){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`Timed out: ${description}`)),timeout);})]).finally(()=>clearTimeout(timer));}
function pause(point,operationId){let reached,release;const arrived=within(new Promise(r=>{reached=r}),`fault point ${point}`),blocked=new Promise(r=>{release=r});const state={point,operationId,reached,blocked};armed=state;const gate={arrived,release:()=>{if(armed===state)armed=null;gates.delete(gate);release();}};gates.add(gate);return gate;}
async function request(path,{cookie=alice,method='GET',body,raw,headers={}}={}){
  const response=await fetch(base+path,{method,headers:{Origin:config.allowedOrigin,...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?raw:JSON.stringify(body)});
  const data=response.headers.get('content-type')?.includes('application/json')?await response.json():new Uint8Array(await response.arrayBuffer());return{status:response.status,data,headers:response.headers};
}
async function session(principal){const result=await request('/__source-proof/session',{method:'POST',cookie:null,body:{principal,proofKey:config.proofKey}});assert.equal(result.status,200);return result.headers.get('set-cookie').split(';')[0];}
async function snapshot(){const result=await request(`${route}/snapshot`);assert.equal(result.status,200);return decodeSnapshot(result.data.value);}
function replica(snap){const doc=createSourceDoc();Y.applyUpdate(doc,snap.update);for(const file of snap.files)if(file.encoding==='utf8')doc.getText(fileTypeName(file.id));return doc;}
function textDelta(doc,edit){let update;doc.once('update',bytes=>{update=bytes;});doc.transact(()=>edit(doc));return update;}
async function append(operations,{cookie=alice,operationId=randomUUID(),preconditions}={}){return request(`${route}/append`,{method:'POST',cookie,body:encodeSubmission({schemaVersion:2,scope,operationId,operations,...(preconditions?{preconditions}:{})})});}
async function upload(text,cookie=alice){const bytes=typeof text==='string'?new TextEncoder().encode(text):text;const digest=await sha256(bytes);const result=await request(`${route}/blobs`,{method:'POST',cookie,raw:bytes,headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':digest}});assert.equal(result.status,200);return result.data.value;}
const counts=async()=>{const result=await admin.query('SELECT (SELECT count(*)::int FROM source_commits) commits,(SELECT count(*)::int FROM source_outbox) outbox,(SELECT head_sequence::int FROM source_workspaces WHERE workspace_id=$1) head',[scope.workspaceId]);return result.rows[0];};
async function projected(){return until(async()=>{const result=await request(`${route}/projection`);return result.data.value?.state==='ready'?result.data.value:false;},'exact projection completion');}
before(async()=>{
  admin=new Client({...adminConfig,application_name:'source-proof-observer'});await admin.connect();
  server=new SourceServer(config,async(point,metadata)=>{if(armed?.point===point&&armed.operationId===metadata.operationId){armed.reached();await armed.blocked;}});await server.start();base=`http://127.0.0.1:${server.server.address.port}`;
  alice=await session('alice');bob=await session('bob');vera=await session('vera');
});
after(async()=>{
  for(const gate of gates)gate.release();armed=null;
  if(admin){try{const summary=await counts();const rows=(await admin.query('SELECT sequence::int,revision_id,operation_id,manifest_hash,encode(sha256(update),\'hex\') update_hash FROM source_commits ORDER BY sequence')).rows;await writeFile(join(dirname(process.env.SOURCE_TEST_CONFIG),'sql-observations.json'),JSON.stringify({settings:server.authority.databaseSettings,summary,commits:rows},null,2));console.log(JSON.stringify({event:'sql-observation',...summary,manifestHash:rows.at(-1)?.manifest_hash}));}finally{await admin.end();}}
  if(server)await server.close();
});

test('real bootstrap, strict proof authentication, viewer and cross-scope denial',async()=>{
  assert.deepEqual(await counts(),{commits:0,outbox:0,head:0});const snap=await snapshot();assert.equal(snap.revision.sequence,0);assert.equal(snap.files.length,0);
  assert.equal((await request(`${route}/snapshot`,{cookie:null})).status,401);
  for(const body of [null,[],{principal:'alice',proofKey:config.proofKey,role:'owner'},{principal:'nobody',proofKey:config.proofKey}])assert.notEqual((await request('/__source-proof/session',{method:'POST',cookie:null,body})).status,200);
  assert.equal((await request(`/api/v1/workspaces/${config.deniedScope.workspaceId}/source/snapshot`)).status,403);
  assert.equal((await append([{kind:'delete',fileId:'missing',expectedVersion:1}],{cookie:vera})).status,403);
  assert.equal((await request(`${route}/blobs`,{method:'POST',cookie:vera,raw:new Uint8Array(),headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':await sha256(new Uint8Array())}})).status,403);
  assert.equal((await request(`${route}/append`,{method:'POST',body:{schemaVersion:2,scope,operationId:'forged',writerEpoch:999,operations:[]}})).status,422);
  assert.deepEqual(await counts(),{commits:0,outbox:0,head:0});
});
test('one real atomic create retains LF, CRLF, BOM, empty, no-newline and opaque bytes',async()=>{
  const fixtures=[['main','main.ts','const value = 1;\n','utf8','lf'],['crlf','crlf.ts','\uFEFFconst face = "😀";\r\n','utf8','crlf'],['empty','empty.ts','','utf8','crlf'],['nonewline','note.txt','hello😀','utf8','crlf'],['mixed','mixed.bin','a\r\nb\n','binary'],['lone','lone.bin','a\rb','binary'],['repeated','repeated.bin','\uFEFF\uFEFFx','binary']];
  const operations=[];for(const [key,path,text,encoding,eol]of fixtures){const stored=await upload(text);operations.push({kind:'create',fileId:`file-${key}`,path,blob:stored.blob,encoding,executable:false,...(eol?{eol}:{})});}
  const result=await append(operations);assert.equal(result.status,200);assert.equal(result.data.value.revision.sequence,1);await projected();
  const snap=await snapshot();assert.equal(snap.files.length,fixtures.length);
  for(const [key,path,text,encoding,eol]of fixtures){assert.deepEqual(await readFile(join(config.projectionDirectory,path)),Buffer.from(text));const file=snap.files.find(f=>f.id===`file-${key}`);assert.equal(file.encoding,encoding);assert.equal(file.eol,eol);}
  assert.equal(snap.files.find(f=>f.id==='file-crlf').utf8Bom,true);
  assert.deepEqual(await counts(),{commits:1,outbox:1,head:1});
});
test('concurrent text merges, ordered durable receipts, same-ID retries and hidden metadata rejection',async()=>{
  const snap=await snapshot(),a=replica(snap),b=replica(snap);
  const opA={kind:'edit',fileIds:['file-main'],update:textDelta(a,d=>d.getText(fileTypeName('file-main')).insert(0,'// A😀\n'))};
  const opB={kind:'edit',fileIds:['file-main'],update:textDelta(b,d=>d.getText(fileTypeName('file-main')).insert(0,'// B🌍\n'))};
  const operationId=randomUUID();const [ra,rb]=await Promise.all([append([opA],{operationId}),append([opB],{cookie:bob})]);assert.equal(ra.status,200);assert.equal(rb.status,200);
  const actual=replica(await snapshot()).getText(fileTypeName('file-main')).toString();assert.ok(actual.includes('// A😀\n'));assert.ok(actual.includes('// B🌍\n'));
  assert.deepEqual((await append([opA],{operationId})).data.value,ra.data.value);
  assert.equal((await append([{kind:'mode',fileId:'file-main',expectedVersion:1,executable:true}],{operationId})).data.error.code,'idempotency_conflict');
  const prior=await counts(),client=replica(await snapshot());const update=textDelta(client,d=>d.getMap('manifest').set('file-main',{...d.getMap('manifest').get('file-main')}));
  assert.equal((await append([{kind:'edit',fileIds:['file-main'],update}])).data.error.code,'invalid_source_update');assert.deepEqual(await counts(),prior);
});
test('semantic text and structural changes commit atomically or leave no subset',async()=>{
  const snap=await snapshot(),doc=replica(snap),main=snap.files.find(f=>f.id==='file-main'),other=snap.files.find(f=>f.id==='file-crlf');
  const update=textDelta(doc,d=>{d.getText(fileTypeName(main.id)).insert(0,'// semantic\n');d.getText(fileTypeName(other.id)).insert(0,'// semantic\n');});
  const edit={kind:'edit',fileIds:[main.id,other.id],update},preconditions=[{fileId:main.id,expectedVersion:main.version},{fileId:other.id,expectedVersion:other.version}];
  const prior=await counts();const failed=await append([edit,{kind:'rename',fileId:other.id,expectedVersion:other.version,path:main.path}],{preconditions});assert.equal(failed.data.error.code,'path_conflict');assert.deepEqual(await counts(),prior);assert.equal((await snapshot()).manifestHash,snap.manifestHash);
  const success=await append([edit,{kind:'rename',fileId:other.id,expectedVersion:other.version,path:'src/crlf.ts'}],{preconditions});assert.equal(success.status,200);
  const stale=await append([edit],{preconditions});assert.equal(stale.data.error.code,'stale_source');await projected();assert.ok((await readFile(join(config.projectionDirectory,'src/crlf.ts'),'utf8')).includes('semantic'));
});
test('EOL metadata races preserve peer text; version and formatting-revision guards reject stale undo',async()=>{
  let snap=await snapshot();const original=snap.files.find(f=>f.id==='file-main'),peer=replica(snap);
  const peerUpdate=textDelta(peer,d=>d.getText(fileTypeName(original.id)).insert(0,'// peer during EOL\n'));
  const conversion=await append([{kind:'set_eol',fileId:original.id,expectedVersion:original.version,expectedEolRevision:original.eolRevision,eol:'crlf'}]);assert.equal(conversion.status,200);
  const eolUpdate=(await admin.query('SELECT update FROM source_commits WHERE workspace_id=$1 AND sequence=$2',[scope.workspaceId,conversion.data.value.revision.sequence])).rows[0].update;
  assert.ok(Y.decodeUpdate(new Uint8Array(eolUpdate)).structs.every(item=>!(item.content instanceof Y.ContentString)));
  assert.equal((await append([{kind:'edit',fileIds:[original.id],update:peerUpdate}],{cookie:bob})).status,200);
  snap=await snapshot();let current=snap.files.find(f=>f.id===original.id);assert.equal(current.eol,'crlf');assert.equal(current.eolRevision,conversion.data.value.revision.id);
  const undo=await append([{kind:'set_eol',fileId:original.id,expectedVersion:current.version,expectedEolRevision:conversion.data.value.revision.id,eol:'lf'}]);assert.equal(undo.status,200);
  snap=await snapshot();current=snap.files.find(f=>f.id===original.id);assert.ok(replica(snap).getText(fileTypeName(original.id)).toString().includes('peer during EOL'));
  const foreign=await append([{kind:'set_eol',fileId:original.id,expectedVersion:current.version,expectedEolRevision:current.eolRevision,eol:'lf'}],{cookie:bob});assert.equal(foreign.status,200);
  current=(await snapshot()).files.find(f=>f.id===original.id);assert.equal((await append([{kind:'set_eol',fileId:original.id,expectedVersion:current.version,expectedEolRevision:undo.data.value.revision.id,eol:'crlf'}])).data.error.code,'stale_source');
});

async function sse(cookie){const response=await fetch(base+route+'/events',{headers:{Cookie:cookie}});assert.equal(response.status,200);const reader=response.body.getReader();let text='';return{reader,next:async needle=>{const timeout=setTimeout(()=>reader.cancel(),8000);try{while(!text.includes(needle)){const chunk=await reader.read();if(chunk.done)throw new Error('SSE closed before expected event');text+=new TextDecoder().decode(chunk.value);}return text;}finally{clearTimeout(timeout);}},close:()=>reader.cancel()};}
async function socket(cookie) {
  const ws=new WebSocket(base.replace('http:','ws:')+'/source-sync',[],{headers:{Cookie:cookie,Origin:config.allowedOrigin}}),frames=[];
  ws.on('message',data=>{const decoder=decoding.createDecoder(new Uint8Array(data));const name=decoding.readVarString(decoder),type=decoding.readVarUint(decoder);frames.push({name,type,decoder});});
  await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  const auth=encoding.createEncoder();encoding.writeVarString(auth,scope.workspaceId);encoding.writeVarUint(auth,2);encoding.writeVarUint(auth,0);encoding.writeVarString(auth,'proof-cookie');ws.send(encoding.toUint8Array(auth));
  await until(()=>frames.find(frame=>frame.type===2),'Hocuspocus authentication');return{ws,frames};
}
test('durable SSE/replay and real Hocuspocus Update/SyncStep2 mutation denial',async()=>{
  const stream=await sse(alice),connection=await socket(alice);const snap=await snapshot(),doc=replica(snap),main=snap.files.find(f=>f.id==='file-main');
  const forbidden=textDelta(doc,d=>d.getText(fileTypeName(main.id)).insert(0,'UNCOMMITTED'));
  for(const type of [2,1]){const message=encoding.createEncoder();encoding.writeVarString(message,scope.workspaceId);encoding.writeVarUint(message,0);encoding.writeVarUint(message,type);encoding.writeVarUint8Array(message,forbidden);const before=connection.frames.length;connection.ws.send(encoding.toUint8Array(message));const frame=await until(()=>connection.frames.slice(before).find(f=>f.type===8),'read-only rejection');assert.equal(decoding.readVarUint(frame.decoder),0);}
  assert.equal((await snapshot()).manifestHash,snap.manifestHash);
  const opId=randomUUID();assert.equal((await append([{kind:'mode',fileId:main.id,expectedVersion:main.version,executable:true}],{operationId:opId})).status,200);assert.ok((await stream.next(opId)).includes('event: commit'));
  const page=decodeCommitPage((await request(`${route}/commits?afterSequence=0`)).data.value);assert.equal(page.commits.length,page.headRevision.sequence);assert.deepEqual(page.commits.map(c=>c.receipt.revision.sequence),Array.from({length:page.commits.length},(_,i)=>i+1));
  await projected();const rows=(await admin.query('SELECT manifest FROM source_workspaces WHERE workspace_id=$1',[scope.workspaceId])).rows[0].manifest;
  for(const file of rows){const bytes=await readFile(join(config.projectionDirectory,file.path));assert.equal(createHash('sha256').update(bytes).digest('hex'),file.blob);assert.equal(bytes.length,file.bytes);}
  await stream.close();connection.ws.close();
});
test('membership revocation serializes with source admission in both DB lock orders',async()=>{
  let main=(await snapshot()).files.find(f=>f.id==='file-main'),operationId=randomUUID();
  let gate=pause('append.before_lock',operationId),pending=append([{kind:'mode',fileId:main.id,expectedVersion:main.version,executable:false}],{cookie:bob,operationId});await gate.arrived;
  await admin.query("UPDATE source_memberships SET revoked=true,version=version+1 WHERE user_id='user_bob'");gate.release();assert.equal((await pending).data.error.code,'revoked');
  await admin.query("UPDATE source_memberships SET revoked=false,version=version+1 WHERE user_id='user_bob'");bob=await session('bob');
  main=(await snapshot()).files.find(f=>f.id==='file-main');operationId=randomUUID();gate=pause('append.before_commit_send',operationId);pending=append([{kind:'mode',fileId:main.id,expectedVersion:main.version,executable:false}],{cookie:bob,operationId});await gate.arrived;
  const revoker=new Client({...adminConfig,application_name:'source-proof-revoker'});await revoker.connect();const revoking=revoker.query("UPDATE source_memberships SET revoked=true,version=version+1 WHERE user_id='user_bob'");
  await until(async()=>Number((await admin.query("SELECT count(*) FROM pg_stat_activity WHERE application_name='source-proof-revoker' AND wait_event_type='Lock'")).rows[0].count)>0,'revocation waiting behind active source transaction');
  gate.release();assert.equal((await pending).status,200);await revoking;await revoker.end();
  await admin.query("UPDATE source_memberships SET revoked=false,version=version+1 WHERE user_id='user_bob'");bob=await session('bob');
});
test('revocation terminates already-open SSE/Hocus sessions and blocks further reads',async()=>{
  const stream=await sse(bob),connection=await socket(bob);const closed=new Promise(resolve=>connection.ws.once('close',resolve));
  await admin.query("UPDATE source_memberships SET revoked=true,version=version+1 WHERE user_id='user_bob'");
  assert.ok((await stream.next('source-error')).includes('revoked'));await within(closed,'revoked Hocus connection close');assert.equal((await request(`${route}/snapshot`,{cookie:bob})).status,403);await stream.close();
});
test('role plus version downgrade preserves source readers while removing all writes',async()=>{
  await admin.query("UPDATE source_memberships SET revoked=false,version=version+1 WHERE user_id='user_bob'");
  assert.equal((await request(`${route}/snapshot`,{cookie:bob})).status,403); // Earlier revocation remains binding after restoration.
  bob=await session('bob');const stream=await sse(bob),connection=await socket(bob);let closed=false;connection.ws.once('close',()=>{closed=true;});
  await admin.query("UPDATE source_memberships SET role='viewer',version=version+1 WHERE user_id='user_bob'");
  const current=await request('/__source-proof/session',{cookie:bob});assert.equal(current.status,200);assert.equal(current.data.value.role,'viewer');assert.equal((await request(`${route}/snapshot`,{cookie:bob})).status,200);
  assert.equal((await append([{kind:'edit',fileIds:['file-main'],update:new Uint8Array([0,0])}],{cookie:bob})).status,403);
  const bytes=new TextEncoder().encode('viewer blocked');assert.equal((await request(`${route}/blobs`,{method:'POST',cookie:bob,raw:bytes,headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':await sha256(bytes)}})).status,403);
  const operationId=randomUUID();assert.equal((await append([{kind:'edit',fileIds:['file-main'],update:new Uint8Array([0,0])}],{operationId})).status,200);assert.ok((await stream.next(operationId)).includes('commit'));assert.equal(closed,false);
  await stream.close();connection.ws.close();await admin.query("UPDATE source_memberships SET role='editor',version=version+1 WHERE user_id='user_bob'");
});
test('blob admission serializes with completed and waiting revocation',async()=>{
  const bytes=new TextEncoder().encode('upload revoked before lock'),digest=await sha256(bytes),gate=pause('blob.before_admission_lock',undefined);
  const pending=request(`${route}/blobs`,{method:'POST',cookie:bob,raw:bytes,headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':digest}});await gate.arrived;
  await admin.query("UPDATE source_memberships SET revoked=true,version=version+1 WHERE user_id='user_bob'");gate.release();assert.equal((await pending).status,403);assert.equal((await admin.query('SELECT hash FROM source_blobs WHERE workspace_id=$1 AND hash=$2',[scope.workspaceId,digest])).rowCount,0);
  await admin.query("UPDATE source_memberships SET revoked=false,version=version+1 WHERE user_id='user_bob'");bob=await session('bob');
  const nextBytes=new TextEncoder().encode('upload precedes waiting revocation'),nextDigest=await sha256(nextBytes),nextGate=pause('blob.admission_locked',undefined);
  const next=request(`${route}/blobs`,{method:'POST',cookie:bob,raw:nextBytes,headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':nextDigest}});await nextGate.arrived;
  const revoker=new Client({...adminConfig,application_name:'source-proof-blob-revoker'});await revoker.connect();const revoking=revoker.query("UPDATE source_memberships SET revoked=true,version=version+1 WHERE user_id='user_bob'");
  await until(async()=>Number((await admin.query("SELECT count(*) FROM pg_stat_activity WHERE application_name='source-proof-blob-revoker' AND wait_event_type='Lock'")).rows[0].count)>0,'blob revocation waiting for admission lock');nextGate.release();assert.equal((await next).status,200);await revoking;await revoker.end();
});
test('partial-body expiry and transaction-start time cannot authorize a later append',async()=>{
  await admin.query("UPDATE source_memberships SET revoked=false,version=version+1 WHERE user_id='user_bob'");bob=await session('bob');let prior=await counts();
  let gate=pause('http.before_body',undefined);let req;
  const operationId=randomUUID(),body=JSON.stringify(encodeSubmission({schemaVersion:2,scope,operationId,operations:[{kind:'edit',fileIds:['file-main'],update:new Uint8Array([0,0])}]}));
  const pending=new Promise((resolve,reject)=>{req=httpRequest(base+route+'/append',{method:'POST',headers:{Cookie:bob,Origin:config.allowedOrigin,'Content-Type':'application/json','Transfer-Encoding':'chunked'}},response=>{const chunks=[];response.on('data',chunk=>chunks.push(chunk));response.on('end',()=>resolve({status:response.statusCode,data:JSON.parse(Buffer.concat(chunks).toString())}));});req.on('error',reject);req.write(body.slice(0,10));});
  await gate.arrived;await admin.query("UPDATE source_sessions SET expires_at=clock_timestamp()-interval '1 second' WHERE user_id='user_bob'");gate.release();req.end(body.slice(10));assert.equal((await pending).status,401);assert.deepEqual(await counts(),prior);
  bob=await session('bob');const digest=createHash('sha256').update(bob.split('=')[1]).digest('hex');
  await admin.query("UPDATE source_sessions SET expires_at=clock_timestamp()+interval '1 second' WHERE token_hash=$1",[digest]);
  const delayedId=randomUUID();gate=pause('append.before_lock',delayedId);const delayed=append([{kind:'edit',fileIds:['file-main'],update:new Uint8Array([0,0])}],{cookie:bob,operationId:delayedId});await gate.arrived;
  await until(async()=>(await admin.query('SELECT clock_timestamp()>=expires_at expired FROM source_sessions WHERE token_hash=$1',[digest])).rows[0].expired,'real session deadline after BEGIN');gate.release();assert.equal((await delayed).status,401);assert.deepEqual(await counts(),prior);
  bob=await session('bob');assert.equal((await append([{kind:'edit',fileIds:['file-main'],update:new Uint8Array([0,0])}],{cookie:bob,operationId:delayedId})).status,200);
});
test('deleting a session before blob admission leaves only an unreferenced CAS object',async()=>{
  const bytes=new TextEncoder().encode('session removed after CAS durability'),digest=await sha256(bytes),gate=pause('blob.before_admission_lock',undefined);
  const pending=request(`${route}/blobs`,{method:'POST',cookie:bob,raw:bytes,headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':digest}});await gate.arrived;await admin.query("DELETE FROM source_sessions WHERE user_id='user_bob'");gate.release();assert.equal((await pending).status,401);
  assert.equal((await admin.query('SELECT hash FROM source_blobs WHERE workspace_id=$1 AND hash=$2',[scope.workspaceId,digest])).rowCount,0);
  bob=await session('bob');assert.equal((await request(`${route}/blobs`,{method:'POST',cookie:bob,raw:bytes,headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':digest}})).status,200);
});
test('real PostgreSQL permission failure returns no saved receipt or authoritative subset',async()=>{
  const snap=await snapshot(),doc=replica(snap),update=textDelta(doc,d=>d.getText(fileTypeName('file-main')).insert(0,'// storage recovery\n')),prior=await counts(),operationId=randomUUID();
  await admin.query(`REVOKE INSERT ON source_commits FROM ${appRole}`);
  try{const failed=await append([{kind:'edit',fileIds:['file-main'],update}],{operationId});assert.equal(failed.status,503);assert.equal(failed.data.ok,false);assert.equal(failed.data.error.code,'storage_unavailable');assert.equal('value' in failed.data,false);assert.deepEqual(await counts(),prior);assert.equal((await snapshot()).manifestHash,snap.manifestHash);}
  finally{await admin.query(`GRANT INSERT ON source_commits TO ${appRole}`);}
  const operations=[{kind:'edit',fileIds:['file-main'],update}];const recovered=await append(operations,{operationId});assert.equal(recovered.status,200);assert.equal((await counts()).head,prior.head+1);await projected();retryAfterRestart={operations,operationId,receipt:recovered.data.value};
});
test('strict byte admission and encoded commit limits fail before committing source',async()=>{
  const prior=await counts();
  for(const text of ['a\r\nb\n','a\rb','\uFEFF\uFEFFx']){const blob=await upload(text);assert.equal((await append([{kind:'create',fileId:randomUUID(),path:`${randomUUID()}.txt`,blob:blob.blob,encoding:'utf8',eol:'lf',executable:false}])).data.error.code,'invalid_source_update');}
  const huge=await upload(new Uint8Array(8*1024**2).fill(97));const result=await append([{kind:'create',fileId:randomUUID(),path:'oversized.txt',blob:huge.blob,encoding:'utf8',eol:'lf',executable:false}]);assert.equal(result.status,422);assert.deepEqual(await counts(),prior);
  const oversized=new Uint8Array(2*1024**2+1).fill(32);assert.equal((await request(`${route}/append`,{method:'POST',raw:oversized,headers:{'Content-Type':'application/json'}})).status,422);
  const chunked=await new Promise((resolve,reject)=>{const req=httpRequest(base+route+'/append',{method:'POST',headers:{Cookie:alice,Origin:config.allowedOrigin,'Content-Type':'application/json','Transfer-Encoding':'chunked'}},res=>{const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>resolve({status:res.statusCode,data:JSON.parse(Buffer.concat(chunks).toString())}));});req.on('error',reject);for(let n=0;n<33;n++)req.write(Buffer.alloc(65536,32));req.end();});assert.equal(chunked.status,422);assert.equal(chunked.data.error.code,'invalid_source_update');assert.deepEqual(await counts(),prior);
});
test('binary replacement, tombstones and new-file collapse preserve the atomic writer envelope',async()=>{
  let snap=await snapshot();const binary=snap.files.find(file=>file.id==='file-mixed'),replacement=await upload(new Uint8Array([0,255,13,10]));
  assert.equal((await append([{kind:'replace_binary',fileId:binary.id,expectedVersion:binary.version,blob:replacement.blob}])).status,200);
  const plain=snap.files.find(file=>file.id==='file-main');assert.equal((await append([{kind:'replace_binary',fileId:plain.id,expectedVersion:plain.version,blob:replacement.blob}])).data.error.code,'invalid_source_update');
  snap=await snapshot();const removed=snap.files.find(file=>file.id==='file-nonewline'),pendingDoc=replica(snap),pendingUpdate=textDelta(pendingDoc,d=>d.getText(fileTypeName(removed.id)).insert(0,'pending'));
  assert.equal((await append([{kind:'delete',fileId:removed.id,expectedVersion:removed.version}])).status,200);const prior=await counts();
  assert.equal((await append([{kind:'edit',fileIds:[removed.id],update:pendingUpdate}])).data.error.code,'stale_source');assert.deepEqual(await counts(),prior);
  const initial=await upload('new file\n'),newDoc=createSourceDoc();newDoc.getText(fileTypeName('create-and-edit')).insert(0,'unbased delta');
  assert.equal((await append([{kind:'create',fileId:'create-and-edit',path:'new-file.ts',blob:initial.blob,encoding:'utf8',eol:'lf',executable:false},{kind:'edit',fileIds:['create-and-edit'],update:Y.encodeStateAsUpdate(newDoc)}])).data.error.code,'invalid_source_update');
  assert.deepEqual(await counts(),prior);assert.equal((await append([{kind:'create',fileId:removed.id,path:'reborn.txt',blob:initial.blob,encoding:'utf8',eol:'lf',executable:false}])).data.error.code,'path_conflict');
  const current=await snapshot();assert.equal(replica(current).getMap('tombstones').get(removed.id).version,removed.version+1);await projected();
});
test('saved receipt remains pending until the real database commit boundary',async()=>{
  const prior=await counts(),operationId=randomUUID(),gate=pause('append.before_commit_send',operationId);let received=false;
  const pending=append([{kind:'edit',fileIds:['file-main'],update:new Uint8Array([0,0])}],{operationId}).then(result=>{received=true;return result;});
  await gate.arrived;assert.equal(received,false);assert.deepEqual(await counts(),prior);gate.release();assert.equal((await pending).status,200);assert.equal((await counts()).head,prior.head+1);
});
test('ordered durable replay splits whole commits at 128 and repairs a detached subscriber',async()=>{
  await Promise.all(Array.from({length:130},()=>append([{kind:'edit',fileIds:['file-main'],update:new Uint8Array([0,0])}]))).then(results=>results.forEach(result=>assert.equal(result.status,200)));
  const first=decodeCommitPage((await request(`${route}/commits?afterSequence=0`)).data.value);assert.equal(first.commits.length,128);assert.ok(first.throughSequence<first.headRevision.sequence);
  const second=decodeCommitPage((await request(`${route}/commits?afterSequence=${first.throughSequence}`)).data.value);assert.equal(second.commits[0].receipt.revision.sequence,129);assert.equal(second.throughSequence,second.headRevision.sequence);
  const rows=(await admin.query('SELECT sequence::int FROM source_commits WHERE workspace_id=$1 ORDER BY sequence',[scope.workspaceId])).rows;assert.deepEqual(rows.map(row=>row.sequence),Array.from({length:rows.length},(_,i)=>i+1));await projected();
});
test('expired sessions close existing readers and forged projector identities cannot acknowledge',async()=>{
  const stream=await sse(vera),connection=await socket(vera),closed=new Promise(resolve=>connection.ws.once('close',resolve));
  await admin.query("UPDATE source_sessions SET expires_at=now()-interval '1 second' WHERE user_id='user_vera'");assert.ok((await stream.next('source-error')).includes('forbidden'));await within(closed,'expired Hocus connection close');assert.equal((await request(`${route}/snapshot`,{cookie:vera})).status,401);await stream.close();
  const snap=await snapshot();await assert.rejects(server.authority.acknowledgeProjection('forged',scope,snap.revision,snap.manifestHash),{code:'forbidden'});
  await assert.rejects(server.authority.acknowledgeProjection(server.authority.projectorId,scope,snap.revision,'0'.repeat(64)),{code:'invalid_source_update'});
});
test('graceful restart restores durable state, resets projection authority, and keeps original receipts',async()=>{
  const prior=await snapshot(),oldProjector=server.authority.projectorId;await server.close();
  server=new SourceServer(config,async(point,metadata)=>{if(armed?.point===point&&armed.operationId===metadata.operationId){armed.reached();await armed.blocked;}});
  const gate=pause('projection.before_ack',undefined),starting=server.start();await gate.arrived;
  const row=(await admin.query('SELECT projector_id,projection_ack FROM source_workspaces WHERE workspace_id=$1',[scope.workspaceId])).rows[0];assert.notEqual(row.projector_id,oldProjector);assert.equal(row.projection_ack,null);gate.release();await starting;base=`http://127.0.0.1:${server.server.address.port}`;
  const restored=await snapshot();assert.equal(restored.manifestHash,prior.manifestHash);assert.deepEqual(restored.revision,prior.revision);
  const retry=await append(retryAfterRestart.operations,{operationId:retryAfterRestart.operationId});assert.deepEqual(retry.data.value,retryAfterRestart.receipt);
  await assert.rejects(server.authority.acknowledgeProjection(oldProjector,scope,prior.revision,prior.manifestHash),{code:'forbidden'});
  assert.deepEqual(await counts(),{commits:prior.revision.sequence,outbox:prior.revision.sequence,head:prior.revision.sequence});
});
test('a real near-cap commit remains replayable after later head growth',async()=>{
  const before=(await snapshot()).revision.sequence,blob=await upload(new Uint8Array(6*1024**2-4096).fill(120));
  const created=await append([{kind:'create',fileId:'near-cap',path:'near-cap.txt',blob:blob.blob,encoding:'utf8',eol:'lf',executable:false}]);assert.equal(created.status,200);
  assert.equal((await append([{kind:'edit',fileIds:['file-main'],update:new Uint8Array([0,0])}])).status,200);
  const result=await request(`${route}/commits?afterSequence=${before}`);assert.equal(result.status,200);assert.ok(Buffer.byteLength(JSON.stringify(result.data))<=LIMITS.pageBytes);const page=decodeCommitPage(result.data.value);assert.equal(page.commits[0].receipt.operationId,created.data.value.operationId);await projected();
});
