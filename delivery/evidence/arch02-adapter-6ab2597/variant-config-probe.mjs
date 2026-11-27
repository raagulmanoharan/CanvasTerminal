import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const base='/tmp/canvas-arch02-adapter-review-9181e1b/exact/packages/theia-source';
const source=await readFile(base+'/src/node/backend-module.js','utf8');
const sessionSource=await readFile(base+'/src/browser/session.js','utf8');
const {SOURCE_PROOF_VARIANTS}=await import(base+'/src/common/proof-variants.js');
const body=source.slice(source.indexOf('class SourceBackendConfig'),source.indexOf('decorate(injectable(), SourceBackendConfig)'));
const variantMethod=sessionSource.slice(sessionSource.indexOf('  isVariant(name)'),sessionSource.indexOf('  async request('));
const frontend=new Function('return class Frontend {'+variantMethod+'}');
const cases=[
 {name:'default disabled',env:{},expect:{enabled:false,proofInstrumentation:false,proofVariant:'none'}},
 {name:'collaborative default',env:{CANVAS_COLLABORATIVE_SOURCE:'1'},expect:{enabled:true,proofInstrumentation:false,proofVariant:'none'}},
 {name:'armed without variant remains none',env:{CANVAS_COLLABORATIVE_SOURCE:'1',CANVAS_SOURCE_PROOF_INSTRUMENTATION:'1'},expect:{enabled:true,proofInstrumentation:true,proofVariant:'none'}},
 {name:'unarmed mutant rejects',env:{CANVAS_COLLABORATIVE_SOURCE:'1',CANVAS_SOURCE_PROOF_VARIANT:'partial-bulk'},reject:true},
 {name:'unknown mutant rejects',env:{CANVAS_COLLABORATIVE_SOURCE:'1',CANVAS_SOURCE_PROOF_INSTRUMENTATION:'1',CANVAS_SOURCE_PROOF_VARIANT:'unknown'},reject:true},
 ...SOURCE_PROOF_VARIANTS.filter(x=>x!=='none').map(proofVariant=>({name:'armed '+proofVariant,env:{CANVAS_COLLABORATIVE_SOURCE:'1',CANVAS_SOURCE_PROOF_INSTRUMENTATION:'1',CANVAS_SOURCE_PROOF_VARIANT:proofVariant},expect:{enabled:true,proofInstrumentation:true,proofVariant}})),
];
const outcomes=[];
for(const item of cases){
 let configuration,error;
 const process={env:item.env};
 const Config=new Function('process','enabled','SOURCE_PROOF_VARIANTS',body+'return SourceBackendConfig;')(process,()=>process.env.CANVAS_COLLABORATIVE_SOURCE==='1',SOURCE_PROOF_VARIANTS);
 try { new Config().configure({get(route,handler){if(route!=='/__canvas-source/config')throw Error('Unexpected route');handler({}, {set(){return this;},json(value){configuration=value;}});}}); } catch(e){error=e.message;}
 const Client=frontend(),client=new Client();client.configuration=configuration;
 const active=SOURCE_PROOF_VARIANTS.filter(x=>x!=='none'&&client.isVariant(x));
 const expectedActive=item.expect?.proofVariant!=='none'&&item.expect?.proofVariant?[item.expect.proofVariant]:[];
 const passed=item.reject?!!error:!error&&Object.entries(item.expect).every(([k,v])=>configuration[k]===v)&&JSON.stringify(active)===JSON.stringify(expectedActive);
 outcomes.push({name:item.name,configuration,error,active,passed});
}
const report={commit:'9181e1bb8e8ae23466f3be123213980f83a83c40',boundary:'Exact backend configuration class and frontend selector method; synthetic private environment/app response fixtures; no server or browser started.',backendSourceSha256:createHash('sha256').update(source).digest('hex'),sessionSourceSha256:createHash('sha256').update(sessionSource).digest('hex'),outcomes,passed:outcomes.every(x=>x.passed)};
await writeFile('/tmp/canvas-arch02-adapter-review-9181e1b/variant-config-result.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,cases:outcomes.length}));process.exitCode=report.passed?0:1;
