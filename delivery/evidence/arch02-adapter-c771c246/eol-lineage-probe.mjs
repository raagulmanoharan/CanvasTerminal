import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Y, SourceProtocolError } from '/workspace/canvas-ide-theia-collaboration/apps/theia/node_modules/@canvas/source-runtime/index.js';
const sourcePath=process.argv[2]??'/tmp/canvas-arch02-adapter-draft-review/observed-src/packages/theia-source/src/browser/history.js';
const output=process.argv[3]??'/tmp/canvas-arch02-adapter-draft-review/eol-lineage-before.json';
const source=await readFile(sourcePath,'utf8');
const History=new Function('Y','SourceProtocolError',source.slice(source.indexOf('export class FileHistory')).replace('export class FileHistory','return class FileHistory'))(Y,SourceProtocolError);
const doc=new Y.Doc({gc:false}),type=doc.getText('file:f');
let file={id:'f',encoding:'utf8',version:1,eol:'lf',eolRevision:'R0'},sequence=0,history;
const events=[];
const session={files:new Map([['f',file]]),localOrigin:{kind:'local'},bindings:new Map(),getText:()=>type,flush:async()=>{},assertWritable(){},
 async setEol(fileId,eol,guard,owned){
  if(guard!==file.eolRevision)throw new SourceProtocolError('EOL revision changed','stale_source');
  const revision=`R${++sequence}`,operationId=`own-${revision}`;owned(operationId);
  const before=file;file={...file,version:file.version+1,eol,eolRevision:revision};this.files.set('f',file);
  const receipt={operationId,revision:{id:revision,sequence},durability:'committed'};
  history.observeCommit(receipt,before,file);events.push({kind:'own-commit',revision,eol,guard});
  // Real setEol awaits reconciliation before returning. Simulate a foreign
  // same-value EOL commit in that replay, after R1 and before its continuation.
  if(revision==='R1'){
   const peerBefore=file;file={...file,version:file.version+1,eol:'crlf',eolRevision:`R${++sequence}`};this.files.set('f',file);
   history.observeCommit({operationId:'peer-R2',revision:{id:'R2',sequence:2}},peerBefore,file);events.push({kind:'peer-commit',revision:'R2',eol:'crlf'});
  }
  return receipt;
 }};
history=new History(session,'f');
await history.changeEol('crlf');events.push({kind:'after-own-R1-continuation',fileEolRevision:file.eolRevision,lineage:history.lineage});
await history.changeEol('lf');await history.perform('undo');
let blocked=false,error=null;
try{await history.perform('undo');}catch(value){blocked=value.code==='stale_source';error={code:value.code,message:value.message};}
const result={scope:'Exact FileHistory class evaluated with real pinned Yjs UndoManager and an isolated deterministic receipt/replay fixture; no server/browser',sourcePath,sourceSha256:createHash('sha256').update(source).digest('hex'),expected:'Undo R1 stays blocked after foreign same-value R2 even after local R3 and undo R3',blocked,final:{eol:file.eol,eolRevision:file.eolRevision,lineage:history.lineage},events,error};
await writeFile(output,JSON.stringify(result,null,2)+'\n');history.dispose();doc.destroy();
console.log(JSON.stringify({output,blocked,sourceSha256:result.sourceSha256,final:result.final}));
assert.equal(blocked,true,'Foreign R2 lineage was overwritten, allowing undo R1 across peer intent');
