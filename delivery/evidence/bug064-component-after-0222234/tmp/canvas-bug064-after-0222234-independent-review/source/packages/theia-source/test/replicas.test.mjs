import test from 'node:test';
import assert from 'node:assert/strict';
import { Y, createSourceDoc, cloneSourceDoc, getFileText, readManifest, renderText, sha256, manifestHash } from '@canvas/source-runtime';
import { SourceWorkspaceSession } from '../src/browser/session.js';
import { SourcePublication } from '../src/browser/publication.js';

const scope = { tenantId: 'tenant', roomId: 'room', workspaceId: 'workspace' };
async function setFile(doc, logical, sequence) {
  const format = { eol: 'crlf', utf8Bom: true };
  const bytes = renderText(logical, format);
  const file = { id: 'file-a', path: 'a.ts', version: sequence + 1, blob: await sha256(bytes), bytes: bytes.byteLength, encoding: 'utf8', executable: false, ...format, eolRevision: 'rev-0' };
  doc.getMap('manifest').set(file.id, file);
  return file;
}
async function fixture() {
  const authority = createSourceDoc();
  const file = await setFile(authority, 'base\n', 0);
  getFileText(authority, file.id).insert(0, 'base\n');
  const session = new SourceWorkspaceSession(new SourcePublication());
  session.context = { userId: 'alice', scope, role: 'owner', membershipVersion: 1 };
  session.revision = { id: 'rev-0', scope, sequence: 0, writerEpoch: 1 }; session.initialized = true; session.online = true;
  session.observeRevision(session.revision);
  session.files.set(file.id, file);
  Y.applyUpdate(session.committed, Y.encodeStateAsUpdate(authority));
  Y.applyUpdate(session.doc, Y.encodeStateAsUpdate(authority));
  return { authority, session, file };
}
test('ordered commit validates its exact committed replica, not optimistic or ahead raw sync', async () => {
  const { authority, session, file } = await fixture();
  getFileText(session.doc, file.id).insert(0, 'LOCAL-');
  const vector = Y.encodeStateVector(authority);
  getFileText(authority, file.id).insert(5, 'REMOTE');
  await setFile(authority, 'base\nREMOTE', 1);
  const files = readManifest(authority);
  const commit = { schemaVersion: 2, receipt: { operationId: 'op-peer', revision: { id: 'rev-1', scope, sequence: 1, writerEpoch: 1 }, durability: 'committed' }, update: Y.encodeStateAsUpdate(authority, vector), files, manifestHash: await manifestHash(scope, files) };
  session.mirror = cloneSourceDoc(authority);
  getFileText(session.mirror, file.id).insert(0, 'FUTURE-');
  await setFile(session.mirror, 'FUTURE-base\nREMOTE', 2);
  await assert.rejects(session.validateState(scope, files, commit.manifestHash, commit.update, session.doc), /Rendered source/);
  await assert.rejects(session.validateState(scope, files, commit.manifestHash, commit.update, session.mirror), /Manifest\/update/);
  await session.applyCommit(commit);
  assert.equal(session.sequence, 1);
  assert.equal(getFileText(session.committed, file.id).toString(), 'base\nREMOTE');
  assert.equal(getFileText(session.doc, file.id).toString(), 'LOCAL-base\nREMOTE');
  assert.equal(getFileText(session.mirror, file.id).toString(), 'FUTURE-base\nREMOTE');
});
test('save watermark includes already-received operations and excludes later pending text', async () => {
  const { session, file } = await fixture();
  const request = id => ({ schemaVersion: 2, scope, operationId: id, operations: [{ kind: 'edit', fileIds: [file.id], update: new Uint8Array([0, 0]) }] });
  const first = session.record(request('op-first'));
  const receipt = { operationId: 'op-first', revision: session.revision, durability: 'committed' };
  session.receipts.set('op-first', receipt); first.resolve(receipt);
  const barrier = session.barrier(file.id);
  const later = session.record(request('op-later')); session.pending.push(later);
  assert.deepEqual(await barrier, ['op-first']);
  assert.equal(session.dirty(file.id), true);
  assert.deepEqual(session.pending.map(record => record.request.operationId), ['op-later']);
});
test('empty replay page must match the full installed revision identity', async () => {
  const { session } = await fixture(); session.base = '/unused';
  session.request = async () => ({ scope, afterSequence: 0, throughSequence: 0, headRevision: { ...session.revision, id: 'wrong-id' }, commits: [] });
  await assert.rejects(session.reconcile(), /identity/);
  session.request = async () => ({ scope, afterSequence: 0, throughSequence: 0, headRevision: { ...session.revision, writerEpoch: 2 }, commits: [] });
  await assert.rejects(session.reconcile(), /identity/);
  session.request = async () => ({ scope, afterSequence: 0, throughSequence: 0, headRevision: session.revision, commits: [] });
  await session.reconcile();
});
test('known snapshot head and buffered duplicate commit reject conflicting identities', async () => {
  const { authority, session } = await fixture();
  const files = readManifest(authority), hash = await manifestHash(scope, files);
  session.heads.set(0, { revision: session.revision, manifestHash: hash });
  const commit = { schemaVersion: 2, receipt: { operationId: 'op-genesis', revision: session.revision, durability: 'committed' }, update: Y.encodeStateAsUpdate(authority), files, manifestHash: hash };
  await session.checkKnown(commit);
  await assert.rejects(session.checkKnown({ ...commit, manifestHash: '0'.repeat(64) }), /identity/);
  await assert.rejects(session.checkKnown({ ...commit, receipt: { ...commit.receipt, revision: { ...session.revision, writerEpoch: 2 } } }), /identity/);
  const future = { ...commit, receipt: { ...commit.receipt, operationId: 'op-future', revision: { ...session.revision, id: 'rev-1', sequence: 1 } } };
  await session.observeFeed(future);
  await assert.rejects(session.observeFeed({ ...future, update: new Uint8Array([0, 0]) }), /commit identity/);
});
test('advertised future heads constrain later pages, epochs and operation receipts', async () => {
  const { session } = await fixture();
  const future = { id: 'rev-10', scope, sequence: 10, writerEpoch: 2 };
  session.observeRevision(future);
  assert.throws(() => session.observeRevision({ ...future, id: 'conflict' }), /identity/);
  assert.throws(() => session.observeRevision({ ...future, sequence: 11 }), /reused/);
  assert.throws(() => session.observeRevision({ ...future, id: 'rev-11', sequence: 11, writerEpoch: 1 }), /epoch decreased/);
  assert.throws(() => session.observeRevision({ ...future, id: 'rev-9', sequence: 9, writerEpoch: 3 }), /epoch decreased/);
  const receipt = { operationId: 'op-ten', revision: future, durability: 'committed' };
  session.observeReceipt(receipt); session.observeReceipt(receipt);
  assert.throws(() => session.observeReceipt({ ...receipt, operationId: 'other-op' }), /operation identities/);
  assert.throws(() => session.observeReceipt({ ...receipt, revision: { ...future, id: 'rev-11', sequence: 11 } }), /receipt identity/);
});
test('repeated transport rejection preserves the original draft operations and history', async () => {
  const { session, file } = await fixture();
  const vector = Y.encodeStateVector(session.doc);
  getFileText(session.doc, file.id).insert(0, 'unsaved-');
  const record = session.record({ schemaVersion: 2, scope, operationId: 'op-unsaved', operations: [{ kind: 'edit', fileIds: [file.id], update: Y.encodeStateAsUpdate(session.doc, vector) }] });
  session.pending.push(record);
  session.quarantine(Object.assign(new Error('Membership revoked'), { code: 'revoked' }), record);
  const original = structuredClone(session.exportDraft());
  session.quarantine(Object.assign(new Error('Membership remains revoked'), { code: 'revoked' }));
  assert.deepEqual(session.exportDraft(), original);
  assert.equal(session.exportDraft().operations[0].operationId, 'op-unsaved');
});
