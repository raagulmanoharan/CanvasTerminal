import test from 'node:test';
import assert from 'node:assert/strict';
import {LIMITS,encodeCommitPage} from '@canvas/source-runtime';
import {commitPageBudget} from '../src/candidate.js';
test('a retained commit reserves later head growth, including an exact-cap old envelope',()=>{
  const scope={tenantId:'t',roomId:'r',workspaceId:'w'},revision={id:'11111111-1111-1111-1111-111111111111',scope,sequence:9,writerEpoch:9};
  const commit={schemaVersion:2,receipt:{operationId:'op',revision,durability:'committed'},update:new Uint8Array(),files:[],manifestHash:'a'.repeat(64)};
  const page=headRevision=>({schemaVersion:2,scope,afterSequence:8,throughSequence:9,headRevision,commits:[commit]});
  const size=head=>Buffer.byteLength(JSON.stringify({ok:true,value:encodeCommitPage(page(head))}));
  while((LIMITS.pageBytes-size(revision))%4)commit.receipt.operationId+='x';
  commit.update=new Uint8Array((LIMITS.pageBytes-size(revision))/4*3);
  assert.equal(size(revision),LIMITS.pageBytes);
  assert.ok(size({...revision,id:'22222222-2222-2222-2222-222222222222',sequence:10,writerEpoch:10})>LIMITS.pageBytes);
  assert.ok(commitPageBudget(commit)>LIMITS.pageBytes);
  commit.update=commit.update.slice(0,-256);
  assert.ok(commitPageBudget(commit)<=LIMITS.pageBytes);
  assert.ok(size({...revision,id:'r'.repeat(128),sequence:Number.MAX_SAFE_INTEGER,writerEpoch:Number.MAX_SAFE_INTEGER})<=LIMITS.pageBytes);
});
