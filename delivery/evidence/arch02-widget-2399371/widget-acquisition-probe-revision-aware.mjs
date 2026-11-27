import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const base='/tmp/canvas-arch02-widget-review-2399371';
const nativeSourcePath=process.argv[2] ?? base+'/installed-monaco-editor.js';
const bindingSourcePath=process.argv[3] ?? base+'/exact/packages/theia-source/src/browser/model.js';
const outputPath=process.argv[4] ?? base+'/widget-acquisition-before.json';
const deps='/workspace/canvas-ide-theia-collaboration/apps/theia/node_modules/';
const {ReferenceCollection}=await import(pathToFileURL(deps+'@theia/core/lib/common/reference.js'));
const {DisposableCollection}=await import(pathToFileURL(deps+'@theia/core/lib/common/disposable.js'));
const {SourceProtocolError}=await import(pathToFileURL(deps+'@canvas/source-runtime/index.js'));
const {canonicalPath}=await import(base+'/exact/packages/theia-source/src/common/positions.js');
const {SourceProofControls}=await import(base+'/exact/packages/theia-source/src/browser/proof-controls.js');
const nativeSource=await readFile(nativeSourcePath,'utf8'), bindingSource=await readFile(bindingSourcePath,'utf8');
const staticCreate=nativeSource.slice(nativeSource.indexOf('    static async create('),nativeSource.indexOf('    constructor(uri, document,'));
const init=nativeSource.slice(nativeSource.indexOf('    async init()'),nativeSource.indexOf('    getEncoding()'));
const methods=bindingSource.slice(bindingSource.indexOf('  async beforeWidgetInit()'),bindingSource.indexOf('  localChange(event)'));
if(!staticCreate.includes('instance.init')||!init.includes('createModelReference')||!methods.includes('assertCurrentWidgetModel'))throw Error('Extraction boundary changed');
const Binding=new Function('SourceProtocolError','canonicalPath','return class Binding { report(error){this.errors.push(error.code);} '+methods+'}')(SourceProtocolError,canonicalPath);
const MonacoEditor=new Function('DisposableCollection',`return class MonacoEditor {
 constructor(uri,document,node,services){this.uri=uri;this.document=document;this.monacoModelService=services;this.disposalCount=0;this.controlDisposals=0;this.toDispose=new DisposableCollection({dispose:()=>this.controlDisposals++});services.constructed=this;}
 dispose(){this.disposalCount++;this.toDispose.dispose();}
 ${staticCreate}
 ${init}
}`)(DisposableCollection);
function deferred(){let resolve;const promise=new Promise(yes=>resolve=yes);return {promise,resolve};}
function model(id){return {id,uri:'file:///workspace/repo/a.ts',canvasSourceReferenceSafety:true,disposed:false,textEditorModel:{id:'native-'+id,isDisposed(){return this.owner.disposed;},getVersionId(){return 1;}},dispose(){this.disposed=true; if(this.binding)this.binding.disposed=true;}};}
async function run(kind){
 const key='file:///workspace/repo/a.ts', first=model('old-file');first.textEditorModel.owner=first;
 const file={id:'old-file',path:'a.ts'};const session={files:new Map([[file.id,file]]),revision:{id:'rev-0'},configuration:{proofInstrumentation:true}};session.proofControls=new SourceProofControls(session);
 const binding=new Binding();Object.assign(binding,{model:first,fileId:file.id,session,disposed:false,errors:[]});first.binding=binding;first.textEditorModel.canvasSourceAdapter={beforeWidgetInit:()=>binding.beforeWidgetInit()};
 const factoryModels=new Map([[key,first]]);const registry=new ReferenceCollection(uri=>{const value=factoryModels.get(uri);if(!value)throw Error('File not found');return value;});
 const firstReference=await registry.acquire(key);const reached=deferred(), resume=deferred();let secondReference;
 const services={async createModelReference(uri){
   if(kind==='pending-replacement') {reached.resolve();await resume.promise;secondReference=await registry.acquire(uri);return secondReference;}
   secondReference=await registry.acquire(uri);reached.resolve();if(kind==='pending-disposed')await resume.promise;return secondReference;
 }};
 let gateId;if(kind==='paused-delete')gateId=session.proofControls.arm({kind:'widget-before-init',mode:'pause',fileId:file.id});
 const opening=MonacoEditor.create(key,first,null,services);opening.catch(()=>{});
 if(kind==='paused-delete'){
   // Reached runs synchronously up to its real pause before any second acquisition.
   if(session.proofControls.inspect().entries[0].state!=='reached')throw Error('Gate not reached');
   session.files.delete(file.id);factoryModels.delete(key);first.dispose();session.proofControls.release(gateId);
 } else if(kind==='pending-disposed'||kind==='pending-replacement'){
   await reached.promise;session.files.delete(file.id);first.dispose();
   if(kind==='pending-replacement'){const replacement=model('new-file');replacement.textEditorModel.owner=replacement;factoryModels.set(key,replacement);session.files.set('new-file',{id:'new-file',path:'a.ts'});}else factoryModels.delete(key);
   resume.resolve();
 }
 let returned,error;try{returned=await opening;}catch(e){error={code:e.code,message:e.message};}
 const actual={returned:!!returned,error,originalDisposed:first.disposed,returnedReferenceIsOriginal:secondReference?.object===first,returnedReferenceModelId:secondReference?.object.id,editorDisposals:services.constructed?.disposalCount,controlDisposals:services.constructed?.controlDisposals,reportedCodes:binding.errors};
 const expectedReject=kind!=='stable';const passed=expectedReject?!!error&&actual.controlDisposals===1:!!returned&&!first.disposed&&actual.returnedReferenceIsOriginal;
 returned?.dispose();firstReference.dispose();registry.dispose();return {kind,expectedReject,passed,...actual};
}
const outcomes=[];for(const kind of ['stable','paused-delete','pending-disposed','pending-replacement'])outcomes.push(await run(kind));
const report={schemaVersion:1,sourceRevisionLabel:process.argv[5] ?? '2399371adcb3304bf8c0b208ed4e34d0158aade2',nativeSourcePath,nativeSourceSha256:createHash('sha256').update(nativeSource).digest('hex'),bindingSourcePath,bindingSourceSha256:createHash('sha256').update(bindingSource).digest('hex'),boundary:'Exact installed MonacoEditor static create/init methods and exact SourceBinding guard methods; real pinned ReferenceCollection/DisposableCollection and SourceProofControls. Minimal model/control fixtures and deterministic second-acquisition delay; no browser or native DOM control, source service, Docker or Q resources.',outcomes,passed:outcomes.every(x=>x.passed)};
await writeFile(outputPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));process.exitCode=report.passed?0:1;
