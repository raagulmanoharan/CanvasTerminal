import 'reflect-metadata';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { WorkspaceEdit, TextEdit, URI, Range } from '@theia/plugin-ext/lib/plugin/types-impl.js';
import { TextEditorsExtImpl } from '@theia/plugin-ext/lib/plugin/text-editors.js';
import { EditorsAndDocumentsExtImpl } from '@theia/plugin-ext/lib/plugin/editors-and-documents.js';
import { WorkspaceTextEditDto, WorkspaceNotebookCellEditDto } from '@theia/plugin-ext/lib/common/plugin-api-rpc.js';
import { ArrayUtils } from '@theia/core/lib/common/array-utils.js';
import { ResourceEdit, ResourceTextEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { URI as MonacoURI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { Y, createSourceDoc, getFileText, cloneSourceDoc } from '@canvas/source-runtime';
import { SourceBulkAdapter } from '/tmp/canvas-bug058-independent/after/packages/theia-source/src/browser/bulk.js';
const require = createRequire(import.meta.url), sha = v => createHash('sha256').update(v).digest('hex');
const arg = name => process.argv.find(v => v.startsWith(`--${name}=`))?.slice(name.length + 3);
const converterPath = arg('converter-source') ?? require.resolve('@theia/plugin-ext/lib/main/browser/languages-main.js');
const fullConverter = await readFile(converterPath,'utf8');
const converterBody = fullConverter.slice(fullConverter.indexOf('export function toMonacoWorkspaceEdit'),fullConverter.indexOf('//# sourceMappingURL'));
assert.equal(converterBody.startsWith('export function toMonacoWorkspaceEdit'),true);
const instantiateConverter = body => new Function('monaco','WorkspaceTextEditDto',body.replace('export function','return function'))({Uri:MonacoURI},WorkspaceTextEditDto);
const nativeConverter = instantiateConverter(converterBody);
const anchor='                    textEdit: edit.textEdit,', insertion='                    versionId: edit.modelVersionId,\n';
assert.equal(converterBody.split(anchor).length,2);
const causalBody=converterBody.includes('versionId: edit.modelVersionId')?converterBody:converterBody.replace(anchor,insertion+anchor);
const causalConverter=instantiateConverter(causalBody);
const mainPath=require.resolve('@theia/plugin-ext/lib/main/browser/text-editors-main.js');
const mainSource=await readFile(mainPath,'utf8');
const applyBody=mainSource.slice(mainSource.indexOf('    async $tryApplyWorkspaceEdit('),mainSource.indexOf('    $tryInsertSnippet('));
assert.equal(applyBody.startsWith('    async $tryApplyWorkspaceEdit('),true);
const makeMain=converter=>new Function('ArrayUtils','WorkspaceNotebookCellEditDto','toMonacoWorkspaceEdit','ResourceEdit','toNotebookWorspaceEdit',`return class NativeMain { ${applyBody} }`)(ArrayUtils,WorkspaceNotebookCellEditDto,converter,ResourceEdit,()=>{throw Error('Notebook path not part of this fixture');});
const uri=URI.file('/workspace/repo/a.ts');
function fixture(converter,{advance=false,document=true}={}) {
  const doc=createSourceDoc(); let file={id:'file-a',path:'a.ts',version:1,encoding:'utf8',eol:'lf',eolRevision:'rev-0',utf8Bom:false};
  const files=new Map([[file.id,file]]); doc.getMap('manifest').set(file.id,file);getFileText(doc,file.id).insert(0,'before\n');
  let currentNativeVersion=7;const requests=[],nativeEdits=[],effects=[],errors=[],trace=[];
  const session={doc,files,isVariant:()=>false,assertWritable(){trace.push('assertWritable')},async flush(){trace.push('flush')},bindingForUri:()=>({model:{textEditorModel:{getVersionId:()=>currentNativeVersion}}}),
    async semantic(operations,preconditions,fileIds){
      const preview=cloneSourceDoc(doc);try{for(const op of operations)if(op.kind==='edit')Y.applyUpdate(preview,op.update);
        effects.push({kind:'semantic-observer',operationKinds:operations.map(o=>o.kind),preconditions,fileIds,isolatedPreviewText:getFileText(preview,'file-a').toString()});
      }finally{preview.destroy();}
    },async upload(){effects.push({kind:'upload'});throw Error('Unexpected upload')},history(){throw Error('Unexpected EOL history')}};
  const adapter=new SourceBulkAdapter(session),Main=makeMain(converter),main=new Main();
  main.bulkEditService={async apply(edits,options){nativeEdits.push(edits.map(e=>({resource:e.resource.toString(),versionId:e.versionId??null,range:e.textEdit.range,text:e.textEdit.text})));try{return await adapter.apply(edits,options)}catch(error){errors.push({name:error.name,message:error.message,code:error.code});throw error;}}};
  const manager=new EditorsAndDocumentsExtImpl();manager.rpc={getProxy:()=>({})};
  if(document)manager.acceptEditorsAndDocumentsDelta({addedDocuments:[{uri,lines:['before',''],EOL:'\n',modeId:'typescript',versionId:7,isDirty:false,encoding:'utf8'}]});
  const rpc={getProxy:()=>({async $tryApplyWorkspaceEdit(dto,metadata){const serialized=JSON.parse(JSON.stringify(dto));requests.push(serialized);trace.push('dto-captured');
    if(advance){getFileText(doc,'file-a').insert(0,'peer!!\n');file={...file,version:2};files.set(file.id,file);doc.getMap('manifest').set(file.id,file);currentNativeVersion=8;trace.push('controlled-intervening-change');}
    return main.$tryApplyWorkspaceEdit(serialized,metadata);
  }})};
  const api=new TextEditorsExtImpl(rpc,manager);
  return {api,adapter,doc,requests,nativeEdits,effects,errors,trace,summary(){return {requests,nativeEdits,effects,errors,trace,currentNativeVersion,currentSourceVersion:files.get('file-a').version,currentSourceText:getFileText(doc,'file-a').toString()}},close(){doc.destroy()}};
}
const tests=[],observations={};
async function check(name,fn){try{await fn();tests.push({name,status:'pass'})}catch(error){tests.push({name,status:'fail',message:error.message,stack:error.stack})}}
async function publicRun(name,converter,options){const f=fixture(converter,options),edit=new WorkspaceEdit();edit.set(uri,[TextEdit.replace(new Range(0,0,0,6),'AFTER')]);try{const result=await f.api.applyWorkspaceEdit(edit);const detail={publicResult:result,...f.summary()};observations[name]=detail;return detail;}finally{f.close()}}
await check('stale public WorkspaceEdit must reject before semantic admission',async()=>{const o=await publicRun('stale-public',nativeConverter,{advance:true});assert.equal(o.requests[0].edits[0].modelVersionId,7);assert.equal(o.currentNativeVersion,8);assert.equal(o.publicResult,false);assert.equal(o.effects.length,0)});
await check('native ResourceTextEdit retaining version 7 rejects against current version 8',async()=>{const f=fixture(nativeConverter,{advance:true});try{getFileText(f.doc,'file-a').insert(0,'peer!!\n');f.adapter.session.bindingForUri=()=>({model:{textEditorModel:{getVersionId:()=>8}}});await assert.rejects(()=>f.adapter.apply([new ResourceTextEdit(MonacoURI.file('/workspace/repo/a.ts'),{range:{startLineNumber:1,startColumn:1,endLineNumber:1,endColumn:7},text:'AFTER'},7)]),e=>e.code==='stale_source');assert.equal(f.effects.length,0);observations['direct-native-stale']={...f.summary(),guardOutcome:'stale_source',controlledBindingVersion:8};}finally{f.close()}});
await check('in-memory causal mapping of DTO modelVersionId to native versionId rejects stale public intent',async()=>{const o=await publicRun('causal-stale',causalConverter,{advance:true});assert.equal(o.nativeEdits[0][0].versionId,7);assert.equal(o.publicResult,false);assert.equal(o.effects.length,0);assert.equal(o.errors[0].code,'stale_source')});
await check('current public version still reaches one semantic observer',async()=>{const o=await publicRun('current-public',nativeConverter,{});assert.equal(o.publicResult,true);assert.equal(o.effects.length,1);assert.equal(o.effects[0].isolatedPreviewText,'AFTER\n');assert.deepEqual(o.effects[0].preconditions,[{fileId:'file-a',expectedVersion:1}])});
await check('causal mapping preserves current-version public success',async()=>{const o=await publicRun('causal-current',causalConverter,{});assert.equal(o.publicResult,true);assert.equal(o.nativeEdits[0][0].versionId,7);assert.equal(o.effects.length,1)});
await check('absent optional document version remains a distinct unversioned path',async()=>{const o=await publicRun('unversioned-public',causalConverter,{document:false});assert.equal(Object.hasOwn(o.requests[0].edits[0],'modelVersionId'),false);assert.equal(o.publicResult,true);assert.equal(o.effects.length,1)});
const report={boundary:'Actual pinned public API objects, document manager, public extension method, exact extracted frontend method/converter, ResourceEdit and SourceBulkAdapter/Yjs. Transport, intervening version getter and source effects are controlled. No browser, HTTP, database, durable commit or authorization behavior is exercised.',converterPath,converterSha256:sha(fullConverter),extractedConverterSha256:sha(converterBody),causalConverterSha256:sha(causalBody),mainPath,mainSha256:sha(mainSource),extractedMainSha256:sha(applyBody),probeSha256:sha(await readFile(new URL(import.meta.url))),passed:tests.filter(t=>t.status==='pass').length,failed:tests.filter(t=>t.status==='fail').length,tests,observations};
await writeFile(arg('out')??'/tmp/canvas-workspace-version-review/before-result.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));process.exitCode=report.failed?1:0;
