import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const phase=process.argv[2];
assert.ok(['before','after'].includes(phase));
const root='/tmp/canvas-source-runtime-review-94e7ef0';
const modulePath=resolve(root,phase,'index.js');
const R=await import(pathToFileURL(modulePath));
const scope={tenantId:'tenant',roomId:'room',workspaceId:'workspace'};
const revision={id:'revision-1',scope,sequence:1,writerEpoch:1};
const digest=await R.manifestHash(scope,[]);
const commit={schemaVersion:2,receipt:{operationId:'operation-1',revision,durability:'committed'},update:R.encodeUpdate(new Uint8Array([0,0])),files:[],manifestHash:digest};
const page={schemaVersion:2,scope,afterSequence:0,throughSequence:1,headRevision:revision,commits:[commit]};
const ack={schemaVersion:2,scope,revision,manifestHash:digest,state:'projected'};
const projection={schemaVersion:2,scope,sourceRevision:revision,state:'pending',acknowledgment:ack};
const clone=value=>JSON.parse(JSON.stringify(value));
const cases=[
 {name:'valid_complete_page',accept:true,kind:'page',value:clone(page)},
 {name:'valid_truncated_page',accept:true,kind:'page',value:{...clone(page),headRevision:{...revision,id:'revision-2',sequence:2}}},
 {name:'valid_historical_projection',accept:true,kind:'projection',value:{...clone(projection),acknowledgment:{...ack,revision:{...revision,id:'genesis',sequence:0}}}},
 {name:'valid_ready_projection',accept:true,kind:'projection',value:{...clone(projection),state:'ready'}},
 {name:'tail_head_id_mismatch',accept:false,kind:'page',value:{...clone(page),headRevision:{...revision,id:'other-revision'}}},
 {name:'tail_head_writer_epoch_mismatch',accept:false,kind:'page',value:{...clone(page),headRevision:{...revision,writerEpoch:2}}},
 {name:'truncated_head_reuses_earlier_revision_id',accept:false,kind:'page',value:{...clone(page),headRevision:{...revision,sequence:2}}},
 {name:'projection_ack_from_future_sequence',accept:false,kind:'projection',value:{...clone(projection),acknowledgment:{...ack,revision:{...revision,id:'future-revision',sequence:2}}}},
 {name:'projection_same_sequence_wrong_id',accept:false,kind:'projection',value:{...clone(projection),acknowledgment:{...ack,revision:{...revision,id:'other-revision'}}}},
 {name:'projection_same_sequence_wrong_epoch',accept:false,kind:'projection',value:{...clone(projection),acknowledgment:{...ack,revision:{...revision,writerEpoch:2}}}},
 {name:'projection_older_ack_reuses_current_revision_id',accept:false,kind:'projection',value:{...clone(projection),acknowledgment:{...ack,revision:{...revision,sequence:0}}}}
];
const results=[];
for(const c of cases){
 let accepted=false,error=null;
 try{(c.kind==='page'?R.decodeCommitPage:R.decodeProjection)(c.value);accepted=true;}
 catch(e){error={name:e.name,code:e.code,message:e.message};}
 results.push({name:c.name,expectedAccepted:c.accept,accepted,passed:accepted===c.accept,input:c.value,error});
}
const byteChecks=[];
for(const entry of [
 {name:'literal_BOM_astral_CRLF_bytes',bytes:[239,187,191,97,240,159,152,128,13,10],text:'a😀\n',eol:'crlf',utf8Bom:true},
 {name:'literal_LF_without_BOM',bytes:[97,240,159,152,128,10],text:'a😀\n',eol:'lf',utf8Bom:false},
 {name:'BOM_only_with_explicit_CRLF_policy',bytes:[239,187,191],text:'',eol:'crlf',utf8Bom:true}
]){
 const imported=R.importUtf8(Uint8Array.from(entry.bytes),entry.eol);
 assert.deepEqual(imported,{text:entry.text,eol:entry.eol,utf8Bom:entry.utf8Bom});
 assert.deepEqual([...R.renderText(entry.text,{eol:entry.eol,utf8Bom:entry.utf8Bom})],entry.bytes);
 byteChecks.push({name:entry.name,passed:true});
}
const report={phase,commit:phase==='before'?'94e7ef00abed745074f0dfdb02b02576a0379900':'a7b85368adf7a6bdec74ba47662960f49c1d0e3b',reviewer:'V',boundary:'Actual committed shared codecs using installed Yjs13.6.33. No source service, transport, database or editor/runtime qualification.',moduleSha256:createHash('sha256').update(await readFile(modulePath)).digest('hex'),cases:results,byteChecks,failed:results.filter(x=>!x.passed).map(x=>x.name)};
report.passed=report.failed.length===0;
await writeFile(resolve(root,`${phase}.json`),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({phase,passed:report.passed,cases:results.length,byteChecks:byteChecks.length,failed:report.failed}));
process.exitCode=report.passed?0:1;
