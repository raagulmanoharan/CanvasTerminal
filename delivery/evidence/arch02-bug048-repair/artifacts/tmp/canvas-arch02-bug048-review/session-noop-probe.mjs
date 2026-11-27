import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]),output=resolve(process.argv[3]);
const {SourceWorkspaceSession}=await import(pathToFileURL(root+'/packages/theia-source/src/browser/session.js').href);
const {Y,createSourceDoc,getFileText}=await import(pathToFileURL(root+'/node_modules/@canvas/source-runtime/index.js').href);
const doc=createSourceDoc(),session=Object.create(SourceWorkspaceSession.prototype),origin={kind:'independent-noop'};
session.doc=doc;
const file={id:'f',path:'f.ts',version:1,encoding:'utf8',eol:'lf',eolRevision:'r1',utf8Bom:false};
doc.getMap('manifest').set('f',file);getFileText(doc,'f').insert(0,'abc');doc.getMap('manifest').set('f',{...file,version:2});
const report={boundary:'Exact SourceWorkspaceSession.capture with pinned Yjs and controlled in-memory historical document; no session transport/browser.',passed:0,failed:0};
try{
 const bytes=session.capture(['f'],origin,()=>{}),decoded=Y.decodeUpdate(bytes);
 report.observed={structs:decoded.structs.length,deletedClients:decoded.ds.clients.size,text:getFileText(doc,'f').toString()};
 assert.equal(decoded.structs.length,0);assert.equal(decoded.ds.clients.size,0,'no-op capture must not include historical deletion set');assert.equal(getFileText(doc,'f').toString(),'abc');report.passed=1;
}catch(error){report.failed=1;report.error={name:error.name,message:error.message};}finally{doc.destroy();}
await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));process.exitCode=report.failed?1:0;
