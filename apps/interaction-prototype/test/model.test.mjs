import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, reduce, restore, readiness, latestOutput, inputInfo, attemptState } from '../src/model.mjs';

const act = (s, type, more = {}) => reduce(s, { type, ...more });
const card = (s, id) => s.cards.find(c => c.id === id);
function produce(s, id = 'api-card') {
  s = act(s, 'RUN', { cardId: id, accept: true });
  s = act(s, 'COMPLETE', { cardId: id, attemptId: card(s,id).attempts.at(-1).id });
  return act(s, 'PUBLISH', { cardId: id });
}

test('connecting, producer completion and publication never launch a recipient', () => {
  let s = initialState();
  s = act(s, 'CONNECT', { source: 'api-card', target: 'ui-card' });
  assert.equal(card(s,'ui-card').attempts.length, 0);
  s = act(s,'PERSPECTIVE',{value:'bob'});
  assert.equal(readiness(s, card(s,'ui-card')).canRun, false);
  assert.throws(() => act(s,'RUN',{cardId:'ui-card',accept:true}), /published output/);
  s = act(s,'PERSPECTIVE',{value:'alice'}); s = produce(s);
  assert.equal(card(s,'ui-card').attempts.length, 0);
  assert.equal(card(s,'ui-card').inputs.at(-1).artifactId, null);
  s = act(s,'PERSPECTIVE',{value:'bob'});
  s = act(s,'UPDATE_INPUT',{cardId:'ui-card',inputId:card(s,'ui-card').inputs.at(-1).id});
  s = act(s,'ACCEPT_INPUT',{cardId:'ui-card'});
  assert.equal(card(s,'ui-card').attempts.length, 0);
  s = act(s,'RUN',{cardId:'ui-card'});
  assert.equal(card(s,'ui-card').attempts.length, 1);
  assert.equal(card(s,'ui-card').attempts[0].inputs.at(-1).artifactId, latestOutput(s,'api-card').id);
});

test('Accept input & Run creates exactly one attempt and duplicate clicks do not launch twice', () => {
  let s = produce(initialState()); s = act(s,'CONNECT',{source:'api-card',target:'ui-card'}); s = act(s,'PERSPECTIVE',{value:'bob'});
  assert.throws(() => act(s,'RUN',{cardId:'ui-card'}), /Accept/);
  s = act(s,'RUN',{cardId:'ui-card',accept:true}); const original = structuredClone(card(s,'ui-card').attempts[0]);
  s = act(s,'RUN',{cardId:'ui-card',accept:true});
  assert.equal(card(s,'ui-card').attempts.length,1);assert.deepEqual(card(s,'ui-card').attempts[0],original);
});

test('producer reruns and explicit draft updates preserve prior attempt context', () => {
  let s = produce(initialState()); const old = latestOutput(s,'api-card');
  s = act(s,'CONNECT',{source:'api-card',target:'ui-card'});s=act(s,'PERSPECTIVE',{value:'bob'});s=act(s,'RUN',{cardId:'ui-card',accept:true});
  const prior = structuredClone(card(s,'ui-card').attempts[0]);
  s=act(s,'PERSPECTIVE',{value:'alice'});s=produce(s);const newer=latestOutput(s,'api-card');assert.notEqual(old.id,newer.id);
  let i=card(s,'ui-card').inputs.at(-1);assert.equal(i.artifactId,old.id);assert.equal(inputInfo(s,i).newer,true);assert.equal(card(s,'ui-card').attempts.length,1);
  s=act(s,'PERSPECTIVE',{value:'bob'});s=act(s,'UPDATE_INPUT',{cardId:'ui-card',inputId:i.id});
  assert.equal(card(s,'ui-card').inputs.at(-1).artifactId,newer.id);assert.equal(card(s,'ui-card').inputs.at(-1).accepted,false);
  assert.deepEqual(card(s,'ui-card').attempts[0],prior);assert.equal(card(s,'ui-card').attempts.length,1);
});

test('file-context updates are selected explicitly and never mutate a running input manifest', () => {
  let s=act(initialState(),'RUN',{cardId:'api-card'});const before=structuredClone(card(s,'api-card').attempts[0].inputs);
  s=act(s,'TEAM_EDIT');const i=card(s,'api-card').inputs[0];assert.equal(inputInfo(s,i).newer,true);assert.equal(i.version,1);
  s=act(s,'UPDATE_INPUT',{cardId:'api-card',inputId:i.id});assert.equal(card(s,'api-card').inputs[0].version,2);assert.deepEqual(card(s,'api-card').attempts[0].inputs,before);
});

test('cycle rejection preserves the original graph and all attempt counts', () => {
  const s=act(initialState(),'CONNECT',{source:'api-card',target:'ui-card'}), before=structuredClone(s);
  assert.throws(()=>act(s,'CONNECT',{source:'ui-card',target:'api-card'}),/cycle/);assert.deepEqual(s,before);
  assert.throws(()=>act(s,'CONNECT',{source:'api-card',target:'api-card'}),/cycle/);
});

test('a placed file card creates a persistent pinned context edge without executing', () => {
  let s=act(initialState(),'ADD_RESOURCE',{fileId:'tests'});const source=s.resources.at(-1).id;
  s=act(s,'CONNECT',{source,target:'api-card'});
  assert.equal(s.edges.at(-1).source,source);assert.equal(card(s,'api-card').inputs.at(-1).sourceId,'tests');assert.equal(card(s,'api-card').attempts.length,0);
  assert.deepEqual(restore(JSON.stringify(s)),{state:s,recovered:false});
});

