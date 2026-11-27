import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Y,createSourceDoc,fileTypeName,ROOT_MANIFEST,cloneSourceDoc,sha256,normalizeInsertedText} from '@canvas/source-runtime';
import {Cas} from '../src/cas.js';
import {buildCandidate,loadDoc,applyTextUpdate} from '../src/candidate.js';
const scope={tenantId:'t',roomId:'r',workspaceId:'w'};
async function fixture(t,text='hello😀\n') {
  const directory=await mkdtemp(join(tmpdir(),'canvas-source-unit-'));t.after(()=>rm(directory,{recursive:true,force:true}));
  const cas=new Cas(directory);await cas.initialize();const stored=await cas.put(new TextEncoder().encode(text));
  const row={snapshot:Y.encodeStateAsUpdate(createSourceDoc())};
  const transaction={schemaVersion:2,scope,operationId:'create',operations:[{kind:'create',fileId:'f',path:'file.ts',blob:stored.blob,encoding:'utf8',eol:'lf',executable:false}]};
  const revision={id:'r1',scope,sequence:1,writerEpoch:1};
  const result=await buildCandidate(row,transaction,revision,cas,async()=>{});
  return {doc:loadDoc(result.snapshot),result,cas};
}
function delta(doc,edit){let update;doc.once('update',value=>{update=value;});doc.transact(()=>edit(doc));return update;}
test('whole-structure validation accepts concurrent plain text deltas',async t=>{
  const {doc}=await fixture(t);const a=cloneSourceDoc(doc),b=cloneSourceDoc(doc);
  const ua=delta(a,d=>d.getText(fileTypeName('f')).insert(0,'A'));
  const ub=delta(b,d=>d.getText(fileTypeName('f')).insert(0,'B'));
  applyTextUpdate(doc,{fileIds:['f'],update:ua});applyTextUpdate(doc,{fileIds:['f'],update:ub});
  assert.match(doc.getText(fileTypeName('f')).toString(),/^(AB|BA)hello😀\n$/);
});
test('same-value metadata, hidden deleted roots, rich text and undeclared deletions fail',async t=>{
  const {doc}=await fixture(t);
  for(const edit of [
    d=>d.getMap(ROOT_MANIFEST).set('f',{...d.getMap(ROOT_MANIFEST).get('f')}),
    d=>{const text=d.getText('file:rogue');text.insert(0,'hidden');text.delete(0,6);},
    d=>d.getText(fileTypeName('f')).format(0,1,{bold:true}),
    d=>d.getMap(ROOT_MANIFEST).delete('f'),
  ]) {const client=cloneSourceDoc(doc),update=delta(client,edit);assert.throws(()=>applyTextUpdate(cloneSourceDoc(doc),{fileIds:['f'],update}),{code:'invalid_source_update'});}
});
test('unresolved descendants and unsupported logical formats are rejected',async t=>{
  const {doc}=await fixture(t),client=cloneSourceDoc(doc);
  delta(client,d=>d.getText(fileTypeName('f')).insert(0,'first'));
  const descendant=delta(client,d=>d.getText(fileTypeName('f')).insert(0,'later'));
  assert.throws(()=>applyTextUpdate(cloneSourceDoc(doc),{fileIds:['f'],update:descendant}),{code:'invalid_source_update'});
  for(const text of ['\r','\uFEFF']) {const c=cloneSourceDoc(doc),update=delta(c,d=>d.getText(fileTypeName('f')).insert(0,text));assert.throws(()=>applyTextUpdate(cloneSourceDoc(doc),{fileIds:['f'],update}));}
  // Reject malformed JS input before Yjs's UTF-8 encoder replaces its surrogate.
  assert.throws(()=>normalizeInsertedText('\uD800'));
});
test('empty admitted files reconstruct an editable text root',async t=>{
  const {doc}=await fixture(t,'');assert.equal(doc.getText(fileTypeName('f')).length,0);
  const client=cloneSourceDoc(doc),update=delta(client,d=>d.getText(fileTypeName('f')).insert(0,'x'));
  applyTextUpdate(doc,{fileIds:['f'],update});assert.equal(doc.getText(fileTypeName('f')).toString(),'x');
});
test('new-file text must be collapsed into the final create blob',async t=>{
  const {doc,cas}=await fixture(t),blob=await cas.put(new TextEncoder().encode('initial\n')),client=createSourceDoc();
  client.getText(fileTypeName('created')).insert(0,'unbased edit\n');
  const operations=[{kind:'create',fileId:'created',path:'created.ts',blob:blob.blob,encoding:'utf8',eol:'lf',executable:false},{kind:'edit',fileIds:['created'],update:Y.encodeStateAsUpdate(client)}];
  await assert.rejects(buildCandidate({snapshot:Y.encodeStateAsUpdate(doc)},{schemaVersion:2,scope,operationId:'create-plus-edit',operations},{id:'r2',scope,sequence:2,writerEpoch:1},cas,async()=>{}),{code:'invalid_source_update'});
});
test('CAS rejects corruption under a digest without replacing immutable content',async t=>{
  const {cas}=await fixture(t);const bytes=new TextEncoder().encode('blob');const stored=await cas.put(bytes);assert.equal(stored.blob,await sha256(bytes));assert.deepEqual(await cas.read(stored.blob),bytes);
  await cas.put(bytes);assert.deepEqual(await cas.read(stored.blob),bytes);
  await writeFile(join(cas.directory,stored.blob),'corrupt');
  await assert.rejects(cas.read(stored.blob));await assert.rejects(cas.put(bytes));
});
