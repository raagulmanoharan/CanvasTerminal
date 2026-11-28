// Real session commit validation/publication/Yjs/history, exact lifecycle prepare/remove.
// Model/widget/reservation boundaries are controlled disposable fixtures, not browser editors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import URI from '@theia/core/lib/common/uri.js';
import { Y, SourceProtocolError, createSourceDoc, cloneSourceDoc, getFileText, readManifest, manifestHash, sha256 } from '@canvas/source-runtime';
import { SourceWorkspaceSession } from '../src/browser/session.js';
import { SourcePublication } from '../src/browser/publication.js';
const source = await readFile(new URL('../src/browser/lifecycle.js', import.meta.url), 'utf8');
const body = source.slice(source.indexOf('export class SourceLifecycle'), source.indexOf('  install(plan, selections)'));
assert.ok(body.includes('prepare(before, after)') && body.includes('remove(plan)'));
const Lifecycle = new Function('URI', 'SourceProtocolError', `${body.replace('export class', 'class')} } return SourceLifecycle;`)(URI, SourceProtocolError);
const scope = { tenantId: 'tenant', roomId: 'room', workspaceId: 'workspace' };
function deferred() { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; }
async function fixture(kind) {
  const initial = createSourceDoc();
  for (const id of ['deleted', 'kept']) {
    const text = `${id}-base`, bytes = new TextEncoder().encode(text);
    initial.getMap('manifest').set(id, { id, path: `${id}.txt`, version: 1, encoding: 'utf8', executable: false, eol: 'lf', utf8Bom: false, eolRevision: 'r0', blob: await sha256(bytes), bytes: bytes.length });
    getFileText(initial, id).insert(0, text);
  }
  const session = new SourceWorkspaceSession(new SourcePublication());
  session.context = { scope, userId: 'alice', role: 'owner', membershipVersion: 1 }; session.initialized = true; session.online = true;
  session.revision = { id: 'r0', scope, sequence: 0, writerEpoch: 1 }; session.observeRevision(session.revision);
  Y.applyUpdate(session.doc, Y.encodeStateAsUpdate(initial)); Y.applyUpdate(session.committed, Y.encodeStateAsUpdate(initial));
  session.files = new Map(readManifest(initial).map(file => [file.id, file]));
  const model = { uri: 'file:///workspace/repo/deleted.txt', disposed: false, disposeCount: 0, dirty: false,
    textEditorModel: { getValue: () => getFileText(session.doc, 'deleted').toString(), beginCanvasSourceUpdate: () => () => {} },
    dispose() { if (!this.disposed) { this.disposed = true; this.disposeCount++; binding.disposed = true; attachment.dispose(); } },
  };
  const binding = { fileId: 'deleted', model, disposed: false, selectionState: () => [], install() { this.refreshDirty(); }, refreshDirty() { model.dirty = session.dirty('deleted'); } };
  const attachment = session.attach(binding);
  const widget = { editor: { document: model }, disposeCount: 0, dispose() { this.disposeCount++; } };
  const entered = deferred(), release = deferred(); let releases = 0;
  const models = { canvasReserveModels() { return { async ready() { entered.resolve(); if (kind === 'peer-during-reservation') await release.promise; }, release() { releases++; } }; } };
  new Lifecycle(session, models, { all: [widget] }, [], { error() {} });
  const own = kind.startsWith('own');
  const operationId = own ? 'own-delete' : 'peer-delete';
  if (own) session.pending.push(session.record({ schemaVersion: 2, scope, operationId, operations: [{ kind: 'delete', fileId: 'deleted', expectedVersion: 1 }] }));
  const addPending = (fileId = 'deleted') => {
    const update = session.capture([fileId], session.localOrigin, () => getFileText(session.doc, fileId).insert(0, 'later-'));
    const record = session.record({ schemaVersion: 2, scope, operationId: `pending-${fileId}`, operations: [{ kind: 'edit', fileIds: [fileId], update }] }); session.pending.push(record); return record;
  };
  if (kind === 'peer-pending' || kind === 'own-later-pending') addPending();
  if (kind === 'own-unrelated-pending') addPending('kept');
  if (kind === 'peer-after-prepare') {
    const prepare = session.prepareLifecycle;
    session.prepareLifecycle = async (...args) => { const install = await prepare(...args); addPending(); return install; };
  }
  const candidate = cloneSourceDoc(initial); candidate.getMap('manifest').delete('deleted'); candidate.getMap('tombstones').set('deleted', { id: 'deleted', path: 'deleted.txt', version: 2, deletedAt: 'r1' });
  const files = readManifest(candidate), revision = { id: 'r1', scope, sequence: 1, writerEpoch: 1 };
  const commit = { schemaVersion: 2, receipt: { operationId, revision, durability: 'committed' }, files, manifestHash: await manifestHash(scope, files), update: Y.encodeStateAsUpdate(candidate, Y.encodeStateVector(initial)) };
  return { session, model, widget, entered, release, addPending, commit, releases: () => releases, cleanup() { session.dispose(); initial.destroy(); candidate.destroy(); } };
}
for (const kind of ['own-delete', 'peer-clean', 'peer-pending', 'own-later-pending', 'own-unrelated-pending', 'peer-during-reservation', 'peer-after-prepare']) {
  test(`committed deletion uses current remaining work: ${kind}`, { timeout: 5000 }, async () => {
    const f = await fixture(kind);
    try {
      const applying = f.session.applyCommit(f.commit);
      if (kind === 'peer-during-reservation') { await f.entered.promise; f.addPending(); f.release.resolve(); }
      await applying;
      assert.equal(f.session.sequence, 1); assert.equal(f.session.files.has('deleted'), false); assert.equal(f.releases(), 1);
      const retain = ['peer-pending', 'own-later-pending', 'peer-during-reservation', 'peer-after-prepare'].includes(kind);
      if (retain) {
        assert.equal(f.session.draft?.rendered.deleted, 'later-deleted-base'); assert.equal(f.model.disposeCount, 0); assert.equal(f.widget.disposeCount, 0);
        assert.deepEqual(f.session.draft.operations.map(operation => operation.operationId), ['pending-deleted']);
      } else {
        assert.equal(f.session.draft, undefined); assert.equal(f.model.disposeCount, 1); assert.equal(f.widget.disposeCount, 1);
        assert.deepEqual(f.session.pending.map(record => record.request.operationId), kind === 'own-unrelated-pending' ? ['pending-kept'] : []);
      }
      if (kind.startsWith('own')) assert.equal(f.session.receipts.get('own-delete')?.revision.id, 'r1');
    } finally { f.cleanup(); }
  });
}
