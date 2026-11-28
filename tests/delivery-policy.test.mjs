import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { validateBoard, verifyArtifacts, transition, summarize } from '../scripts/lib/delivery-policy.mjs';

const commit = 'a'.repeat(40), otherCommit = 'b'.repeat(40);
function fixture() {
  return { schemaVersion:1,revision:1,metadata:{updatedAt:''},agents:['L','F','V','Q'].map(id=>({id})),columns:[],sprints:[],history:[],bugs:[],risks:[],evidence:[],gates:[],cards:[{
    id:'CID-001',title:'A meaningful increment',status:'ready',owner:'F',reviewer:'V',verifier:'Q',dependsOn:[],scope:['feature'],acceptanceCriteria:['Observed behavior'],requiredChecks:['acceptance'],liveRequirements:[],blocked:null,evidence:[],review:null,verification:null,integratedCommit:null,
  }]};
}
function completed() {
  const b=fixture(),c=b.cards[0];
  c.status='done';c.integratedCommit=commit;
  for(const [id,kind,actor] of [['E-R','review','V'],['E-V','verification','Q'],['E-I','integration','L']]){
    b.evidence.push({id,kind,actor,cardId:c.id,commit,command:'node --test acceptance.test.mjs',result:'passed',exitCode:0,signal:null,truncated:false,boundary:'local',environment:'Node fixture',sourceDirty:false,checks:['acceptance'],artifacts:[{path:'delivery/evidence/example.txt',sha256:'c'.repeat(64)}]});c.evidence.push(id);
  }
  c.review={actor:'V',commit,decision:'approved',evidenceId:'E-R'};
  c.verification={actor:'Q',commit,result:'passed',evidenceId:'E-V'};
  return b;
}
const contains=(board,pattern)=>assert.ok(validateBoard(board).some(e=>pattern.test(e)),validateBoard(board).join('\n'));

