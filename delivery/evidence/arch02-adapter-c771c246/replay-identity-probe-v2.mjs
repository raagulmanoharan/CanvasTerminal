import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import * as shared from '/workspace/canvas-ide-theia-collaboration/apps/theia/node_modules/@canvas/source-runtime/index.js';
const sourcePath=process.argv[2]??'/tmp/canvas-arch02-adapter-draft-review/observed-src/packages/theia-source/src/browser/session.js';
const output=process.argv[3]??'/tmp/canvas-arch02-adapter-draft-review/replay-identity-before.json';
const source=await readFile(sourcePath,'utf8');
const Session=new Function(...Object.keys(shared),source.slice(source.includes('const sameRevision =') ? source.indexOf('const sameRevision =') : source.indexOf('export class SourceWorkspaceSession')).replace('export class SourceWorkspaceSession','return class SourceWorkspaceSession'))(...Object.values(shared));
const scope={tenantId:'t',roomId:'r',workspaceId:'w'},revision={id:'known-rev',scope,sequence:1,writerEpoch:1};
const expectedHash=await shared.manifestHash(scope,[]);
const make=()=>{const session=Object.assign(Object.create(Session.prototype),{context:{scope},base:'/source',revision,sequence:1,known:new Map(),buffered:new Map(),receipts:new Map(),files:new Map(),reconcileTail:Promise.resolve(),online:false,heads:new Map(),revisionIdentities:new Map(),revisionSequences:new Map(),observedOperations:new Map(),revisionOperations:new Map(),observedSignatures:new Map()}); if(session.observeRevision)session.observeRevision(revision); session.heads.set(1,{revision,manifestHash:expectedHash});return session;};
const page=head=>({schemaVersion:2,scope,afterSequence:1,throughSequence:1,headRevision:head,commits:[]});
const observations=[];
for(const [name,head] of [['different-empty-page-head-id',{...revision,id:'conflict-rev'}],['different-empty-page-head-epoch',{...revision,writerEpoch:2}]]){
 const session=make();session.request=async(_path,decode)=>decode(page(head));let rejected=false,error;
 try{await session.reconcile();}catch(e){rejected=true;error=e.message;}
 observations.push({name,rejected,error,online:session.online});
}
for(const [name,rev,manifestHash]of [['conflicting-snapshot-head-feed-id',{...revision,id:'conflict-rev'},expectedHash],['conflicting-snapshot-head-feed-manifest',revision,'f'.repeat(64)]]){
 const session=make();const commit={schemaVersion:2,receipt:{operationId:'peer-op',revision:rev,durability:'committed'},update:new Uint8Array([0,0]),files:[],manifestHash};let rejected=false,error;
 try{await session.applyCommit(shared.decodeCommit(shared.encodeCommit(commit)));}catch(e){rejected=true;error=e.message;}
 observations.push({name,rejected,error});
}
const control=make();control.request=async(_path,decode)=>decode(page(revision));await control.reconcile();assert.equal(control.online,true);
const result={scope:'Exact session-class methods with real shared v2 decoder and deterministic response fixtures; no browser/server',sourcePath,sourceSha256:createHash('sha256').update(source).digest('hex'),knownSnapshot:{revision,manifestHash:expectedHash},observations,validSameHeadControl:true};
await writeFile(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({output,observations}));
assert.ok(observations.every(item=>item.rejected),'Known source identity conflicts must be rejected across messages');
