import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Y,decodeSnapshot,decodeSubmission,getFileText,createSourceDoc,canonicalJson} from '/workspace/canvas-ide-source-authority/services/source/node_modules/@canvas/source-runtime/index.js';
import {loadDoc,applyTextUpdate} from '/workspace/canvas-ide-source-authority/services/source/src/candidate.js';

const paths={snapshot:'/tmp/canvas-arch02-a3813c5-source-state/snapshot-wire.json',request:'/tmp/canvas-arch02-BUG048-reproduction/request-0.json',response:'/tmp/canvas-arch02-BUG048-reproduction/response-0.json',native:'/tmp/canvas-arch02-a3813c5-run2/failure-alice-native.json'};
const input={};const hashes={};
for(const [key,path]of Object.entries(paths)){const bytes=await readFile(path);input[key]=JSON.parse(bytes);hashes[key]={path,sha256:createHash('sha256').update(bytes).digest('hex')};}
const snapshot=decodeSnapshot(input.snapshot.value),submission=decodeSubmission(input.request),operation=submission.operations[0];
assert.equal(snapshot.revision.sequence,11);assert.equal(operation.kind,'edit');assert.deepEqual(operation.fileIds,['fixture-3']);
const base=loadDoc(snapshot.update),decoded=Y.decodeUpdate(operation.update),roots=new Map([...base.share].map(([name,type])=>[type,name]));
const deleted=[];
for(const [client,intervals]of decoded.ds.clients)for(const range of intervals){let clock=range.clock;while(clock<range.clock+range.len){const item=Y.getItem(base.store,Y.createID(client,clock));deleted.push({client,clock,end:Math.min(range.clock+range.len,item.id.clock+item.length),alreadyDeleted:item.deleted,root:roots.get(item.parent)??'nested',parentSub:item.parentSub,content:item.content.constructor.name});clock=item.id.clock+item.length;}}
const classify=update=>{const doc=loadDoc(snapshot.update);try{applyTextUpdate(doc,{kind:'edit',fileIds:['fixture-3'],update});return {accepted:true};}catch(error){return{accepted:false,code:error.code,message:error.message};}finally{doc.destroy();}};
const actual=classify(operation.update);assert.equal(actual.accepted,false);assert.equal(actual.code,input.response.error.code);assert.equal(actual.message,input.response.error.message);
assert.ok(decoded.structs.length>0);assert.ok(decoded.structs.every(item=>item.content instanceof Y.ContentString));
const forbidden=deleted.filter(item=>item.root==='manifest'||item.root==='tombstones');assert.ok(forbidden.length>0);assert.ok(forbidden.every(item=>item.alreadyDeleted));

// Separate constructed valid control. It uses the seven captured native edits
// from the original forced-error formatter response against the same head.
// This is not a reconstruction claim for the original missing request bytes.
const edits=input.native.proofControls.entries[0].payload.edits;assert.equal(edits.length,7);
const stage=loadDoc(snapshot.update),text=getFileText(stage,'fixture-3'),before=text.toString();
const lines=before.split('\n');const offset=(line,column)=>lines.slice(0,line-1).reduce((n,value)=>n+value.length+1,0)+column-1;
const changes=edits.map(edit=>({start:offset(edit.range.startLineNumber,edit.range.startColumn),end:offset(edit.range.endLineNumber,edit.range.endColumn),text:edit.text})).sort((a,b)=>b.start-a.start);
let scoped;stage.on('update',(update,origin)=>{if(origin==='diagnostic-staged-semantic')scoped=update;});
stage.transact(()=>{for(const change of changes){text.delete(change.start,change.end-change.start);text.insert(change.start,change.text);}},'diagnostic-staged-semantic');
assert.ok(scoped);const valid=classify(scoped);assert.equal(valid.accepted,true);
const rawApplied=loadDoc(snapshot.update);Y.applyUpdate(rawApplied,operation.update);
assert.equal(text.toString(),getFileText(rawApplied,'fixture-3').toString());
assert.equal(canonicalJson([...base.getMap('manifest')]),canonicalJson([...rawApplied.getMap('manifest')]));
const noOpHistory=Y.encodeStateAsUpdate(base,Y.encodeStateVector(base)),noOpClass=classify(noOpHistory);assert.equal(noOpClass.accepted,false);
const empty=createSourceDoc(),emptyUpdate=Y.encodeStateAsUpdate(empty),emptyClass=classify(emptyUpdate);assert.equal(emptyClass.accepted,true);
const report={bug:'BUG-048',sourceRevision:'a3813c53a80096cf5e3636afb21b2eb9fc6dd49d',serviceSource:'identical services/source and packages/source-runtime trees at local39a22f5 and exacta3813c5 (git diff empty)',mode:'offline exact newly captured native-wire assessment; no fixture/database/browser operations',originalMissingOperation:'op-65bbb61d-c44d-4daa-a69f-c90fc53d6325',assessedCapturedOperation:submission.operationId,head:snapshot.revision,hashes,actualRequest:{updateBytes:operation.update.length,newStructs:decoded.structs.length,newStructContents:[...new Set(decoded.structs.map(item=>item.content.constructor.name))],deleteSet:deleted,result:actual},provenance:{allForbiddenDeletionItemsAlreadyDeleted:true,forbiddenDeletionItems:forbidden.length,visibleManifestUnchanged:true},constructedTransactionLocalControl:{edits:edits.length,updateBytes:scoped.length,deleteSetRanges:[...Y.decodeUpdate(scoped).ds.clients.values()].flat().length,accepted:true,resultingTextMatchesActualWire:true,limitation:'Constructed from separately retained native edits; not the actual replacement adapter or original missing wire.'},noOpFallback:{stateVectorEncodingBytes:noOpHistory.length,result:noOpClass,emptyDocumentEncodingBytes:emptyUpdate.length,emptyResult:emptyClass},conclusion:'Encoder includes cumulative historical DeleteSet. Strict source admission correctly rejects structural metadata deletion references. No service/shared contract admission broadening is indicated; repair bulk encoder and no-op capture fallback in adapter.',architectureAccepted:false};
await writeFile('/tmp/canvas-arch02-bug048-f/report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({operationId:submission.operationId,newStructs:decoded.structs.length,forbiddenAlreadyDeleted:forbidden.length,actual,transactionLocalControl:valid,noOpFallback:noOpClass,serviceRepairIndicated:false}));
