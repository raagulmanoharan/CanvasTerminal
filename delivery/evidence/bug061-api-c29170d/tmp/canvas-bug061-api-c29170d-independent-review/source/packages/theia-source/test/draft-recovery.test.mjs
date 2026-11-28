// Actual source session, replay validation, Yjs and PendingStore restoration payload.
// Lifecycle has no open editor; transport rejection/storage are controlled component inputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import URI from '@theia/core/lib/common/uri.js';
import { Y, SourceProtocolError, createSourceDoc, getFileText, readManifest, manifestHash, sha256, encodeSubmission, fileTypeName } from '@canvas/source-runtime';
import { SourceWorkspaceSession } from '../src/browser/session.js';
import { SourcePublication } from '../src/browser/publication.js';
const source = await readFile(new URL('../src/browser/lifecycle.js', import.meta.url), 'utf8');
const body = source.slice(source.indexOf('export class SourceLifecycle'), source.indexOf('  install(plan, selections)'));
const Lifecycle = new Function('URI', 'SourceProtocolError', `${body.replace('export class', 'class')} } return SourceLifecycle;`)(URI, SourceProtocolError);
const scope = { tenantId: 'tenant', roomId: 'room', workspaceId: 'workspace' };

async function fixture() {
  const authority = createSourceDoc();
  for (const id of ['pending-file', 'old-deleted', 'kept']) {
    const text = `${id}\n`, bytes = new TextEncoder().encode(text);
    authority.getMap('manifest').set(id, { id, path: `${id}.ts`, version: 1, encoding: 'utf8', executable: false, eol: 'lf', utf8Bom: false, eolRevision: 'r0', blob: await sha256(bytes), bytes: bytes.length });
    getFileText(authority, id).insert(0, text);
  }
  authority.getMap('manifest').delete('old-deleted');
  authority.getMap('tombstones').set('old-deleted', { id: 'old-deleted', path: 'old-deleted.ts', version: 2, deletedAt: 'r0' });
  const base = Y.encodeStateAsUpdate(authority);
  const session = makeSession(base, readManifest(authority));
  session.history('pending-file');
  const local = session.localText('pending-file', [{ start: 0, end: 0, text: 'local recovery\n' }]);
  const expected = session.getText('pending-file').toString(), wire = encodeSubmission(local.request);
  const vector = Y.encodeStateVector(authority);
  authority.getMap('manifest').delete('pending-file');
  authority.getMap('tombstones').set('pending-file', { id: 'pending-file', path: 'pending-file.ts', version: 2, deletedAt: 'r1' });
  const files = readManifest(authority), revision = { id: 'r1', scope, sequence: 1, writerEpoch: 1 };
  const commit = { schemaVersion: 2, receipt: { operationId: 'peer-delete', revision, durability: 'committed' }, files, manifestHash: await manifestHash(scope, files), update: Y.encodeStateAsUpdate(authority, vector) };
  const stored = { schemaVersion: 2, scope, pending: [wire], draft: null };
  return { session, authority, commit, stored, expected, wire, local };
}
function makeSession(update, files) {
  const session = new SourceWorkspaceSession(new SourcePublication());
  session.context = { scope, userId: 'alice', role: 'owner', membershipVersion: 1 };
  session.initialized = true; session.online = false;
  Y.applyUpdate(session.doc, update); Y.applyUpdate(session.committed, update);
  session.files = new Map(files.map(file => [file.id, file]));
  session.revision = { id: 'r0', scope, sequence: 0, writerEpoch: 1 }; session.observeRevision(session.revision);
  return session;
}

test('peer deletion quarantines pending text even when no native binding exists', async () => {
  const f = await fixture(); const written = [];
  f.session.store = { write: async value => written.push(structuredClone(value)) };
  let released = 0;
  new Lifecycle(f.session, { canvasReserveModels: () => ({ ready: async () => {}, release: () => released++ }) }, { all: [] }, [], {});
  try {
    await f.session.applyCommit(f.commit); await f.session.persistTail;
    assert.equal(f.session.sequence, 1); assert.equal(released, 1); assert.equal(f.session.bindings.size, 0);
    const draft = f.session.exportDraft();
    assert.equal(draft.reason, 'stale_source'); assert.equal(draft.rendered['pending-file'], f.expected);
    assert.deepEqual(draft.operations, [f.wire]); assert.ok(draft.history['pending-file'].undo.length);
    assert.equal(Object.hasOwn(draft.rendered, 'old-deleted'), false);
    assert.equal(f.session.pending.length, 0); assert.deepEqual(written.at(-1).draft, draft);
  } finally { f.session.dispose(); f.authority.destroy(); }
});

test('restored pending update retains deleted-file text before and after actual rejection recovery', async () => {
  const f = await fixture(), restored = makeSession(Y.encodeStateAsUpdate(f.authority), f.commit.files);
  try {
    assert.equal(restored.files.has('pending-file'), false); assert.equal(restored.bindings.size, 0);
    // Snapshot roots start as Y.AbstractType; the shared accessor must reify the existing root.
    assert.equal(restored.doc.share.get(fileTypeName('pending-file')) instanceof Y.Text, false);
    restored.restorePending(structuredClone(f.stored));
    const before = restored.exportDraft();
    assert.equal(before.rendered['pending-file'], f.expected); assert.deepEqual(before.operations, [f.wire]);
    assert.equal(Object.hasOwn(before.rendered, 'old-deleted'), false);
    const record = restored.pending[0];
    restored.quarantine(new SourceProtocolError('Peer deleted the restored pending file', 'stale_source'), record);
    const retained = structuredClone(restored.exportDraft());
    assert.equal(retained.rendered['pending-file'], f.expected); assert.deepEqual(retained.operations, [f.wire]);
    assert.equal(retained.rejected, f.wire.operationId);
    restored.quarantine(new SourceProtocolError('Later rejection', 'revoked'));
    assert.deepEqual(restored.exportDraft(), retained);
  } finally { f.session.dispose(); f.authority.destroy(); restored.dispose(); }
});

