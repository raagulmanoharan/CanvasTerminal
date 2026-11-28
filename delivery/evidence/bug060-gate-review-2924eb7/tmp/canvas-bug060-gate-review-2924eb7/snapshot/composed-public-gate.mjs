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
import { Y,createSourceDoc,getFileText,cloneSourceDoc } from '@canvas/source-runtime';
import { SourceBulkAdapter } from './packages/theia-source/src/browser/bulk.js';
import { SourceProofControls } from './packages/theia-source/src/browser/proof-controls.js';
import { canonicalPath } from './packages/theia-source/src/common/positions.js';
const require=createRequire(import.meta.url),sha=v=>createHash('sha256').update(v).digest('hex');
const frontend=await readFile(new URL('./packages/theia-source/src/browser/frontend-module.js',import.meta.url),'utf8');
const serviceBody=frontend.slice(frontend.indexOf('class SourceBulkEditService extends'),frontend.indexOf('\nfor (const Constructor of'));
assert(serviceBody.startsWith('class SourceBulkEditService extends'));
class Fallback{apply(){throw Error('Unexpected noncanonical fallback in public single-file fixture')}}
const Service=new Function('MonacoBulkEditService','ResourceEdit','ResourceTextEdit','canonicalPath',`return ${serviceBody}`)(Fallback,ResourceEdit,ResourceTextEdit,canonicalPath);
const converter=await readFile(require.resolve('@theia/plugin-ext/lib/main/browser/languages-main.js'),'utf8');
const converterBody=converter.slice(converter.indexOf('export function toMonacoWorkspaceEdit'),converter.indexOf('//# sourceMappingURL'));
const toMonacoWorkspaceEdit=new Function('monaco','WorkspaceTextEditDto',converterBody.replace('export function','return function'))({Uri:MonacoURI},WorkspaceTextEditDto);
const nativeMain=await readFile(require.resolve('@theia/plugin-ext/lib/main/browser/text-editors-main.js'),'utf8');
const applyBody=nativeMain.slice(nativeMain.indexOf('    async $tryApplyWorkspaceEdit('),nativeMain.indexOf('    $tryInsertSnippet('));
const Main=new Function('ArrayUtils','WorkspaceNotebookCellEditDto','toMonacoWorkspaceEdit','ResourceEdit','toNotebookWorspaceEdit',`return class NativeMain { ${applyBody} }`)(ArrayUtils,WorkspaceNotebookCellEditDto,toMonacoWorkspaceEdit,ResourceEdit,()=>{throw Error('Unexpected notebook path')});
const uri=URI.file('/workspace/repo/a.ts'),kind='workspace-edit-admission';
function fixture(document=true){
 const doc=createSourceDoc(),file={id:'file-a',path:'a.ts',version:1,encoding:'utf8',eol:'lf',eolRevision:'rev-0',utf8Bom:false},files=new Map([[file.id,file]]);
 doc.getMap('manifest').set(file.id,file);getFileText(doc,file.id).insert(0,'before\n');let nativeVersion=7;const effects=[],requests=[],admissions=[],errors=[];
 const session={enabled:true,configuration:{proofInstrumentation:true},doc,files,revision:{id:'rev-0',sequence:0,writerEpoch:1,scope:{workspaceId:'workspace'}},isVariant:()=>false,assertWritable(){},async flush(){},bindingForUri:()=>({model:{textEditorModel:{id:'controlled-native-a',getVersionId:()=>nativeVersion}}}),
  async semantic(operations,preconditions){const preview=cloneSourceDoc(doc);try{for(const op of operations)if(op.kind==='edit')Y.applyUpdate(preview,op.update);effects.push({kind:'semantic-observer',preconditions,isolatedPreviewText:getFileText(preview,'file-a').toString()})}finally{preview.destroy()}},async upload(){effects.push({kind:'upload'});throw Error('Unexpected upload')}};
 const controls=session.proofControls=new SourceProofControls(session),adapter=new SourceBulkAdapter(session),service=new Service();service.sourceSession=session;
 const realApply=adapter.apply.bind(adapter);adapter.apply=(edits,options)=>{admissions.push({versions:edits.map(e=>e.versionId??null),options});return realApply(edits,options).catch(e=>{errors.push({code:e.code,message:e.message});throw e})};
 const main=new Main();main.bulkEditService=service;
 const manager=new EditorsAndDocumentsExtImpl();manager.rpc={getProxy:()=>({})};if(document)manager.acceptEditorsAndDocumentsDelta({addedDocuments:[{uri,lines:['before',''],EOL:'\n',modeId:'typescript',versionId:7,isDirty:false,encoding:'utf8'}]});
 const api=new TextEditorsExtImpl({getProxy:()=>({$tryApplyWorkspaceEdit(dto,metadata){const wire=JSON.parse(JSON.stringify(dto));requests.push(wire);return main.$tryApplyWorkspaceEdit(wire,metadata)}})},manager);
 return {session,doc,controls,api,manager,effects,requests,admissions,errors,arm(){return controls.arm({kind,fileId:'file-a',mode:'pause'})},entry(id){return controls.inspect().entries.find(e=>e.id===id)},
  advance(){getFileText(doc,'file-a').insert(0,'peer!!\n');const changed={...files.get('file-a'),version:2};files.set('file-a',changed);doc.getMap('manifest').set('file-a',changed);nativeVersion=8;session.revision={...session.revision,id:'rev-1',sequence:1};manager.getDocument(uri.toString())?.onEvents({eol:'\n',versionId:8,changes:[{range:{startLineNumber:1,startColumn:1,endLineNumber:1,endColumn:1},text:'peer!!\n',rangeLength:0,rangeOffset:0}]})},
  inspect(){return {requests,admissions,effects,errors,gate:controls.inspect(),currentNativeVersion:nativeVersion,pluginVersion:manager.getDocument(uri.toString())?.document.version??null,pluginText:manager.getDocument(uri.toString())?.document.getText()??null,sourceText:getFileText(doc,'file-a').toString(),revision:session.revision}},close(){doc.destroy()}};
}
const makeEdit=line=>{const edit=new WorkspaceEdit();edit.set(uri,[TextEdit.replace(new Range(line,0,line,6),'AFTER')]);return edit};
const tests=[],observations={};async function check(name,fn){try{await fn();tests.push({name,status:'pass'})}catch(e){tests.push({name,status:'fail',message:e.message,stack:e.stack})}}
await check('real public request reaches actual gate, rejects after controlled peer installation, then fresh relocated edit succeeds',async()=>{
 const f=fixture(),id=f.arm();try{
  const pending=f.api.applyWorkspaceEdit(makeEdit(0));const held=structuredClone(f.inspect());assert.equal(f.entry(id).state,'reached');assert.equal(f.admissions.length,0);assert.equal(f.requests[0].edits[0].modelVersionId,7);assert.equal(f.entry(id).payload.edits[0].versionId,7);assert.equal(f.entry(id).payload.modelVersion,7);
  f.advance();assert.equal(f.manager.getDocument(uri.toString()).document.version,8);assert.equal(f.manager.getDocument(uri.toString()).document.getText(),'peer!!\nbefore\n');f.controls.release(id);assert.equal(await pending,false);assert.equal(f.effects.length,0);assert.equal(f.entry(id).outcome.status,'rejected');assert.equal(f.entry(id).outcome.code,'stale_source');assert.equal(f.entry(id).outcome.sourceRevision.sequence,1);const rejected=structuredClone(f.inspect());
  assert.equal(await f.api.applyWorkspaceEdit(makeEdit(1)),true);assert.equal(f.requests[1].edits[0].modelVersionId,8);assert.equal(f.admissions[1].versions[0],8);assert.equal(f.effects.length,1);assert.equal(f.effects[0].isolatedPreviewText,'peer!!\nAFTER\n');assert.deepEqual(f.effects[0].preconditions,[{fileId:'file-a',expectedVersion:2}]);observations['stale-and-fresh']={held,rejected,fresh:f.inspect()};
 }finally{f.close()}
});
await check('current actual public version pauses and returns its real adapter success',async()=>{const f=fixture(),id=f.arm();try{const pending=f.api.applyWorkspaceEdit(makeEdit(0));assert.equal(f.effects.length,0);assert.equal(f.entry(id).payload.edits[0].versionId,7);f.controls.release(id);assert.equal(await pending,true);assert.equal(f.effects.length,1);assert.equal(f.effects[0].isolatedPreviewText,'AFTER\n');assert.equal(f.entry(id).outcome.status,'returned');assert.equal(f.entry(id).outcome.isApplied,true);observations['current-positive']=f.inspect()}finally{f.close()}});
await check('actual public missing-document path remains unversioned throughout observation',async()=>{const f=fixture(false),id=f.arm();try{const pending=f.api.applyWorkspaceEdit(makeEdit(0));assert.equal(Object.hasOwn(f.requests[0].edits[0],'modelVersionId'),false);assert.equal(f.entry(id).payload.edits[0].versionId,null);assert.equal(f.entry(id).payload.modelVersion,7);f.controls.release(id);assert.equal(await pending,true);assert.equal(f.admissions[0].versions[0],null);assert.equal(f.effects.length,1);observations['unversioned-positive']=f.inspect()}finally{f.close()}});
const report={boundary:'Actual public WorkspaceEdit/TextEditorsExtImpl/DocumentDataExt, maintained converters, exact extracted native main and SourceBulkEditService class, real SourceProofControls/ResourceEdit/SourceBulkAdapter/Yjs. Controlled transport, native version getter, peer installation and source semantic effects. No browser, HTTP, database, durable commit or authorization test.',candidate:'2924eb7e68c5c903ff90c34e4528cb242c50655d',sourceHashes:{frontend:sha(frontend),extractedService:sha(serviceBody),nativeConverter:sha(converter),nativeMain:sha(nativeMain),extractedMain:sha(applyBody),probe:sha(await readFile(new URL(import.meta.url)))},passed:tests.filter(t=>t.status==='pass').length,failed:tests.filter(t=>t.status==='fail').length,tests,observations};
await writeFile(new URL('../composed-result.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));process.exitCode=report.failed?1:0;
