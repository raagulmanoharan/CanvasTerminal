import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const base='/tmp/canvas-arch02-bug048-review/before';
const {Y,decodeSnapshot,decodeSubmission}=await import(pathToFileURL(base+'/node_modules/@canvas/source-runtime/index.js').href);
const {loadDoc,applyTextUpdate}=await import(pathToFileURL(base+'/services/source/src/candidate.js').href);
const requestPath='/tmp/canvas-arch02-BUG048-reproduction/request-0.json',snapshotPath='/tmp/canvas-arch02-a3813c5-source-state/snapshot-wire.json',responsePath='/tmp/canvas-arch02-BUG048-reproduction/response-0.json';
const hashes={};async function json(path){const b=await readFile(path);hashes[path]=createHash('sha256').update(b).digest('hex');return JSON.parse(b);}
const request=decodeSubmission(await json(requestPath)),snapshot=decodeSnapshot((await json(snapshotPath)).value),response=await json(responsePath);
assert.equal(request.operationId,'op-f75e36e8-6674-4f87-beba-ee5efbe749d8');assert.equal(snapshot.revision.sequence,11);assert.equal(request.operations.length,1);
const doc=loadDoc(snapshot.update),op=request.operations[0],decoded=Y.decodeUpdate(op.update),deletionTargets=[];
for(const [client,intervals]of decoded.ds.clients)for(const {clock,len}of intervals){let at=clock;while(at<clock+len){const item=Y.getItem(doc.store,Y.createID(client,at));deletionTargets.push({client,clock:at,length:Math.min(clock+len,item.id.clock+item.length)-at,root:[...doc.share].find(([,type])=>type===item.parent)?.[0]??null,parentSub:item.parentSub,content:item.content?.constructor.name,alreadyDeleted:item.deleted});at=Math.min(clock+len,item.id.clock+item.length);}}
let rejection;try{applyTextUpdate(doc,op);}catch(error){rejection={code:error.code,message:error.message};}finally{doc.destroy();}
assert.deepEqual(rejection,{code:response.error.code,message:response.error.message});
assert.ok(deletionTargets.some(x=>x.root==='manifest'&&x.content==='ContentAny'&&x.alreadyDeleted));
const report={schemaVersion:1,reviewer:'/root/architecture_review',reviewedCommit:'a3813c53a80096cf5e3636afb21b2eb9fc6dd49d',boundary:'Offline replay of Q separately captured native reproduction with exact source admission code and pinned Yjs; no new browser/service/database requests. This is not the unavailable original op-65bbb request.',operationId:request.operationId,baseRevision:snapshot.revision,hashes,structs:decoded.structs.map(s=>({type:s.constructor.name,content:s.content?.constructor.name,parent:s.parent,parentSub:s.parentSub})),deletionTargets,rejection,matchedActualServerRejection:true};
const output='/tmp/canvas-arch02-bug048-review/captured-wire-before.json';await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({output,structs:report.structs.length,deletions:deletionTargets.length,metadataDeletions:deletionTargets.filter(x=>x.root==='manifest').length,matchedActualServerRejection:true}));
