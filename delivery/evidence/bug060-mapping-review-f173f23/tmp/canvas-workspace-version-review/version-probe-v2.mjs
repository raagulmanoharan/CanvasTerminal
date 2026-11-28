import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const arg = name => process.argv.find(v => v.startsWith(`--${name}=`))?.slice(name.length + 3);
const dependencyRoot=arg('dependencies')??'/tmp/canvas-bug058-independent/after/node_modules';
const require=createRequire(join(dependencyRoot,'__probe__.cjs')),load=name=>import(pathToFileURL(require.resolve(name)).href),sha=v=>createHash('sha256').update(v).digest('hex');
await load('reflect-metadata');
const [{WorkspaceEdit,TextEdit,URI,Range},{TextEditorsExtImpl},{EditorsAndDocumentsExtImpl},{WorkspaceTextEditDto,WorkspaceNotebookCellEditDto},{ArrayUtils},{ResourceEdit,ResourceTextEdit},{URI:MonacoURI},{Y,createSourceDoc,getFileText,cloneSourceDoc},{SourceBulkAdapter}]=await Promise.all([
 load('@theia/plugin-ext/lib/plugin/types-impl.js'),load('@theia/plugin-ext/lib/plugin/text-editors.js'),load('@theia/plugin-ext/lib/plugin/editors-and-documents.js'),load('@theia/plugin-ext/lib/common/plugin-api-rpc.js'),load('@theia/core/lib/common/array-utils.js'),load('@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js'),load('@theia/monaco-editor-core/esm/vs/base/common/uri.js'),load('@canvas/source-runtime'),import('/tmp/canvas-bug058-independent/after/packages/theia-source/src/browser/bulk.js')]);
