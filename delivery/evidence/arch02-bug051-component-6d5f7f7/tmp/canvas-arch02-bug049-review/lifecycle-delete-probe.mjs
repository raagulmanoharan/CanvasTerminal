import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),output=resolve(process.argv[3]);
const moduleAt=p=>import(pathToFileURL(root+'/'+p).href);
const {Y,createSourceDoc,getFileText,decodeCommitPage,decodeSubmission,SourceProtocolError}=await moduleAt('node_modules/@canvas/source-runtime/index.js');
const {SourceWorkspaceSession}=await moduleAt('packages/theia-source/src/browser/session.js');
const {SourcePublication}=await moduleAt('packages/theia-source/src/browser/publication.js');
const require=createRequire(pathToFileURL(root+'/package.json'));const URI=require('@theia/core/lib/common/uri').default;
const lifecycleSource=await readFile(root+'/packages/theia-source/src/browser/lifecycle.js','utf8');
const classBody=lifecycleSource.slice(lifecycleSource.indexOf('export class SourceLifecycle')).replace('export class SourceLifecycle','return class SourceLifecycle');
const forbidden=()=>{throw Error('Unexpected rename/render path in deletion probe');};
const SourceLifecycle=Function('URI','Y','monaco','renderText','SourceProtocolError','sourceResource','SourceEditorModel','SourceBinding','lfPosition',classBody)(URI,Y,{},forbidden,SourceProtocolError,forbidden,forbidden,forbidden,forbidden);
const page=decodeCommitPage(JSON.parse(await readFile('/tmp/canvas-arch02-366910d-source-state/commit-page-0.json','utf8')).value);
const request=decodeSubmission(JSON.parse(await readFile('/tmp/canvas-arch02-366910d-normal/source-append-request-19.json','utf8')));
const commit=page.commits.at(-1),previous=page.commits.at(-2),fileId=request.operations.find(op=>op.kind==='delete').fileId;
assert.equal(commit.receipt.revision.sequence,21);assert.equal(commit.receipt.operationId,request.operationId);
const base=createSourceDoc();for(const c of page.commits.slice(0,-1))Y.applyUpdate(base,c.update);
for(const file of previous.files)if(file.encoding==='utf8')getFileText(base,file.id);
const encodedBase=Y.encodeStateAsUpdate(base);base.destroy();
const results=[];
for(const spec of [
 {name:'own committed delete retires its record and removes native model',own:true,expectedDraft:false},
 {name:'peer delete without local work removes native model',own:false,expectedDraft:false},
 {name:'peer delete retains preexisting uncommitted local text',own:false,local:'before',expectedDraft:true},
 {name:'own delete retains separate later local text',own:true,local:'before',expectedDraft:true},
 {name:'peer delete retains local text added after lifecycle preparation',own:false,local:'afterPrepare',expectedDraft:true},
 {name:'own delete retains local text added during reservation wait',own:true,local:'duringReservation',expectedDraft:true},
]){
 const session=new SourceWorkspaceSession(new SourcePublication());
 for(const doc of[session.doc,session.committed]){Y.applyUpdate(doc,encodedBase);for(const f of previous.files)if(f.encoding==='utf8')getFileText(doc,f.id);}
 session.context={scope:commit.receipt.revision.scope,userId:'local-fixture',role:'owner',membershipVersion:1};session.files=new Map(previous.files.map(f=>[f.id,f]));session.initialized=true;session.online=false;session.sequence=20;session.revision=previous.receipt.revision;session.observeRevision(session.revision);session.heads.set(20,{revision:session.revision,manifestHash:previous.manifestHash});
 let removed=0,widgetRemoved=0,released=0,localOperation;
 const native={beginCanvasSourceUpdate(){return()=>{};},getValue(){return session.getText(fileId).toString();}};
 const model={textEditorModel:native,dirty:false,dispose(){if(binding.disposed)return;removed++;binding.disposed=true;attachment.dispose();}};
 const binding={fileId,model,disposed:false,selectionState(){return[];},install(){this.refreshDirty();},refreshDirty(){model.dirty=session.dirty(fileId);}};
 const attachment=session.attach(binding);
 const widget={editor:{document:model},dispose(){widgetRemoved++;}};
 if(spec.own){const r=session.record(request);r.status='sending';session.pending.push(r);}
 const addLocal=()=>{localOperation=session.localText(fileId,[{start:0,end:0,text:'uncommitted-local\n'}]).request.operationId;};
 if(spec.local==='before')addLocal();
 const models={canvasReserveModels(){return{async ready(){if(spec.local==='duringReservation')addLocal();},release(){released++;}};}};
 new SourceLifecycle(session,models,{all:[widget]},[],{error:forbidden});
 if(spec.local==='afterPrepare'){const prepare=session.prepareLifecycle;session.prepareLifecycle=async(...args)=>{const install=await prepare(...args);addLocal();return install;};}
 let result={name:spec.name};
 try{
  await session.applyCommit(commit);
  result.observation={sequence:session.sequence,draft:Boolean(session.draft),pending:session.pending.map(p=>p.request.operationId),retainedOperations:session.draft?.operations.map(p=>p.operationId)??[],retainedDeletedText:session.draft?.rendered[fileId]??null,removed,widgetRemoved,released,ownReceiptObserved:session.receipts.has(request.operationId)};
  assert.equal(Boolean(session.draft),spec.expectedDraft,'draft decision must use still-uncommitted local work at installation');
  assert.equal(removed,spec.expectedDraft?0:1,'committed clean deletion must remove model');assert.equal(widgetRemoved,spec.expectedDraft?0:1);assert.equal(released,1);assert.equal(session.sequence,21);
  if(spec.expectedDraft){assert.ok(session.draft.rendered[fileId].startsWith('uncommitted-local\n'));assert.ok(session.draft.operations.some(op=>op.operationId===localOperation));assert.ok(!session.draft.operations.some(op=>op.operationId===request.operationId));}
  result.result='passed';
 }catch(error){result.result='failed';result.error={name:error.name,message:error.message,code:error.code};}
 finally{await session.persistTail;session.dispose();}
 results.push(result);
}
const report={schemaVersion:1,snapshotRoot:root,boundary:'Exact evaluated SourceLifecycle class body (constructor/prepare/remove), actual SourceWorkspaceSession.applyCommit/publication/history and pinned Yjs over Q captured commit history/request. Native model/widget/reservation interfaces are controlled fixtures; rename install is forbidden in this probe. No browser/HTTP/DB operations or callback atomicity claim.',capturedOperationId:request.operationId,passed:results.filter(r=>r.result==='passed').length,failed:results.filter(r=>r.result==='failed').length,results};
await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({output,passed:report.passed,failed:report.failed,failures:results.filter(r=>r.result==='failed').map(r=>({name:r.name,error:r.error}))}));process.exitCode=report.failed?1:0;
