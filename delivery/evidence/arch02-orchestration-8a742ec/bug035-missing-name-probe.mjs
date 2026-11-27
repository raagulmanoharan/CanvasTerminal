import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sourcePath=process.argv[2],source=await readFile(sourcePath,'utf8');
const ownedText=source.slice(source.indexOf('function owned('),source.indexOf('function imageFor('));
const reconcileText=source.slice(source.indexOf('async function reconcileOwnedResources('),source.indexOf('async function checkPort('));
const runId='arch02-aabbccddee',expected=`${runId}-source`,oldId='a'.repeat(64);
const labels={'org.canvas-ide.proof.run':runId,'org.canvas-ide.proof':'ARCH-02','org.canvas-ide.proof.role':'source'};
function record(name=expected,id=oldId){return {Id:id,Name:`/${name}`,Config:{Labels:labels}};}
async function check(name,records,prior,expectedResult){
 let writes=0;const calls=[];
 const inspect=(kind,key)=>{calls.push({op:'inspect',kind,key});const value=records.find(r=>r.Id===key||r.Name.slice(1)===key);if(!value)throw new Error('Unexpected fixture inspect');return value;};
 const docker=(kind,...args)=>{calls.push({op:'list',kind,args});if(kind!=='container')return '';if(args.includes('{{.ID}}')){if(!args.includes('--no-trunc'))throw new Error('Full IDs required');return records.map(r=>r.Id).join('\n');}return records.map(r=>r.Name.slice(1)).join('\n');};
 const owned=Function('inspect','labelKey',`${ownedText};return owned;`)(inspect,'org.canvas-ide.proof.run');
 const reconcile=Function('docker','owned','writeState',`${reconcileText};return reconcileOwnedResources;`)(docker,owned,async()=>{writes++;});
 const state={runId,proof:'ARCH-02',containers:prior?{source:{...prior}}:{},networks:{},volumes:{}};
 let error=null;try{await reconcile(state);}catch(e){error=e.message;}
 const entry=state.containers.source;
 const passed=expectedResult==='reject' ? /unexpected name/.test(error??'')&&writes===0&&!entry.removedAt : expectedResult==='absent' ? error===null&&writes===1&&Boolean(entry.removedAt) : error===null&&writes===1&&entry?.name===expected&&entry?.id===oldId&&!entry.removedAt;
 return {name,expectedResult,passed,error,writeCallbacks:writes,entry,calls};
}
const cases=[
 await check('missing fixed name with retained live ID',[record(`${runId}-renamed-source`)],{name:expected,id:oldId},'reject'),
 await check('unchanged exact name and ID',[record()],{name:expected,id:oldId},'valid'),
 await check('both fixed name and ID absent',[],{name:expected,id:oldId},'absent'),
 await check('recover exact unrecorded object',[record()],undefined,'valid'),
];
console.log(JSON.stringify({sourcePath,sourceSha256:createHash('sha256').update(source).digest('hex'),scope:'Pure actual helper bodies with injected inspect/list/write callbacks only; no Docker or state-file operations',cases,passed:cases.filter(c=>c.passed).length,failed:cases.filter(c=>!c.passed).length},null,2));
if(cases.some(c=>!c.passed))process.exitCode=1;
