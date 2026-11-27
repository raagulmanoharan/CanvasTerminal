import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const root = '/workspace/canvas-ide-theia-collaboration/apps/theia/node_modules/';
const sourcePath = process.argv[2];
const outputPath = process.argv[3];
const source = await readFile(sourcePath, 'utf8');
const runtime = await import(pathToFileURL(root + '@canvas/source-runtime/index.js'));
const { ResourceEdit, ResourceTextEdit, ResourceFileEdit } = await import(pathToFileURL(root + '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js'));
const { URI } = await import(pathToFileURL(root + '@theia/monaco-editor-core/esm/vs/base/common/uri.js'));
const { canonicalPath, logicalChanges } = await import('./exact/packages/theia-source/src/common/positions.js');
const body = source.slice(source.indexOf('const unsupported =')).replace('export class SourceBulkAdapter', 'class SourceBulkAdapter');
const SourceBulkAdapter = new Function('Y','monaco','cloneSourceDoc','getFileText','importUtf8','renderText','validateLogicalText','SourceProtocolError','ResourceEdit','ResourceTextEdit','ResourceFileEdit','canonicalPath','logicalChanges', body + '\nreturn SourceBulkAdapter;')(runtime.Y, { Uri: URI }, runtime.cloneSourceDoc,runtime.getFileText,runtime.importUtf8,runtime.renderText,runtime.validateLogicalText,runtime.SourceProtocolError,ResourceEdit,ResourceTextEdit,ResourceFileEdit,canonicalPath,logicalChanges);
const a = URI.file('/workspace/repo/a.ts'), b = URI.file('/workspace/repo/b.ts');
const eol = () => new ResourceTextEdit(a, { eol: 1 });
const del = () => new ResourceFileEdit(a, undefined);
const create = () => new ResourceFileEdit(undefined, b, { contents: Promise.resolve(new TextEncoder().encode('new\n')) });
const text = () => new ResourceTextEdit(a,{range:{startLineNumber:1,startColumn:1,endLineNumber:1,endColumn:1},text:'new'});
const cases = [
  {name:'standalone EOL remains supported', edits:()=>[eol()], reject:false},
  {name:'EOL and text rejects before source effects', edits:()=>[eol(),text()], reject:true},
  {name:'EOL followed by same-file delete rejects before source effects', edits:()=>[eol(),del()], reject:true},
  {name:'EOL followed by same-file delete and create rejects before blob admission', edits:()=>[eol(),del(),create()], reject:true},
];
const outcomes=[];
for(const item of cases) {
 const doc=runtime.createSourceDoc();
 const file={id:'file-a',path:'a.ts',version:1,encoding:'utf8',eol:'lf',eolRevision:1,utf8Bom:false};
 doc.getMap(runtime.ROOT_MANIFEST).set(file.id,file); runtime.getFileText(doc,file.id).insert(0,'old\n');
 const observations={uploads:[],submissions:[],eolChanges:[]};
 const session={doc,files:new Map([[file.id,file]]),isVariant:()=>false,assertWritable(){},async flush(){},async upload(bytes){observations.uploads.push({bytes:bytes.length});return 'a'.repeat(64);},async semantic(operations){observations.submissions.push(operations);},history(){return{async changeEol(value){observations.eolChanges.push(value);}}}};
 let result,error; try { result=await new SourceBulkAdapter(session).apply(item.edits()); } catch(e) { error={name:e.name,code:e.code,message:e.message}; }
 const observedRejected=!!error;
 const noSourceEffects=observations.uploads.length===0&&observations.submissions.length===0&&observations.eolChanges.length===0;
 const passed=item.reject ? observedRejected&&error.code==='unsupported_writer'&&noSourceEffects : result?.isApplied===true&&observations.eolChanges.length===1;
 outcomes.push({name:item.name,expectedReject:item.reject,passed,result,error,...observations});doc.destroy();
}
const report={schemaVersion:1,commit:process.argv[4] ?? '9181e1bb8e8ae23466f3be123213980f83a83c40',sourcePath,sourceSha256:createHash('sha256').update(source).digest('hex'),boundary:'Exact SourceBulkAdapter class; real pinned ResourceEdit/URI/Yjs/shared runtime; instrumented session upload and semantic methods. No browser, service, database or blob writes.',outcomes,passed:outcomes.every(x=>x.passed)};
await writeFile(outputPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));process.exitCode=report.passed?0:1;