test('new cards have distinct workspace and preview identities and views do not execute', () => {
  let s=act(initialState(),'ADD_WORK',{actor:'terminal'});assert.equal(new Set(s.cards.map(c=>c.workspaceId)).size,3);assert.equal(new Set(s.cards.map(c=>c.previewId)).size,3);
  const id=s.cards.at(-1).id, preview=card(s,id).previewId;
  s=act(s,'TAB',{cardId:id,value:'preview'});s=act(s,'MOVE',{id,position:{x:200,y:300}});
  assert.equal(card(s,id).previewId,preview);assert.equal(card(s,id).attempts.length,0);
});

test('fixture control transfer is explicit and stale controller actions reject', () => {
  let s=act(initialState(),'TRANSFER',{cardId:'api-card',to:'bob'});assert.equal(card(s,'api-card').controlEpoch,2);
  assert.throws(()=>act(s,'RUN',{cardId:'api-card'}),/Bob controls/);
  s=act(s,'PERSPECTIVE',{value:'bob'});s=act(s,'RUN',{cardId:'api-card'});assert.equal(card(s,'api-card').attempts[0].initiatedBy,'bob');
  const viewer=act(s,'PERSPECTIVE',{value:'viewer'});assert.throws(()=>act(viewer,'RUN',{cardId:'api-card'}),/read-only/);assert.throws(()=>act(viewer,'CONNECT',{source:'api-card',target:'ui-card'}),/read-only/);assert.throws(()=>act(viewer,'MOVE',{id:'api-card',position:{x:0,y:0}}),/read-only/);
});

test('simulated approvals retain initiator/room-owner control and do not start another card', () => {
  let s=act(initialState(),'SCENARIO',{cardId:'api-card',value:'approval'});s=act(s,'RUN',{cardId:'api-card'});s=act(s,'COMPLETE',{cardId:'api-card',attemptId:card(s,'api-card').attempts[0].id});
  assert.equal(attemptState(card(s,'api-card')),'awaiting_approval');const bob=act(s,'PERSPECTIVE',{value:'bob'});assert.throws(()=>act(bob,'APPROVE',{cardId:'api-card'}),/initiator/);
  s=act(s,'APPROVE',{cardId:'api-card'});s=act(s,'COMPLETE',{cardId:'api-card',attemptId:card(s,'api-card').attempts[0].id});
  assert.equal(attemptState(card(s,'api-card')),'succeeded');assert.equal(card(s,'ui-card').attempts.length,0);
});

test('unknown outcome is retained and inspection never relaunches the simulated attempt', () => {
  let s=act(initialState(),'SCENARIO',{cardId:'api-card',value:'unknown'});s=act(s,'RUN',{cardId:'api-card'});s=act(s,'COMPLETE',{cardId:'api-card',attemptId:card(s,'api-card').attempts[0].id});
  assert.throws(()=>act(s,'RUN',{cardId:'api-card'}),/Inspect/);s=act(s,'INSPECT',{cardId:'api-card'});
  assert.equal(card(s,'api-card').attempts.length,1);assert.equal(card(s,'api-card').attempts[0].state,'unknown');assert.equal(card(s,'api-card').attempts[0].observedOutcome,'succeeded');
});

test('removing a canvas view preserves its active attempt and local demo history', () => {
  let s=act(initialState(),'RUN',{cardId:'api-card'}), id=card(s,'api-card').attempts[0].id;
  s=act(s,'REMOVE_VIEW',{cardId:'api-card'});assert.equal(card(s,'api-card').onCanvas,false);assert.equal(card(s,'api-card').attempts[0].id,id);assert.equal(attemptState(card(s,'api-card')),'running');
  s=act(s,'COMPLETE',{cardId:'api-card',attemptId:id});s=act(s,'RESTORE_VIEW',{cardId:'api-card'});assert.equal(card(s,'api-card').onCanvas,true);assert.equal(card(s,'api-card').attempts.length,1);
});

test('stale demo review is rejected without recording a source or review success', () => {
  let s=produce(initialState());s=act(s,'PREPARE_REVIEW',{cardId:'api-card'});s=act(s,'TEAM_EDIT');const before=structuredClone(s);
  assert.throws(()=>act(s,'REVIEW_ACCEPT',{cardId:'api-card'}),/stale/);assert.deepEqual(s,before);assert.equal(card(s,'api-card').review.accepted,false);
});

test('browser-local restoration preserves attempts and rejects corrupt nested records', () => {
  const s=produce(initialState());assert.deepEqual(restore(JSON.stringify(s)),{state:s,recovered:false});
  for(const raw of ['{','{}',JSON.stringify({...s,schemaVersion:2}),JSON.stringify({...s,perspective:'__proto__'}),JSON.stringify({...s,cards:[{...s.cards[0],comments:[{by:'__proto__',text:'x'}]}]}),JSON.stringify({...s,cards:[{...s.cards[0],comments:[{by:'unrecognized',text:'x'}]}]}),JSON.stringify({...s,cards:[{...s.cards[0],attempts:[{state:'running'}]}]})]) assert.equal(restore(raw).recovered,true);
  assert.equal(restore(null).recovered,false);
});
