import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DocumentsExtImpl } from '@theia/plugin-ext/lib/plugin/documents.js';
import { EditorsAndDocumentsExtImpl } from '@theia/plugin-ext/lib/plugin/editors-and-documents.js';
import { URI } from '@theia/plugin-ext/lib/plugin/types-impl.js';
import { SourcePublication } from '../src/browser/publication.js';

function fixture() {
  const rpc = { getProxy: () => ({}) };
  const manager = new EditorsAndDocumentsExtImpl(); manager.rpc = rpc;
  const documents = new DocumentsExtImpl(rpc, manager);
  const a = URI.parse('file:///workspace/repo/a.ts');
  const b = URI.parse('file:///workspace/repo/b.ts');
  manager.acceptEditorsAndDocumentsDelta({ addedDocuments: [a, b].map(uri => ({ uri, lines: ['old'], EOL: '\n', modeId: 'typescript', versionId: 1, isDirty: false, encoding: 'utf8' })) });
  const read = () => [a, b].map(uri => manager.getDocument(uri.toString()).document.getText());
  return { documents, manager, a, b, read };
}
function change(uri, text) {
  return { kind: 'change', uri, dirty: false, change: { eol: '\n', versionId: 2, reason: undefined, changes: [{ text, rangeOffset: 0, rangeLength: 3, range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 4 } }] } };
}
test('real patched plugin mirrors are both installed before first callback', () => {
  const f = fixture(); const seen = [];
  f.documents.onDidChangeDocument(() => seen.push(f.read()));
  f.documents.$acceptDocumentBatch({ id: 'commit:1', events: [change(f.a, 'new-a'), change(f.b, 'new-b')] });
  assert.deepEqual(seen, [['new-a', 'new-b'], ['new-a', 'new-b']]);
});
test('same oracle detects stock per-file RPC mixed revision', () => {
  const f = fixture(); const seen = [];
  f.documents.onDidChangeDocument(() => seen.push(f.read()));
  for (const event of [change(f.a, 'new-a'), change(f.b, 'new-b')]) f.documents.$acceptModelChanged(event.uri, event.change, false);
  assert.deepEqual(seen[0], ['new-a', 'old']);
});
test('invalid second model rejects before installing the first', () => {
  const f = fixture(); const bad = change(f.b, 'new-b'); bad.change.versionId = 1;
  assert.throws(() => f.documents.$acceptDocumentBatch({ id: 'invalid', events: [change(f.a, 'new-a'), bad] }), /version/);
  assert.deepEqual(f.read(), ['old', 'old']);
});
test('invalid lifecycle state cannot leave an earlier document change installed', () => {
  const f = fixture();
  assert.throws(() => f.documents.$acceptDocumentBatch({ id: 'invalid-lifecycle', events: [change(f.a, 'new-a'), { kind: 'lifecycle', delta: { newActiveEditor: 'missing-editor' } }] }), /editor/);
  assert.deepEqual(f.read(), ['old', 'old']);
});
test('older save barrier preserves newer plugin dirty state; stock path is a negative control', () => {
  const f = fixture(); const seen = [];
  f.documents.onDidSaveTextDocument(doc => seen.push(doc.isDirty));
  f.documents.$acceptDirtyStateChanged(f.a, true);
  f.documents.$acceptDocumentBatch({ id: 'saved:1', events: [{ kind: 'saved', uri: f.a, dirty: true, barrier: ['op:1'] }] });
  assert.deepEqual(seen, [true]);
  f.documents.$acceptModelSaved(f.a);
  assert.deepEqual(seen, [true, false]);
});
test('private per-file variant actually publishes mixed real plugin mirrors', async () => {
  for (const variant of ['none', 'plugin-per-file']) {
    const f = fixture(), seen = [], publication = new SourcePublication();
    publication.session = { enabled: true, isVariant: name => name === variant, fault(error) { throw error; } };
    const host = publication.forHost({}); const proxy = host.documents(f.documents); host.editors(f.manager);
    f.documents.onDidChangeDocument(() => seen.push(f.read()));
    publication.install('commit-variant', [], () => {
      for (const event of [change(f.a, 'new-a'), change(f.b, 'new-b')]) proxy.$acceptModelChanged(event.uri, event.change, event.dirty);
    });
    await publication.settled();
    assert.deepEqual(seen[0], variant === 'none' ? ['new-a', 'new-b'] : ['new-a', 'old']);
  }
});
test('private saved-clean variant invokes the actual stock dirty-clearing RPC', async () => {
  for (const variant of ['none', 'saved-clean']) {
    const f = fixture(), seen = [], publication = new SourcePublication();
    publication.session = { enabled: true, isVariant: name => name === variant, bindingForUri: () => ({ model: { dirty: true }, lastSaveBarrier: ['op-older'] }), fault(error) { throw error; } };
    const proxy = publication.forHost({}).documents(f.documents);
    f.documents.onDidSaveTextDocument(document => seen.push(document.isDirty));
    f.documents.$acceptDirtyStateChanged(f.a, true);
    proxy.$acceptModelSaved(f.a); await publication.settled();
    assert.deepEqual(seen, [variant === 'none']);
  }
});
