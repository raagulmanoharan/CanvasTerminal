import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const path=process.argv[2]??'/workspace/canvas-ide-integration/scripts/proofs/source-collaboration.mjs';
const src=await readFile(path,'utf8');
const ownedText=src.slice(src.indexOf('function owned('),src.indexOf('function imageFor('));
const reconcileText=src.slice(src.indexOf('async function reconcileOwnedResources('),src.indexOf('async function checkPort('));
const runId='arch02-aabbccddee',expected=`${runId}-source`,renamed=`${runId}-renamed-source`;
const labels={'org.canvas-ide.proof.run':runId,'org.canvas-ide.proof':'ARCH-02','org.canvas-ide.proof.role':'source'};
const records={
 'recorded-id':{Id:'recorded-id',Name:`/${renamed}`,Config:{Labels:labels}},
 [expected]:{Id:'replacement-id',Name:`/${expected}`,Config:{Labels:labels}},
};
const inspected=[];const inspect=(kind,key)=>{inspected.push({kind,key});return records[key];};
const owned=Function('inspect','labelKey',`${ownedText}; return owned;`)(inspect,'org.canvas-ide.proof.run');
const docker=(kind,...args)=>kind==='container'?[expected,renamed].join('\n'):'';
let writes=0;const reconcile=Function('docker','owned','writeState',`${reconcileText}; return reconcileOwnedResources;`)(docker,owned,async()=>{writes++;});
const state={runId,proof:'ARCH-02',containers:{source:{name:expected,id:'recorded-id'}},networks:{},volumes:{}};
let rejected=false,error=null;try{await reconcile(state);}catch(e){rejected=true;error=e.message;}
const result={kind:'pure_current_source_helper_probe',scope:'Injected read-only inspect/list/write callbacks only; no Docker/resources/state files operated',sourcePath:path,sourceSha256:createHash('sha256').update(src).digest('hex'),testedMismatch:'The recorded ID now names a differently named container; the required fixed name exists with a different ID. Both carry the same run/proof/role labels.',expected:'Refuse recorded ID versus actual fixed-name mismatch before cleanup',observedRejected:rejected,error,inspected,writeCallbackCount:writes,resultingSource:state.containers.source,wrongFixedNameIdAccepted:!rejected&&state.containers.source.id==='recorded-id'};
console.log(JSON.stringify(result,null,2));
if(result.wrongFixedNameIdAccepted)process.exitCode=1;
