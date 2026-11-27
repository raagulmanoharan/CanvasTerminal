import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const base='/tmp/canvas-arch02-widget-review-2399371';
const {DisposableCollection}=await import('/workspace/canvas-ide-theia-collaboration/apps/theia/node_modules/@theia/core/lib/common/disposable.js');
const {ReferenceCollection}=await import('/workspace/canvas-ide-theia-collaboration/apps/theia/node_modules/@theia/core/lib/common/reference.js');
const {canonicalPath}=await import(base+'/exact/packages/theia-source/src/common/positions.js');
const source=await readFile(base+'/exact/packages/theia-source/src/browser/frontend-module.js','utf8');
const method=source.slice(source.indexOf('  doCreateEditor(uri, factory)'),source.indexOf('  async runSaveParticipants('));
const IContextKeyService=Symbol('context-key-service');
class BaseProvider { doCreateEditor(uri,factory){return factory(this.overrides,this.counted);} }
const Provider=new Function('MonacoEditorProvider','canonicalPath','IContextKeyService',`return class Provider extends MonacoEditorProvider {${method}}`)(BaseProvider,canonicalPath,IContextKeyService);
const outcomes=[];
for(const [name,enabled,path,fail,expectCleanup] of [['canonical rejected',true,'file:///workspace/repo/a.ts',true,true],['ordinary disabled',false,'file:///workspace/repo/a.ts',true,false],['noncanonical enabled',true,'file:///outside/a.ts',true,false],['canonical success',true,'file:///workspace/repo/a.ts',false,false]]){
 let modelDisposals=0,contextDisposals=0;const notices=[];
 const registry=new ReferenceCollection(()=>({canvasSourceReferenceSafety:true,dispose(){modelDisposals++;}}));
 const ref=await registry.acquire(path);const counted=new DisposableCollection(ref);
 const context={dispose(){contextDisposals++;}};const p=new Provider();Object.assign(p,{overrides:[[IContextKeyService,context]],counted,sourceSession:{enabled,notify(...args){notices.push(args);}}});
 let result,error;try{result=await p.doCreateEditor(path,async()=>{if(fail)throw Object.assign(Error('fixture init failure'),{code:'stale_source'});return 'editor';});}catch(e){error=e.code;}
 const passed=modelDisposals===(expectCleanup?1:0)&&contextDisposals===(expectCleanup?1:0)&&notices.length===(expectCleanup?1:0)&&(fail?error==='stale_source':result==='editor');
 outcomes.push({name,passed,modelDisposals,contextDisposals,notices,result,error});counted.dispose();registry.dispose();
}
const report={sourceRevision:'2399371adcb3304bf8c0b208ed4e34d0158aade2',sourceSha256:createHash('sha256').update(source).digest('hex'),boundary:'Exact provider override method; real ReferenceCollection/DisposableCollection; parent factory/context fixtures. No browser or actual native control.',outcomes,passed:outcomes.every(x=>x.passed)};
await writeFile(base+'/provider-cleanup-result.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));process.exitCode=report.passed?0:1;