test('acknowledged or discarded operations do not broadly export historical deleted roots', async () => {
  const f = await fixture();
  try {
    for (const pending of [[], f.stored.pending]) {
      const restored = makeSession(Y.encodeStateAsUpdate(f.authority), f.commit.files);
      try {
        restored.restorePending({ ...f.stored, pending });
        assert.equal(Object.hasOwn(restored.exportDraft().rendered, 'old-deleted'), false);
        if (!pending.length) assert.equal(Object.hasOwn(restored.exportDraft().rendered, 'pending-file'), false);
        else {
          const record = restored.pending[0]; record.status = 'committed'; record.resolve({ operationId: record.request.operationId, revision: restored.revision, durability: 'committed' }); restored.pending = [];
          assert.equal(Object.hasOwn(restored.exportDraft().rendered, 'pending-file'), false);
        }
      } finally { restored.dispose(); }
    }
  } finally { f.session.dispose(); f.authority.destroy(); }
});

test('durable pending rendering survives a deleted-file snapshot, rejection and second restore', async () => {
  const f = await fixture(); let saved;
  f.session.store = { write: async value => { saved = structuredClone(value); } };
  await f.session.persist();
  assert.equal(saved.pendingRendered['pending-file'], f.expected); assert.deepEqual(saved.pending, [f.wire]);
  assert.equal(Object.hasOwn(saved.pendingRendered, 'old-deleted'), false);
  // A deliberately missing historic CRDT base checks that recovery does not
  // depend on a still-open model or on reconstructing text from a newer snapshot.
  const compacted = createSourceDoc(), file = f.commit.files.find(value => value.id === 'kept');
  compacted.getMap('manifest').set(file.id, file); getFileText(compacted, file.id).insert(0, 'kept\n');
  const restored = makeSession(Y.encodeStateAsUpdate(compacted), [file]);
  let persistedDraft, second;
  try {
    restored.restorePending(saved);
    assert.ok(restored.doc.store.pendingStructs || restored.doc.store.pendingDs);
    assert.equal(restored.exportDraft().rendered['pending-file'], f.expected);
    restored.store = { write: async value => { persistedDraft = structuredClone(value); } };
    restored.online = true; const requests = [];
    restored.request = async (_path, _decoder, init) => { requests.push(JSON.parse(init.body)); throw new SourceProtocolError('The restored file was deleted', 'stale_source'); };
    await restored.pump(); await restored.persistTail;
    assert.deepEqual(requests, [f.wire]);
    const draft = structuredClone(restored.exportDraft());
    assert.equal(draft.reason, 'stale_source'); assert.equal(draft.rejected, f.wire.operationId);
    assert.equal(draft.rendered['pending-file'], f.expected); assert.deepEqual(draft.operations, [f.wire]);
    assert.equal(draft.unavailableFileIds, undefined); assert.deepEqual(persistedDraft.pending, []);
    assert.deepEqual(persistedDraft.pendingRendered, {}); assert.deepEqual(persistedDraft.draft, draft);
    second = makeSession(Y.encodeStateAsUpdate(compacted), [file]); second.restorePending(persistedDraft);
    assert.deepEqual(second.exportDraft(), draft); assert.equal(second.pending.length, 0); assert.equal(second.bindings.size, 0);
  } finally { f.session.dispose(); f.authority.destroy(); restored.dispose(); second?.dispose(); compacted.destroy(); }
});

test('legacy store with unavailable historic base retains operations and explicitly reports missing rendering', async () => {
  const f = await fixture(), empty = createSourceDoc(), restored = makeSession(Y.encodeStateAsUpdate(empty), []);
  try {
    restored.restorePending(f.stored);
    assert.deepEqual(restored.exportDraft().unavailableFileIds, ['pending-file']);
    assert.equal(Object.hasOwn(restored.exportDraft().rendered, 'pending-file'), false);
    restored.quarantine(new SourceProtocolError('The restored file was deleted', 'stale_source'), restored.pending[0]);
    assert.deepEqual(restored.exportDraft().operations, [f.wire]);
    assert.deepEqual(restored.exportDraft().unavailableFileIds, ['pending-file']);
    assert.equal(Object.hasOwn(restored.exportDraft().rendered, 'pending-file'), false);
  } finally { f.session.dispose(); f.authority.destroy(); restored.dispose(); empty.destroy(); }
});

test('private pending rendering rejects unrelated IDs and preserves an explicit empty string', async () => {
  const f = await fixture();
  for (const pendingRendered of [{ 'old-deleted': 'unrelated' }, { 'pending-file': null }]) {
    const restored = makeSession(Y.encodeStateAsUpdate(f.authority), f.commit.files);
    try { assert.throws(() => restored.restorePending({ ...f.stored, pendingRendered })); }
    finally { restored.dispose(); }
  }
  const restored = makeSession(Y.encodeStateAsUpdate(f.authority), f.commit.files);
  try {
    restored.restorePending({ ...f.stored, pendingRendered: { 'pending-file': '' } });
    assert.equal(restored.exportDraft().rendered['pending-file'], '');
    restored.pending = []; await restored.persist();
    assert.equal(restored.pendingRendered.size, 0);
    assert.equal(Object.hasOwn(restored.exportDraft().rendered, 'pending-file'), false);
  } finally { f.session.dispose(); f.authority.destroy(); restored.dispose(); }
});
