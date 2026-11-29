import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { initialState, reduce, restore, latestOutput, attemptState, readiness } from './source/apps/interaction-prototype/src/model.mjs';
const rows=[];const card=(s,id)=>s.cards.find(x=>x.id===id),act=(s,type,data={})=>reduce(s,{type,...data});
function run(name,fn){fn();rows.push({name,passed:true});}
function start(s,id){return act(s,'RUN',{cardId:id,accept:true});}
function finish(s,id){return act(s,'COMPLETE',{cardId:id,attemptId:card(s,id).attempts.at(-1).id});}
function publish(s,id){return act(finish(start(s,id),id),'PUBLISH',{cardId:id});}
run('two fictional humans and two simulated agents complete a deliberate fixture handoff',()=>{
 let s=publish(initialState(),'api-card');const output=latestOutput(s,'api-card');
 s=act(s,'CONNECT',{source:'api-card',target:'ui-card'});assert.equal(card(s,'ui-card').attempts.length,0);
 s=act(s,'PERSPECTIVE',{value:'bob'});assert.equal(readiness(s,card(s,'ui-card')).needsAcceptance,true);
 s=act(s,'ACCEPT_INPUT',{cardId:'ui-card'});assert.equal(card(s,'ui-card').attempts.length,0);
 s=start(s,'ui-card');const received=card(s,'ui-card').attempts[0];assert.equal(received.initiatedBy,'bob');assert.equal(received.inputs.at(-1).artifactId,output.id);
 s=finish(s,'ui-card');s=act(s,'PUBLISH',{cardId:'ui-card'});s=act(s,'PREPARE_REVIEW',{cardId:'ui-card'});s=act(s,'REVIEW_ACCEPT',{cardId:'ui-card'});
 assert.equal(s.cards.map(c=>c.attempts.length).join(','),'1,1');assert.equal(card(s,'ui-card').review.accepted,true);assert.equal(latestOutput(s,'ui-card').fixture,true);
});
run('explicit producer rerun and future-draft updates preserve an active consumer context',()=>{
 let s=publish(initialState(),'api-card');s=act(s,'CONNECT',{source:'api-card',target:'ui-card'});s=act(s,'PERSPECTIVE',{value:'bob'});s=start(s,'ui-card');const pinned=structuredClone(card(s,'ui-card').attempts[0]);
 s=act(s,'PERSPECTIVE',{value:'alice'});s=publish(s,'api-card');assert.deepEqual(card(s,'ui-card').attempts[0],pinned);
 s=act(s,'PERSPECTIVE',{value:'bob'});s=act(s,'UPDATE_INPUT',{cardId:'ui-card',inputId:card(s,'ui-card').inputs.at(-1).id});s=act(s,'ACCEPT_INPUT',{cardId:'ui-card'});s=act(s,'TEAM_EDIT');assert.deepEqual(card(s,'ui-card').attempts[0],pinned);assert.equal(card(s,'ui-card').attempts.length,1);
});
run('cancelled attempt ignores its delayed completion without publishing output',()=>{
 let s=start(initialState(),'api-card');const id=card(s,'api-card').attempts[0].id;s=act(s,'CANCEL',{cardId:'api-card'});const before=structuredClone(s);s=act(s,'COMPLETE',{cardId:'api-card',attemptId:id});assert.deepEqual(s,before);assert.equal(card(s,'api-card').capture,null);
});
run('completion for a previous attempt cannot complete a replacement attempt',()=>{
 let s=start(initialState(),'api-card');const id=card(s,'api-card').attempts[0].id;s=act(s,'CANCEL',{cardId:'api-card'});s=start(s,'api-card');const before=structuredClone(s);s=act(s,'COMPLETE',{cardId:'api-card',attemptId:id});assert.deepEqual(s,before);assert.equal(attemptState(card(s,'api-card')),'running');
});
run('control transfer retains approval initiator and explicit permission boundary',()=>{
 let s=act(initialState(),'SCENARIO',{cardId:'api-card',value:'approval'});s=finish(start(s,'api-card'),'api-card');s=act(s,'TRANSFER',{cardId:'api-card',to:'bob'});s=act(s,'PERSPECTIVE',{value:'bob'});assert.throws(()=>act(s,'APPROVE',{cardId:'api-card'}),/initiator/);assert.equal(card(s,'api-card').attempts[0].initiatedBy,'alice');
});
run('presentation, file attachment, context links, comments and team edits never start attempts',()=>{
 let s=initialState();s=act(s,'ADD_WORK',{actor:'terminal'});s=act(s,'ADD_RESOURCE',{fileId:'tests'});s=act(s,'CONNECT',{source:s.resources[0].id,target:'api-card'});s=act(s,'CONNECT',{source:'api-card',target:'ui-card'});s=act(s,'MOVE',{id:'api-card',position:{x:150,y:200}});s=act(s,'TAB',{cardId:'api-card',value:'preview'});s=act(s,'COMMENT',{cardId:'api-card',text:'Check the exact selected output.'});s=act(s,'TEAM_EDIT');s=act(s,'REMOVE_VIEW',{cardId:'api-card'});s=act(s,'RESTORE_VIEW',{cardId:'api-card'});assert.ok(s.cards.every(c=>c.attempts.length===0));assert.equal(Object.keys(s.artifacts).length,0);
});
run('duplicate connection is idempotent and never creates duplicate required inputs',()=>{let s=act(initialState(),'CONNECT',{source:'api-card',target:'ui-card'});const before=structuredClone(s);s=act(s,'CONNECT',{source:'api-card',target:'ui-card'});assert.deepEqual(s,before);});
run('failure and unknown scenarios produce no autonomous artifact or recipient attempt',()=>{
 for(const value of ['failure','unknown']){let s=act(initialState(),'SCENARIO',{cardId:'api-card',value});s=finish(start(s,'api-card'),'api-card');assert.equal(Object.keys(s.artifacts).length,0);assert.equal(card(s,'api-card').capture,null);assert.equal(card(s,'ui-card').attempts.length,0);}
});
run('reload preserves active attempt identity and unknown observation without another start',()=>{
 for(const value of ['normal','unknown']){let s=act(initialState(),'SCENARIO',{cardId:'api-card',value});s=start(s,'api-card');if(value==='unknown')s=finish(s,'api-card');const r=restore(JSON.stringify(s));assert.equal(r.recovered,false);assert.deepEqual(r.state,s);assert.equal(card(r.state,'api-card').attempts.length,1);}
});
run('viewer cannot create, mutate context, transfer, comment or accept fixture changes',()=>{const s=act(initialState(),'PERSPECTIVE',{value:'viewer'});for(const action of [{type:'ADD_WORK'},{type:'ATTACH_FILE',cardId:'api-card',fileId:'tests'},{type:'TRANSFER',cardId:'api-card',to:'bob'},{type:'COMMENT',cardId:'api-card',text:'x'},{type:'REVIEW_ACCEPT',cardId:'api-card'}]){assert.throws(()=>reduce(s,action),/read-only/);}assert.ok(s.cards.every(c=>c.attempts.length===0));});
writeFileSync(process.argv[2],JSON.stringify({boundary:'Pure fixture model; no actual collaborators, agents, source writes, server, browser or runtime.',count:rows.length,pass:rows.length,fail:0,controls:rows},null,2)+'\n');console.log(JSON.stringify({controls:rows.length,pass:rows.length,fail:0}));
