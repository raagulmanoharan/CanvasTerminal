import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),output=resolve(process.argv[3]);
const {Y,decodeSnapshot,decodeSubmission,getFileText}=await import(pathToFileURL(root+'/node_modules/@canvas/source-runtime/index.js').href);
const {SourceBulkAdapter}=await import(pathToFileURL(root+'/packages/theia-source/src/browser/bulk.js').href);
const {loadDoc,applyTextUpdate}=await import(pathToFileURL(root+'/services/source/src/candidate.js').href);
const snapshot=decodeSnapshot(JSON.parse(await readFile('/tmp/canvas-arch02-a3813c5-source-state/snapshot-wire.json','utf8')).value);
const captured=decodeSubmission(JSON.parse(await readFile('/tmp/canvas-arch02-BUG048-reproduction/request-0.json','utf8')));
const native=JSON.parse(await readFile('/tmp/canvas-arch02-a3813c5-run2/failure-alice-native.json','utf8'));
const edits=native.proofControls.entries.find(e=>e.kind==='formatter-response').payload.edits;
assert.equal(edits.length,7);assert.equal(snapshot.revision.sequence,11);
const doc=loadDoc(snapshot.update),admission=loadDoc(snapshot.update),expected=loadDoc(snapshot.update);
const fileId='fixture-3',file=snapshot.files.find(f=>f.id===fileId),metadata=JSON.stringify([...doc.getMap('manifest')]);
Y.applyUpdate(expected,captured.operations[0].update);
let submissions=0;const report={schemaVersion:1,boundary:'Reconstruction from actual head11 snapshot and seven recorded curated formatter edits, through exact adapter and unchanged strict admission. Expected visible text is independently compared with the separately captured native rejected update applied only to an isolated clone. This is not after-fix browser traffic or persistence.',snapshotRoot:root,baseRevision:snapshot.revision,capturedOperationId:captured.operationId,passed:false};
const session={doc,files:new Map(snapshot.files.map(f=>[f.id,f])),enabled:true,isVariant:()=>false,assertWritable(){},async flush(){},async upload(){throw Error('Unexpected upload');},async semantic(operations){submissions++;assert.equal(operations.length,1);const op=operations[0];const decoded=Y.decodeUpdate(op.update);report.encoding={structs:decoded.structs.length,deletionClients:decoded.ds.clients.size};applyTextUpdate(admission,op);}};
try{
 await new SourceBulkAdapter(session).textEdits(fileId,edits,file.version);
 assert.equal(submissions,1);assert.equal(getFileText(admission,fileId).toString(),getFileText(expected,fileId).toString());
 assert.equal(JSON.stringify([...admission.getMap('manifest')]),metadata);
 for(const f of snapshot.files)if(f.id!==fileId&&f.encoding==='utf8')assert.equal(getFileText(admission,f.id).toString(),getFileText(doc,f.id).toString());
 report.passed=true;report.metadataUnchanged=true;report.otherFilesUnchanged=true;
}catch(error){report.error={name:error.name,code:error.code,message:error.message};}finally{doc.destroy();admission.destroy();expected.destroy();}
report.submissions=submissions;await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({output,passed:report.passed,encoding:report.encoding,error:report.error}));process.exitCode=report.passed?0:1;
