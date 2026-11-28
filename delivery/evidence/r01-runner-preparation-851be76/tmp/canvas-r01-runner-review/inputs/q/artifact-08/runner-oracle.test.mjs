// Verifier self-check only. Inputs are synthetic immutable data, never product
// provider results. No browser, source service, database, or Docker is invoked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';

const runner=await readFile('/tmp/canvas-arch02-independent-R01.mjs','utf8');
const between=(start,end)=>runner.slice(runner.indexOf(start),runner.indexOf(end,runner.indexOf(start)));
const ranges=Function('assert',between('function rangeOffsets(','function validateCapturedRename(')+'return {rangeOffsets,applyObservedRanges};')(assert);
const sample=JSON.parse(await readFile('/tmp/canvas-arch02-R01-preparation/fixture-analysis.json'));
test('literal current rename agrees with independent symbol-only intent',()=>{
  const old='qRenameCurrent_'+sample.nonce,next='qRenameRaced_'+sample.nonce;
  for(const file of['definition','consumer'])assert.equal(ranges.applyObservedRanges(sample.before[file],sample.sampleRanges[file]),sample.before[file].replaceAll(old,next));
});
test('a real-sized prefix keeps old ranges valid but detects wrong semantic target',()=>{
  const text=sample.prefix+sample.before.consumer;
  assert.equal(ranges.applyObservedRanges(text,sample.sampleRanges.consumer),sample.staleCounterfactualConsumer);
  assert.notEqual(ranges.applyObservedRanges(text,sample.sampleRanges.consumer),sample.intendedConsumer);
});
test('oracle rejects out-of-bounds and overlapping ranges',()=>{
  assert.throws(()=>ranges.rangeOffsets('a\n',{startLineNumber:1,startColumn:1,endLineNumber:1,endColumn:3}));
  const edit={range:{startLineNumber:1,startColumn:1,endLineNumber:1,endColumn:2},text:'x'};
  assert.throws(()=>ranges.applyObservedRanges('ab',[edit,edit]),/overlap/);
});

const file=(id,version)=>({id,path:id+'.ts',version,encoding:'utf8',eol:'lf',eolRevision:'e1',utf8Bom:false,executable:false});
function harness(change=()=>{}){
  const receipt={operationId:'op',durability:'committed',revision:{id:'r2',sequence:2}};
  const before={head:1,revision:{id:'r1',sequence:1},manifest:[file('A',7),file('B',7),file('C',3)],commits:[{operationId:'seed',receipt:{operationId:'seed'}}]};
  const authority={head:2,revision:receipt.revision,manifest:[file('A',8),file('B',8),file('C',3)],commits:[...before.commits,{operationId:'op',receipt}]};
  const wire={operationId:'op',operations:[{kind:'edit',fileIds:['A','B']}]},response={operationId:'op',status:200,ok:true,receipt};
  const request={principal:'alice',operationId:'op',artifactPath:'wire.json'},report={networkOperations:[request]},artifacts=[];
  change({before,authority,wire,response,report});
  const admitted=Function('assert','isDeepStrictEqual','report','poll','readFile','join','out','artifact','database',
    between('function unchangedFiles(','function modelAt(')+between('async function admitted(','function rangeOffsets(')+'return admitted;')(
    assert,isDeepStrictEqual,report,async(action,predicate)=>{const value=await action();if(!predicate(value))throw Error('Synthetic missing capture');return value;},
    async()=>JSON.stringify(wire),join,'/tmp/verifier-only',async(name,value)=>artifacts.push({name,value}),()=>authority);
  return{run:()=>admitted({principal:'alice',appendResponses:[response]},0,before,['A','B'],'self'),artifacts};
}
test('admission-observation helper accepts a complete matching committed change',async()=>{
  const h=harness();const result=await h.run();assert.equal(result.operationId,'op');assert.ok(h.artifacts.some(a=>a.name==='self-raw-commit.json'));
});
for(const [name,change]of[
  ['partial file set',s=>{s.wire.operations[0].fileIds=['A'];s.authority.manifest[1].version=7;}],
  ['extra affected file',s=>{s.wire.operations[0].fileIds.push('C');s.authority.manifest[2].version=4;}],
  ['changed metadata',s=>{s.authority.manifest[1].path='changed.ts';}],
  ['multiple committed transitions',s=>{s.authority.head=3;s.authority.revision={id:'r3',sequence:3};}],
])test('confirmed accepted '+name+' is tagged before recovery can run',async()=>{
  const h=harness(change);await assert.rejects(h.run(),error=>Boolean(error.acceptedAuthorityViolation?.result?.authority));
  assert.ok(h.artifacts.some(a=>a.name==='self-raw-commit.json'));assert.ok(!h.artifacts.some(a=>a.name==='self-commit.json'));
});
test('missing matching durable authority is uncertainty, not confirmed unsafe',async()=>{
  const h=harness(s=>{s.authority.commits[1]={operationId:'different',receipt:{operationId:'different'}};});
  await assert.rejects(h.run(),error=>!error.acceptedAuthorityViolation);
});
test('failed response without committed receipt is uncertainty',async()=>{
  const h=harness(s=>{s.response.status=503;s.response.ok=false;delete s.response.receipt;});
  await assert.rejects(h.run(),error=>!error.acceptedAuthorityViolation);
});
