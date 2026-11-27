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
