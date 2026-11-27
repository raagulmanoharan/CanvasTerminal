// Unit scheduling harness around the real Yjs/adapter history, not a source service proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Y, createSourceDoc, getFileText } from '@canvas/source-runtime';
import { FileHistory } from '../src/browser/history.js';

function fixture() {
  const doc = createSourceDoc(); const file = { id: 'file-a', encoding: 'utf8', eol: 'lf', eolRevision: 'r0', version: 1 };
  doc.getMap('manifest').set(file.id, file); getFileText(doc, file.id).insert(0, 'initial');
  let sequence = 0;
  const session = { doc, files: new Map([[file.id, file]]), localOrigin: {}, getText: id => getFileText(doc, id), async flush() {}, assertWritable() {} };
  const history = new FileHistory(session, file.id);
  const commit = (eol, operationId) => {
    const previous = session.files.get(file.id); const revision = { id: `r${++sequence}` };
    const next = { ...previous, eol, version: previous.version + 1, eolRevision: revision.id };
    session.files.set(file.id, next); const receipt = { operationId, revision };
    history.observeCommit(receipt, previous, next); return receipt;
  };
  session.setEol = async (_id, eol, guard, onIssued) => {
    if (session.files.get(file.id).eolRevision !== guard) throw Error('stale_source');
    const operationId = `own-${sequence + 1}`; onIssued(operationId);
    const receipt = commit(eol, operationId);
    if (session.peerBeforeContinuation) { const peer = session.peerBeforeContinuation; session.peerBeforeContinuation = undefined; commit(peer, `peer-${sequence + 1}`); }
    if (session.localBeforeContinuation) { const local = session.localBeforeContinuation; session.localBeforeContinuation = undefined; local(); }
    return receipt;
  };
  return { session, history, commit };
}
test('local forward EOL continuation cannot overwrite a later foreign replay break', async () => {
  const { session, history } = fixture();
  session.peerBeforeContinuation = 'lf'; await history.changeEol('crlf');
  assert.equal(history.lineage, 'r2');
  await history.changeEol('crlf');
  assert.equal(history.undo.at(-1).beforeLineage, 'r2');
  await history.perform('undo');
  assert.equal(history.lineage, 'r2');
  assert.equal(history.undo[0].guard, 'r1');
  await assert.rejects(history.perform('undo'), /peer EOL/);
  assert.equal(history.undo.length, 1);
});
test('local inverse continuation cannot advance a guard across a later foreign replay', async () => {
  const { session, history } = fixture();
  await history.changeEol('crlf'); await history.changeEol('lf');
  session.peerBeforeContinuation = 'lf'; await history.perform('undo');
  assert.equal(history.lineage, 'r4');
  assert.equal(history.undo[0].guard, 'r1');
  await assert.rejects(history.perform('undo'), /peer EOL/);
});
test('successive local EOL undo and redo still follow their guarded lineage', async () => {
  const { session, history } = fixture();
  await history.changeEol('crlf'); await history.changeEol('lf');
  await history.perform('undo'); await history.perform('undo');
  assert.equal(session.files.get('file-a').eol, 'lf');
  await history.perform('redo'); await history.perform('redo');
  assert.equal(session.files.get('file-a').eol, 'lf');
  assert.equal(history.undo.length, 2); assert.equal(history.redo.length, 0);
});
test('per-file local text history excludes remote edits and retains semantic barriers', () => {
  const { session, history } = fixture();
  const text = session.getText('file-a');
  session.doc.transact(() => text.insert(0, 'local-'), session.localOrigin);
  session.doc.transact(() => text.insert(text.length, '-peer'), 'remote');
  assert.equal(history.undo.length, 1);
  history.manager.undo(); assert.equal(text.toString(), 'initial-peer');
  history.barrier('Multi-file semantic undo is unsupported');
  assert.equal(history.undo.at(-1).kind, 'barrier');
  assert.ok(history.manager instanceof Y.UndoManager);
});
test('typing during an EOL inverse removes the operated entry and retains newer text history', async () => {
  const { session, history } = fixture(); await history.changeEol('crlf');
  session.localBeforeContinuation = () => session.doc.transact(() => session.getText('file-a').insert(0, 'new-'), session.localOrigin);
  await history.perform('undo');
  assert.deepEqual(history.undo.map(entry => entry.kind), ['text']);
  assert.equal(history.redo.length, 0);
  history.manager.undo(); assert.equal(session.getText('file-a').toString(), 'initial');
});
test('typing during a redo stays above the completed EOL intent', async () => {
  const { session, history } = fixture(); await history.changeEol('crlf'); await history.perform('undo');
  session.localBeforeContinuation = () => session.doc.transact(() => session.getText('file-a').insert(0, 'new-'), session.localOrigin);
  await history.perform('redo');
  assert.deepEqual(history.undo.map(entry => entry.kind), ['eol', 'text']);
  assert.equal(history.redo.length, 0);
});
test('a changed history top while flush awaits is rejected before applying an inverse', async () => {
  const { session, history } = fixture(); await history.changeEol('crlf');
  session.flush = async () => session.doc.transact(() => session.getText('file-a').insert(0, 'new-'), session.localOrigin);
  await assert.rejects(history.perform('undo'), /history changed/);
  assert.deepEqual(history.undo.map(entry => entry.kind), ['eol', 'text']);
  assert.equal(session.files.get('file-a').eol, 'crlf');
});
