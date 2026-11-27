import test from 'node:test';
import assert from 'node:assert/strict';
import { Y, getFileText, cloneSourceDoc } from '@canvas/source-runtime';
import { SourceWorkspaceSession } from '../src/browser/session.js';
import { SourcePublication } from '../src/browser/publication.js';
import { sourceProofObserver } from '../src/browser/proof-observer.js';
function fixture() {
  const session = new SourceWorkspaceSession(new SourcePublication());
  session.configuration = { proofInstrumentation: true };
  const file = { id: 'f', path: 'f.ts', version: 1, encoding: 'utf8', eol: 'lf', eolRevision: 'r1', utf8Bom: false };
  session.files.set(file.id, file); session.doc.getMap('manifest').set(file.id, file);
  return { session, file };
}
test('private observer denies ordinary/unarmed resolution and subsequent calls', () => {
  const { session } = fixture();
  try {
    session.enabled = false; assert.throws(() => sourceProofObserver(session), /disabled/);
    session.enabled = true; session.configuration.proofInstrumentation = false; assert.throws(() => sourceProofObserver(session), /disabled/);
    session.configuration.proofInstrumentation = true; const observer = sourceProofObserver(session);
    session.configuration.proofInstrumentation = false;
    assert.throws(() => observer.getText('f'), /disabled/); assert.throws(() => observer.getHistory('f'), /disabled/);
  } finally { session.dispose(); }
});
test('observer returns real existing objects without lazy root/history creation', () => {
  const { session } = fixture();
  try {
    const observer = sourceProofObserver(session), roots = [...session.doc.share.keys()];
    assert.throws(() => observer.getText('f'), /Open the source file/);
    assert.deepEqual([...session.doc.share.keys()], roots); assert.equal(observer.getHistory('f'), undefined); assert.equal(session.histories.size, 0);
    const text = getFileText(session.doc, 'f'); text.insert(0, 'live');
    const history = session.history('f'), before = Y.encodeStateAsUpdate(session.doc);
    assert.ok(Object.is(observer.getText('f'), text)); assert.ok(Object.is(observer.getText('f').doc, session.doc)); assert.ok(Object.is(observer.getHistory('f'), history));
    assert.deepEqual(Object.keys(observer), ['getText', 'getHistory']); assert.deepEqual(Y.encodeStateAsUpdate(session.doc), before);
    assert.throws(() => observer.getText('missing'), /current UTF-8/);
    session.files.set('binary', { id: 'binary', encoding: 'binary' }); assert.throws(() => observer.getHistory('binary'), /current UTF-8/);
  } finally { session.dispose(); }
});
test('observer reads current objects rather than caching a FileId-derived identity', () => {
  const { session, file } = fixture(); let original;
  try {
    const text = getFileText(session.doc, file.id); text.insert(0, 'same text'); const observer = sourceProofObserver(session);
    session.files.set(file.id, { ...file, path: 'renamed.ts' }); assert.ok(Object.is(observer.getText(file.id), text));
    original = session.doc; session.doc = cloneSourceDoc(original); const replaced = getFileText(session.doc, file.id);
    assert.equal(replaced.toString(), text.toString()); assert.equal(Object.is(observer.getText(file.id), text), false); assert.ok(Object.is(observer.getText(file.id), replaced));
  } finally { original?.destroy(); session.dispose(); }
});
