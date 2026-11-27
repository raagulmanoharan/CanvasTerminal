import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import * as R from '../index.js';
const scope = { tenantId:'tenant', roomId:'room', workspaceId:'workspace' };
const submission = {schemaVersion:2,scope,operationId:'op',operations:[{kind:'edit',fileIds:['f'],update:new Uint8Array([0,0])}]};
test('wire updates roundtrip and reject noncanonical encodings and trusted fields',()=>{
  assert.deepEqual(R.decodeSubmission(R.encodeSubmission(submission)),submission);
  for(const update of ['AA','AA-_','AB==','A A==','%%%']) assert.throws(()=>R.decodeUpdate(update));
  for(const extra of [{writerEpoch:1},{requestHash:'a'.repeat(64)},{extra:true}]) assert.throws(()=>R.decodeSubmission({...R.encodeSubmission(submission),...extra}));
  assert.throws(()=>R.decodeSubmission({...R.encodeSubmission(submission),operations:[]}));
});
test('create rejects caller BOM and requires explicit text EOL',()=>{
  const create={kind:'create',fileId:'f',path:'x.ts',blob:'a'.repeat(64),encoding:'utf8',executable:false,eol:'lf'};
  for(const op of [{...create,utf8Bom:true},{...create,eol:undefined},{...create,encoding:'binary'}]) assert.throws(()=>R.decodeSubmission({...submission,operations:[op]}));
});
test('logical hash normalizes guard order but preserves operation order',async()=>{
  const a={...submission,preconditions:[{fileId:'b',expectedVersion:1},{fileId:'a',expectedVersion:2}]};
  assert.equal(await R.logicalRequestHash(a),await R.logicalRequestHash({...a,preconditions:[...a.preconditions].reverse()}));
  const b={...submission,operations:[{kind:'mode',fileId:'f',expectedVersion:1,executable:true},{kind:'mode',fileId:'g',expectedVersion:1,executable:false}]};
  assert.notEqual(await R.logicalRequestHash(b),await R.logicalRequestHash({...b,operations:[...b.operations].reverse()}));
  assert.equal(await R.sha256(new TextEncoder().encode('abc')),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
test('byte formats preserve UTF8/BOM/CRLF, empty and no-newline policy',()=>{
  for(const value of ['', 'abc', '\uFEFF','\uFEFFa😀\r\nb\r\n','a😀\nb']) {
    const bytes=new TextEncoder().encode(value), format=R.importUtf8(bytes);
    assert.deepEqual(R.renderText(format.text,format),bytes);
  }
  assert.equal(R.importUtf8(new Uint8Array(),'crlf').eol,'crlf');
  for(const value of ['a\r','a\r\nb\n','\uFEFF\uFEFFa']) assert.throws(()=>R.importUtf8(new TextEncoder().encode(value)));
  assert.throws(()=>R.importUtf8(new Uint8Array([0xff])));
  assert.throws(()=>R.validateLogicalText('\uD800'));
  assert.throws(()=>R.validateLogicalText('\uFEFFnew'));
  assert.equal(R.normalizeInsertedText('😀\r\nx'),'😀\nx');
});
test('read-only layout helpers preserve stable file text across clones',()=>{
  const doc=R.createSourceDoc();doc.getText(R.fileTypeName('f')).insert(0,'😀\nx');
  const clone=R.cloneSourceDoc(doc);assert.equal(R.getFileText(clone,'f').toString(),'😀\nx');assert.equal(clone.gc,false);
  assert.throws(()=>R.getFileText(clone,'absent'));
  assert.deepEqual([...clone.share.keys()].sort(),['file:f','manifest','tombstones']);
  doc.getMap(R.ROOT_MANIFEST).set('empty',{id:'empty',encoding:'utf8'});
  const emptyClone=R.cloneSourceDoc(doc);
  assert.equal(R.getFileText(emptyClone,'empty').length,0);
});
test('commit-page cursor and projection discriminants fail closed',()=>{
  const revision={id:'r',scope,sequence:1,writerEpoch:1};
  const commit={schemaVersion:2,receipt:{operationId:'op',revision,durability:'committed'},update:'AAA=',files:[],manifestHash:'a'.repeat(64)};
  const page={schemaVersion:2,scope,afterSequence:0,throughSequence:1,headRevision:revision,commits:[commit]};
  assert.equal(R.decodeCommitPage(page).commits.length,1);
  assert.throws(()=>R.decodeCommitPage({...page,commits:[]}));
  assert.throws(()=>R.decodeCommitPage({...page,throughSequence:3}));
  assert.throws(()=>R.decodeCommitPage({...page,headRevision:{...revision,id:'other'}}));
  assert.throws(()=>R.decodeCommitPage({...page,headRevision:{...revision,writerEpoch:2}}));
  assert.throws(()=>R.decodeCommitPage({...page,headRevision:{...revision,sequence:2}}));
  assert.throws(()=>R.decodeProjection({schemaVersion:2,scope,sourceRevision:revision,state:'ready',acknowledgment:null}));
  const ack={schemaVersion:2,scope,revision,manifestHash:'a'.repeat(64),state:'projected'};
  for(const bad of [{...revision,sequence:2},{...revision,id:'other'},{...revision,writerEpoch:2}]) assert.throws(()=>R.decodeProjection({schemaVersion:2,scope,sourceRevision:revision,state:'pending',acknowledgment:{...ack,revision:bad}}));
  assert.throws(()=>R.decodeResult({ok:false,error:{code:'storage_unavailable',retryable:true,message:'Unavailable'},value:commit},R.decodeCommit));
});