const converterPath=require.resolve('@theia/plugin-ext/lib/main/browser/languages-main.js'),fullConverter=await readFile(converterPath,'utf8');
const converterBody=fullConverter.slice(fullConverter.indexOf('export function toMonacoWorkspaceEdit'),fullConverter.indexOf('//# sourceMappingURL'));
assert.equal(converterBody.startsWith('export function toMonacoWorkspaceEdit'),true);
const toMonacoWorkspaceEdit=new Function('monaco','WorkspaceTextEditDto',converterBody.replace('export function','return function'))({Uri:MonacoURI},WorkspaceTextEditDto);
const mainPath=require.resolve('@theia/plugin-ext/lib/main/browser/text-editors-main.js'),mainSource=await readFile(mainPath,'utf8');
const applyBody=mainSource.slice(mainSource.indexOf('    async $tryApplyWorkspaceEdit('),mainSource.indexOf('    $tryInsertSnippet('));
assert.equal(applyBody.startsWith('    async $tryApplyWorkspaceEdit('),true);
const Main=new Function('ArrayUtils','WorkspaceNotebookCellEditDto','toMonacoWorkspaceEdit','ResourceEdit','toNotebookWorspaceEdit',`return class NativeMain { ${applyBody} }`)(ArrayUtils,WorkspaceNotebookCellEditDto,toMonacoWorkspaceEdit,ResourceEdit,()=>{throw Error('Notebook path outside this fixture')});
const uri=URI.file('/workspace/repo/a.ts');
function fixture({advanceAtRpc=false,document=true}={}){
 const doc=createSourceDoc();let file={id:'file-a',path:'a.ts',version:1,encoding:'utf8',eol:'lf',eolRevision:'rev-0',utf8Bom:false},currentNativeVersion=7;
 const files=new Map([[file.id,file]]);doc.getMap('manifest').set(file.id,file);getFileText(doc,file.id).insert(0,'before\n');
 const requests=[],nativeEdits=[],effects=[],errors=[],trace=[];
 function advance(){getFileText(doc,'file-a').insert(0,'peer!!\n');file={...file,version:2};files.set(file.id,file);doc.getMap('manifest').set(file.id,file);currentNativeVersion=8;trace.push('controlled-intervening-change')}
 const session={doc,files,isVariant:()=>false,assertWritable(){trace.push('assertWritable')},async flush(){trace.push('flush')},bindingForUri:()=>({model:{textEditorModel:{getVersionId:()=>currentNativeVersion}}}),
  async semantic(operations,preconditions,fileIds){const preview=cloneSourceDoc(doc);try{for(const op of operations)if(op.kind==='edit')Y.applyUpdate(preview,op.update);effects.push({kind:'semantic-observer',operationKinds:operations.map(o=>o.kind),preconditions,fileIds,isolatedPreviewText:getFileText(preview,'file-a').toString()})}finally{preview.destroy()}},
  async upload(){effects.push({kind:'upload'});throw Error('Unexpected upload')},history(){throw Error('Unexpected EOL history')}};
 const adapter=new SourceBulkAdapter(session),main=new Main();main.bulkEditService={async apply(edits,options){nativeEdits.push(edits.map(e=>({resource:e.resource.toString(),versionId:e.versionId??null,range:e.textEdit.range,text:e.textEdit.text})));try{return await adapter.apply(edits,options)}catch(error){errors.push({name:error.name,message:error.message,code:error.code});throw error}}};
 const manager=new EditorsAndDocumentsExtImpl();manager.rpc={getProxy:()=>({})};if(document)manager.acceptEditorsAndDocumentsDelta({addedDocuments:[{uri,lines:['before',''],EOL:'\n',modeId:'typescript',versionId:7,isDirty:false,encoding:'utf8'}]});
 const rpc={getProxy:()=>({async $tryApplyWorkspaceEdit(dto,metadata){const serialized=JSON.parse(JSON.stringify(dto));requests.push(serialized);trace.push('actual-public-dto-captured');if(advanceAtRpc)advance();return main.$tryApplyWorkspaceEdit(serialized,metadata)}})};
 const api=new TextEditorsExtImpl(rpc,manager);
 return {api,adapter,main,advance,doc,effects,manager,summary(){return {requests,nativeEdits,effects,errors,trace,documentWrapperVersion:manager.getDocument(uri.toString())?.version??null,actualPublicDocumentVersion:manager.getDocument(uri.toString())?.document.version??null,currentNativeVersion,currentSourceVersion:files.get('file-a').version,currentSourceText:getFileText(doc,'file-a').toString()}},close(){doc.destroy()}};
}
const tests=[],observations={};
async function check(name,fn){try{await fn();tests.push({name,status:'pass'})}catch(error){tests.push({name,status:'fail',message:error.message,stack:error.stack})}}
async function publicRun(name,options){const f=fixture(options),edit=new WorkspaceEdit();edit.set(uri,[TextEdit.replace(new Range(0,0,0,6),'AFTER')]);try{const result=await f.api.applyWorkspaceEdit(edit);const o={publicResult:result,...f.summary()};observations[name]=o;return o}finally{f.close()}}
const textEdit={range:{startLineNumber:1,startColumn:1,endLineNumber:1,endColumn:7},text:'AFTER'};
await check('actual public document version is preserved in its serialized WorkspaceEdit DTO',async()=>{const o=await publicRun('public-capture',{});assert.equal(o.actualPublicDocumentVersion,7);assert.equal(o.requests[0].edits[0].modelVersionId,7)});
await check('stale actual public WorkspaceEdit rejects before any semantic observer',async()=>{const o=await publicRun('stale-public',{advanceAtRpc:true});assert.equal(o.actualPublicDocumentVersion,7);assert.equal(o.currentNativeVersion,8);assert.equal(o.publicResult,false);assert.equal(o.effects.length,0);assert.equal(o.errors[0].code,'stale_source')});
await check('explicit incoming DTO version 7 survives frontend conversion and rejects current native version 8',async()=>{const f=fixture();try{f.advance();const dto=JSON.parse(JSON.stringify({edits:[{resource:uri,modelVersionId:7,textEdit}]}));const result=await f.main.$tryApplyWorkspaceEdit(dto);observations['explicit-stale-dto']={incomingDto:dto,publicResult:result,...f.summary()};assert.equal(result,false);assert.equal(f.effects.length,0);assert.equal(observations['explicit-stale-dto'].nativeEdits[0][0].versionId,7)}finally{f.close()}});
await check('direct native ResourceTextEdit retaining version 7 rejects current native version 8',async()=>{const f=fixture();try{f.advance();await assert.rejects(()=>f.adapter.apply([new ResourceTextEdit(MonacoURI.file('/workspace/repo/a.ts'),textEdit,7)]),e=>e.code==='stale_source');assert.equal(f.effects.length,0);observations['direct-native-stale']={guardOutcome:'stale_source',...f.summary()}}finally{f.close()}});
await check('current actual public text edit reaches exactly one semantic observer',async()=>{const o=await publicRun('current-public',{});assert.equal(o.publicResult,true);assert.equal(o.effects.length,1);assert.equal(o.effects[0].isolatedPreviewText,'AFTER\n');assert.deepEqual(o.effects[0].preconditions,[{fileId:'file-a',expectedVersion:1}])});
await check('explicit current DTO version 7 retains valid behavior',async()=>{const f=fixture();try{const dto=JSON.parse(JSON.stringify({edits:[{resource:uri,modelVersionId:7,textEdit}]}));const result=await f.main.$tryApplyWorkspaceEdit(dto);observations['explicit-current-dto']={incomingDto:dto,publicResult:result,...f.summary()};assert.equal(result,true);assert.equal(f.effects.length,1)}finally{f.close()}});
await check('absent optional document version remains a distinct unversioned path',async()=>{const o=await publicRun('unversioned-public',{document:false});assert.equal(Object.hasOwn(o.requests[0].edits[0],'modelVersionId'),false);assert.equal(o.publicResult,true);assert.equal(o.effects.length,1)});
const converterPublicPath=require.resolve('@theia/plugin-ext/lib/plugin/type-converters.js');
const report={boundary:'Actual pinned public API objects, document manager, public extension method, exact extracted frontend method/converter, ResourceEdit and SourceBulkAdapter/Yjs. Transport, intervening native version getter and source effects are controlled. No browser, HTTP, database, durable commit or authorization behavior is exercised.',dependencyRoot,converterPath,converterSha256:sha(fullConverter),publicConverterPath:converterPublicPath,publicConverterSha256:sha(await readFile(converterPublicPath)),extractedConverterSha256:sha(converterBody),mainPath,mainSha256:sha(mainSource),extractedMainSha256:sha(applyBody),probeSha256:sha(await readFile(new URL(import.meta.url))),passed:tests.filter(t=>t.status==='pass').length,failed:tests.filter(t=>t.status==='fail').length,tests,observations};
await writeFile(arg('out'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));process.exitCode=report.failed?1:0;