test('canonical board has complete references and an honest initial release state',async()=>{
 const b=JSON.parse(await readFile(new URL('../delivery/board.json',import.meta.url),'utf8'));
 assert.deepEqual(validateBoard(b),[]); assert.equal(b.cards.length,53); assert.equal(b.gates.length,10);
 assert.equal(b.metadata.releaseState,'not_ready');
});
test('valid independently reviewed integrated increment is accepted',()=>assert.deepEqual(validateBoard(completed()),[]));
test('does not mutate the source board when transitioning',()=>{
 const b=fixture(); const n=transition(b,{id:'CID-001',to:'building',actor:'L',expectedRevision:1,reason:'Assigned'});
 assert.equal(b.cards[0].status,'ready');assert.equal(n.cards[0].status,'building');assert.equal(n.revision,2);assert.equal(n.history.length,1);
});
test('rejects stale concurrent board updates',()=>assert.throws(()=>transition(fixture(),{id:'CID-001',to:'building',actor:'L',expectedRevision:0,reason:'Assigned'}),/Stale/));
test('only the lead can change canonical delivery state',()=>assert.throws(()=>transition(fixture(),{id:'CID-001',to:'building',actor:'F',expectedRevision:1,reason:'Assigned'}),/Only the lead/));
test('cannot skip review and verification',()=>assert.throws(()=>transition(fixture(),{id:'CID-001',to:'done',actor:'L',expectedRevision:1,reason:'Looks done'}),/Invalid transition/));
test('unverified prerequisites block dependent work',()=>{
 const b=fixture();b.gates.push({id:'G0',status:'not_run',dependsOn:[],evidence:[]});b.cards[0].dependsOn=['G0'];contains(b,/prerequisite G0/);
});
test('reports missing references',()=>{const b=fixture();b.cards[0].dependsOn=['missing'];contains(b,/missing dependency/);});
test('unbounded assignments cannot become active work',()=>{const b=fixture();b.cards[0].scope=[];contains(b,/explicit change scope/);});
test('reports dependency cycles',()=>{const b=fixture();b.cards[0].status='backlog';b.cards[0].dependsOn=['G0'];b.gates.push({id:'G0',status:'not_run',dependsOn:['CID-001'],evidence:[]});contains(b,/cycle/);});
test('rejects self review and verification',()=>{for(const field of ['reviewer','verifier']){const b=fixture();b.cards[0][field]='F';contains(b,/own card/);}});
test('rejects completion without review and verifier evidence',()=>{const b=completed();b.cards[0].review=null;b.cards[0].verification=null;contains(b,/review evidence/);contains(b,/verification evidence/);});
test('cannot attach another cards evidence',()=>{const b=completed();b.evidence[0].cardId='other';contains(b,/belongs to other/);});
test('requires exact integrated-revision acceptance evidence',()=>{const b=completed();b.cards[0].integratedCommit=otherCommit;contains(b,/exact integrated commit/);contains(b,/integrated result/);});
test('different reviewed and verified revisions invalidate approval',()=>{const b=completed();b.cards[0].verification.commit=otherCommit;contains(b,/different revisions/);});
test('dirty source cannot qualify as committed evidence',()=>{const b=completed();for(const e of b.evidence)e.sourceDirty=true;contains(b,/exact integrated commit/);});
test('mocked provider cannot satisfy a live boundary',()=>{const b=completed();b.cards[0].liveRequirements=['e2b'];b.evidence[2].boundary='mock';b.evidence[2].liveBoundaries=['e2b'];contains(b,/live boundary e2b/);});
test('failed acceptance cannot be retried away in evidence',()=>{const b=completed();for(const e of b.evidence)e.result='failed';contains(b,/exact integrated commit/);});
test('blocked state preserves the workflow position and requires a next action',()=>{const b=fixture();b.cards[0].blocked={reason:'No sandbox'};contains(b,/blocker requires/);assert.throws(()=>transition(b,{id:'CID-001',to:'building',actor:'L',expectedRevision:1,reason:'Start'}),/blocker/);});
test('work-in-progress limits are enforced',()=>{const b=fixture();b.columns=[{id:'ready',wipLimit:0}];contains(b,/work-in-progress/);});
test('an open critical defect stops new implementation',()=>{const b=fixture();b.bugs=[{id:'BUG-001',title:'Lost data',owner:'F',severity:'S0',status:'reproduced',blocks:[]}];assert.throws(()=>transition(b,{id:'CID-001',to:'building',actor:'L',expectedRevision:1,reason:'Start'}),/Critical defect/);});
test('a gate cannot pass merely because it has a label',()=>{const b=fixture();b.gates=[{id:'G0',status:'passed',dependsOn:['CID-001'],evidence:[],requiredChecks:['sprint:S0']}];contains(b,/explicit versioned/);contains(b,/prerequisite CID-001/);});
test('rejects unsafe evidence artifact paths',()=>{for(const file of ['/etc/passwd','../escape','https://example.com/log']){const b=completed();b.evidence[0].artifacts[0].path=file;contains(b,/repository-relative/);}});
test('evidence artifacts are checked for existence, corruption and symlink escape',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'canvas-evidence-'));
 const outside=await mkdtemp(path.join(tmpdir(),'canvas-external-'));
 try{
  await writeFile(path.join(root,'report.txt'),'observed result');
  const digest=createHash('sha256').update('observed result').digest('hex');
  const b=fixture();b.evidence=[{id:'E',artifacts:[{path:'report.txt',sha256:digest}]}];
  assert.deepEqual(await verifyArtifacts(b,root),[]);
  await writeFile(path.join(root,'report.txt'),'tampered');assert.match((await verifyArtifacts(b,root)).join(' '),/digest mismatch/);
  await writeFile(path.join(outside,'secret.txt'),'not evidence');await symlink(path.join(outside,'secret.txt'),path.join(root,'escape'));
  b.evidence[0].artifacts=[{path:'escape',sha256:digest}];assert.match((await verifyArtifacts(b,root)).join(' '),/outside repository/);
  b.evidence[0].artifacts=[{path:'missing',sha256:digest}];assert.equal((await verifyArtifacts(b,root)).length,1);
 }finally{await rm(root,{recursive:true,force:true});await rm(outside,{recursive:true,force:true});}
});
test('invalid top-level data gives useful errors instead of crashing',()=>{assert.ok(validateBoard(null).length);assert.ok(validateBoard({schemaVersion:1,revision:1}).length);});
test('status summary distinguishes blocked cards from completed ones',()=>{const b=fixture();b.cards[0].blocked={reason:'Missing provider',owner:'R',nextAction:'Keep live gate blocked',since:'2026-11-27'};const s=summarize(b);assert.equal(s.blocked,1);assert.equal(s.statuses.done,0);});
