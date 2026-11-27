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
for(const closed of [false,true]) {
 const session=new SourceWorkspaceSession(new SourcePublication());
 for(const doc of[session.doc,session.committed]) { Y.applyUpdate(doc,encodedBase);for(const f of previous.files)if(f.encoding==='utf8')getFileText(doc,f.id); }
 session.context={scope:commit.receipt.revision.scope,userId:'local-fixture',role:'owner',membershipVersion:1};session.files=new Map(previous.files.map(f=>[f.id,f]));session.initialized=true;session.online=false;session.sequence=20;session.revision=previous.receipt.revision;session.observeRevision(session.revision);session.heads.set(20,{revision:session.revision,manifestHash:previous.manifestHash});
 let released=0;
 const native={beginCanvasSourceUpdate(){return()=>{};},getValue(){return session.getText(fileId).toString();}};
 const model={textEditorModel:native,dirty:false,dispose(){if(binding.disposed)return;binding.disposed=true;attachment.dispose();}};
 const binding={fileId,model,disposed:false,selectionState(){return[];},install(){this.refreshDirty();},refreshDirty(){model.dirty=session.dirty(fileId);}};
 const attachment=session.attach(binding);
 const widget={editor:{document:model},dispose(){}};
 const models={canvasReserveModels(){return{async ready(){},release(){released++;}};}};
 new SourceLifecycle(session,models,{all:[widget]},[],{error:forbidden});
 const local=session.localText(fileId,[{start:0,end:0,text:'closed-draft-local\n'}]);
 const expected=session.getText(fileId).toString();
 if(closed)model.dispose();
 let result={name:closed?'pending edit with closed binding':'pending edit with live binding',bindingClosed:closed};
 try {
  const exportedBefore=session.exportDraft().rendered[fileId];
  await session.applyCommit(commit);
  const afterCommit={draft:Boolean(session.draft),pending:session.pending.map(r=>r.request.operationId),exportedDeletedText:session.exportDraft().rendered[fileId]??null,yText:session.getText(fileId).toString(),bindings:session.bindings.get(fileId)?.size??0};
  // Invoke the actual recovery method with a controlled stale-source rejection.
  // No transport or service result is claimed by this companion control.
  session.quarantine(new SourceProtocolError('Controlled stale-source rejection for pending edit after peer deletion','stale_source'),local);
  result.observation={exportedBefore,expected,afterCommit,afterRecovery:{draft:Boolean(session.draft),exportedDeletedText:session.exportDraft().rendered[fileId]??null,retainedOperations:session.draft?.operations.map(r=>r.operationId)??[],bindings:session.bindings.get(fileId)?.size??0},released};
  assert.equal(session.draft?.rendered[fileId],expected,'Pending edit recovery must retain rendered text after the binding is removed');
  assert.ok(session.draft.operations.some(r=>r.operationId===local.request.operationId));
  result.result='passed';
 } catch(error) {result.result='failed';result.error={name:error.name,message:error.message};}
 finally{await session.persistTail;session.dispose();}
 results.push(result);
}
const report={schemaVersion:1,snapshotRoot:root,boundary:'Exact lifecycle/session/publication/Yjs with Q captured committed deletion. Controlled native binding removal and explicit invocation of actual quarantine with stale_source; no native tab-close, browser reopen, network, database, or service-rejection reachability claim.',sourceCommit:'7c89215953d5d7da3f8beecf8d19faf4cfa3e39e',capturedOperationId:commit.receipt.operationId,passed:results.filter(r=>r.result==='passed').length,failed:results.filter(r=>r.result==='failed').length,results};
await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({output,passed:report.passed,failed:report.failed,results}));process.exitCode=report.failed?1:0;
