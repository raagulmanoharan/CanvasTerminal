import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const snapshot=resolve(process.argv[2]), output=resolve(process.argv[3]);
const moduleAt=relative=>import(pathToFileURL(join(snapshot,relative)).href);
const runtime=await moduleAt('node_modules/@canvas/source-runtime/index.js');
const {Y,createSourceDoc,getFileText,ROOT_MANIFEST}=runtime;
const {SourceBulkAdapter}=await moduleAt('packages/theia-source/src/browser/bulk.js');
const {applyTextUpdate,loadDoc}=await moduleAt('services/source/src/candidate.js');
const {ResourceTextEdit}=await moduleAt('node_modules/@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js');
const {URI}=await moduleAt('node_modules/@theia/monaco-editor-core/esm/vs/base/common/uri.js');
const results=[];
const yjsVersion=JSON.parse(await readFile(join(snapshot,'node_modules/yjs/package.json'),'utf8')).version;
assert.equal(yjsVersion,'13.6.33');
function fixture(history){
 const doc=createSourceDoc();doc.clientID=7001;
 const files=[];
 for(const [id,path,text]of[['f','a.ts','const x=1;\n'],['g','b.ts','const y=2;\n']]){
  const f={id,path,version:1,blob:'a'.repeat(64),bytes:Buffer.byteLength(text),encoding:'utf8',executable:false,eol:'lf',utf8Bom:false,eolRevision:'r1'};
  doc.getMap(ROOT_MANIFEST).set(id,f);getFileText(doc,id).insert(0,text);files.push(f);
 }
 if(history){const f={...files[0],version:2};doc.getMap(ROOT_MANIFEST).set(f.id,f);files[0]=f;}
 return {doc,files:new Map(files.map(f=>[f.id,f]))};
}
function summarize(update,base){
 const decoded=Y.decodeUpdate(update), deletions=[];
 for(const [client,intervals]of decoded.ds.clients)for(const interval of intervals){
  let clock=interval.clock;const end=clock+interval.len;
  while(clock<end){
   const item=Y.getItem(base.store,Y.createID(client,clock));
   const root=[...base.share].find(([,t])=>t===item.parent)?.[0]??null;
   deletions.push({client,clock,length:Math.min(end,item.id.clock+item.length)-clock,root,content:item.content?.constructor.name,parentSub:item.parentSub});
   clock=Math.min(end,item.id.clock+item.length);
  }
 }
 return {structs:decoded.structs.map(s=>({type:s.constructor.name,content:s.content?.constructor.name,parent:s.parent,parentSub:s.parentSub})),deletions};
}
async function check(name,fn){let observation={};try{await fn(observation);results.push({name,result:'passed',observation});}catch(e){results.push({name,result:'failed',error:{name:e.name,code:e.code,message:e.message},observation});}}
for(const history of[false,true])await check(`actual bulk whitespace edit after metadata history=${history}`,async observation=>{
 const f=fixture(history);const authority=loadDoc(Y.encodeStateAsUpdate(f.doc));let operation;
 const session={doc:f.doc,files:f.files,enabled:true,isVariant:()=>false,assertWritable(){},async flush(){},async upload(){throw Error('Unexpected blob upload');},async semantic(operations){assert.equal(operations.length,1);operation=operations[0];observation.wire=summarize(operation.update,authority);applyTextUpdate(authority,operation);}};
 try{
  const adapter=new SourceBulkAdapter(session);
  await adapter.apply([new ResourceTextEdit(URI.file('/workspace/repo/a.ts'),{range:{startLineNumber:1,startColumn:8,endLineNumber:1,endColumn:8},text:' '})]);
  assert.equal(getFileText(authority,'f').toString(),'const x =1;\n');
  assert.equal(authority.getMap(ROOT_MANIFEST).get('f').version,history?2:1);
  assert.equal(getFileText(authority,'g').toString(),'const y=2;\n');
 }finally{f.doc.destroy();authority.destroy();}
});
await check('transaction-local whitespace update accepts the same historical base',async observation=>{
 const f=fixture(true),client=loadDoc(Y.encodeStateAsUpdate(f.doc)),authority=loadDoc(Y.encodeStateAsUpdate(f.doc));let update;
 try{client.once('update',u=>update=u);client.transact(()=>getFileText(client,'f').insert(7,' '),'local-whitespace');observation.wire=summarize(update,authority);applyTextUpdate(authority,{fileIds:['f'],update});assert.equal(getFileText(authority,'f').toString(),'const x =1;\n');}finally{f.doc.destroy();client.destroy();authority.destroy();}
});
for(const[name,mutate]of[
 ['same-value manifest metadata',d=>d.getMap(ROOT_MANIFEST).set('f',{...d.getMap(ROOT_MANIFEST).get('f')})],
 ['hidden deleted rogue root',d=>{const t=d.getText('file:rogue');t.insert(0,'hidden');t.delete(0,6);}],
 ['rich text format',d=>getFileText(d,'f').format(0,1,{bold:true})],
 ['undeclared file deletion',d=>getFileText(d,'g').delete(0,1)],
])await check(`strict guard rejects ${name}`,async observation=>{
 const f=fixture(true),client=loadDoc(Y.encodeStateAsUpdate(f.doc)),authority=loadDoc(Y.encodeStateAsUpdate(f.doc));let update;
 try{client.once('update',u=>update=u);client.transact(()=>mutate(client),'malicious-control');assert.throws(()=>applyTextUpdate(authority,{fileIds:['f'],update}),e=>{observation.error={code:e.code,message:e.message};return e.code==='invalid_source_update';});}finally{f.doc.destroy();client.destroy();authority.destroy();}
});
const report={schemaVersion:1,scenario:'BUG-048 local exact-class encoder/admission probe',snapshot,yjsVersion,boundary:'Actual SourceBulkAdapter.apply and source applyTextUpdate with pinned Yjs/ResourceTextEdit/URI; controlled local session and in-memory document fixtures. Not exact captured browser wire, HTTP, PostgreSQL, Docker or a native browser reproduction.',results,passed:results.filter(r=>r.result==='passed').length,failed:results.filter(r=>r.result==='failed').length};
await writeFile(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({output,passed:report.passed,failed:report.failed,failures:results.filter(r=>r.result==='failed').map(({name,error})=>({name,error}))}));
process.exitCode=report.failed?1:0;
