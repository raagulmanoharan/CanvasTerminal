import test from 'node:test';
import assert from 'node:assert/strict';
import { sameScope, sameRoom, requireScope, permits, relativePath, canTransitionAttempt } from '../../packages/contracts/src/index.ts';

test('a request cannot inherit a workspace from current browser focus',()=>{
  const scope={tenantId:'tenant-a',roomId:'room-a',workspaceId:'workspace-a'};
  const context={scope,userId:'u',role:'owner',membershipVersion:1};
  assert.equal(sameScope(scope,{...scope}),true);
  for(const key of Object.keys(scope)){
    const other={...scope,[key]:'other'};
    assert.equal(sameScope(scope,other),false);
    assert.throws(()=>requireScope(context,other),/forbidden/);
  }
});
test('cross-workspace context can retain provenance within a room without retargeting execution',()=>{
  const source={tenantId:'t',roomId:'r',workspaceId:'source'};
  const target={...source,workspaceId:'target'};
  assert.equal(sameRoom(source,target),true);
  assert.equal(sameScope(source,target),false);
  assert.equal(sameRoom(source,{...target,roomId:'other'}),false);
  assert.equal(sameRoom(source,{...target,tenantId:'other'}),false);
});
test('viewer access never grants execution, mutation or approval; editor cannot manage secrets',()=>{
  assert.equal(permits('viewer','read'),true);
  for(const operation of ['edit_source','execute','accept_patch','approve_tool','manage_members','manage_credentials'])assert.equal(permits('viewer',operation),false);
  assert.equal(permits('editor','execute'),true);
  assert.equal(permits('editor','manage_credentials'),false);
  assert.equal(permits('editor','manage_members'),false);
  assert.equal(permits('owner','manage_credentials'),true);
  assert.equal(permits('unknown','read'),false);
});
test('logical paths reject traversal, platform ambiguity, control characters and Git internals',()=>{
  for(const value of ['/etc/passwd','../secret','src/../../a','a//b','a/./b','a/','C:/temp','a\\b','a\u0000b','a\u0085b','a\u009fb','.git/config','src/.GIT/config','e\u0301.txt'])assert.throws(()=>relativePath(value),/Invalid/);
  for(const value of ['src/app.ts','hello world.md','日本語/é.txt'])assert.equal(relativePath(value),value);
});
test('run completion or unknown outcome cannot trigger automatic re-execution',()=>{
  for(const terminal of ['succeeded','failed','cancelled','unknown']){
    assert.equal(canTransitionAttempt(terminal,terminal),true);
    for(const next of ['queued','provisioning','running'])assert.equal(canTransitionAttempt(terminal,next),false);
  }
  assert.equal(canTransitionAttempt('running','awaiting_approval'),true);
  assert.equal(canTransitionAttempt('awaiting_approval','running'),true);
  assert.equal(canTransitionAttempt('running','cancelled'),false);
  assert.equal(canTransitionAttempt('running','cancelling'),true);
  assert.equal(canTransitionAttempt('cancelling','succeeded'),true);
  assert.equal(canTransitionAttempt('running','disconnected'),false);
});
