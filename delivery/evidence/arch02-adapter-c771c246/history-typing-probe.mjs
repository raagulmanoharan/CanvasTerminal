import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Y, SourceProtocolError } from '/workspace/canvas-ide-theia-collaboration/apps/theia/node_modules/@canvas/source-runtime/index.js';
const sourcePath=process.argv[2]??'/tmp/canvas-arch02-adapter-draft-review/observed-src/packages/theia-source/src/browser/history.js';
const output=process.argv[3]??'/tmp/canvas-arch02-adapter-draft-review/history-typing-before.json';
const source=await readFile(sourcePath,'utf8');
const History=new Function('Y','SourceProtocolError',source.slice(source.indexOf('export class FileHistory')).replace('export class FileHistory','return class FileHistory'))(Y,SourceProtocolError);
async function scenario(phase){
 const doc=new Y.Doc({gc:false}),type=doc.getText('file:f');type.insert(0,'base');
 let file={id:'f',encoding:'utf8',version:1,eol:'lf',eolRevision:'R0'},n=0,history,armed=false,release,arrive;
 const gate=new Promise(r=>release=r),arrived=new Promise(r=>arrive=r);
 const session={files:new Map([['f',file]]),localOrigin:{kind:'local'},bindings:new Map(),publication:{install(_id,_models,action){action();}},getText:()=>type,assertWritable(){},
  async flush(){if(armed&&phase==='before-dispatch'){armed=false;arrive();await gate;}},
  async setEol(_fileId,eol,guard,owned){
   if(guard!==file.eolRevision)throw new SourceProtocolError('EOL revision changed','stale_source');
   const id=`R${++n}`,operationId=`own-${id}`;owned(operationId);const before=file;file={...file,version:file.version+1,eol,eolRevision:id};this.files.set('f',file);
   const receipt={operationId,revision:{id,sequence:n},durability:'committed'};history.observeCommit(receipt,before,file);
   if(armed&&phase==='after-commit-before-continuation'){armed=false;arrive();await gate;}
   return receipt;
  },
  capture(_ids,origin,mutate){let update;const capture=b=>update=b;doc.on('update',capture);try{doc.transact(mutate,origin);}finally{doc.off('update',capture);}return update??new Uint8Array([0,0]);},
  enqueue(){const operationId=`text-${++n}`;return{request:{operationId},promise:Promise.resolve({operationId,revision:{id:`R${n}`,sequence:n},durability:'committed'})};}
 };
 history=new History(session,'f');await history.changeEol('crlf');armed=true;
 let firstError;const pending=history.perform('undo').catch(e=>{firstError={code:e.code,message:e.message};});
 await arrived;doc.transact(()=>type.insert(0,'B-'),session.localOrigin);release();await pending;
 const afterFirst={undoKinds:history.undo.map(e=>e.kind),redoKinds:history.redo.map(e=>e.kind),eol:file.eol,text:type.toString(),firstError};
 let nextError;try{await history.perform('undo');}catch(e){nextError={code:e.code,message:e.message};}
 const preservedNewerText=afterFirst.undoKinds.at(-1)==='text';
 const nextUndoReachedNewText=type.toString()==='base';
 const result={phase,afterFirst,preservedNewerText,nextUndoReachedNewText,nextError,finalText:type.toString()};history.dispose();doc.destroy();return result;
}
const observations=[await scenario('before-dispatch'),await scenario('after-commit-before-continuation')];
const result={scope:'Exact FileHistory with real pinned Yjs UndoManager and deterministic await gates; no browser/server',sourcePath,sourceSha256:createHash('sha256').update(source).digest('hex'),observations};
await writeFile(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({output,observations}));
assert.ok(observations.every(x=>x.preservedNewerText&&x.nextUndoReachedNewText),'Awaited history action removed newer typing instead of its exact selected entry');
