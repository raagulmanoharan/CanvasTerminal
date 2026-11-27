import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DocumentsExtImpl } from '@theia/plugin-ext/lib/plugin/documents.js';
import { EditorsAndDocumentsExtImpl } from '@theia/plugin-ext/lib/plugin/editors-and-documents.js';
import { URI } from '@theia/plugin-ext/lib/plugin/types-impl.js';
import { SourcePublication } from '../src/browser/publication.js';

function fixture(enabled = true) {
  const rpc = { getProxy: () => ({}) }, manager = new EditorsAndDocumentsExtImpl(); manager.rpc = rpc;
  const documents = new DocumentsExtImpl(rpc, manager), publication = new SourcePublication();
  publication.session = { enabled, isVariant: () => false, fault(error) { throw error; } };
  const host = publication.forHost(rpc), proxy = host.documents(documents);
  const editors = host.editors({ $acceptEditorsAndDocumentsDelta: delta => manager.acceptEditorsAndDocumentsDelta(delta) });
  const old = URI.parse('file:///workspace/repo/old.ts'), next = URI.parse('file:///workspace/repo/new.ts');
  const addition = uri => ({ uri, lines: ['text'], EOL: '\n', modeId: 'plaintext', versionId: 1, isDirty: true, encoding: 'utf8' });
  manager.acceptEditorsAndDocumentsDelta({ addedDocuments: [addition(old)] });
  return { manager, documents, publication, host, proxy, editors, old, next, addition };
}

for (const kind of ['encoding', 'language']) {
  test(`native ${kind} delivery waits behind actual queued rename lifecycle`, async () => {
    const f = fixture(), events = [];
    f.documents.onDidChangeDocument(event => events.push(['change', event.document.uri.toString(), event.document.encoding, event.document.languageId, event.document.isDirty]));
    f.documents.onDidAddDocument(document => events.push(['open', document.uri.toString(), document.encoding, document.languageId, document.isDirty]));
    f.publication.install('rename', [], () => f.editors.$acceptEditorsAndDocumentsDelta({ removedDocuments: [f.old], addedDocuments: [f.addition(f.next)] }));
    assert.equal(f.manager.getDocument(f.next.toString()), undefined);
    if (kind === 'encoding') f.proxy.$acceptEncodingChanged(f.next, 'utf8bom');
    else f.proxy.$acceptModelModeChanged(f.next, 'plaintext', 'typescript');
    await f.publication.settled();
    const data = f.manager.getDocument(f.next.toString());
    assert.equal(data.document.encoding, kind === 'encoding' ? 'utf8bom' : 'utf8');
    assert.equal(data.document.languageId, kind === 'language' ? 'typescript' : 'plaintext');
    assert.equal(data.document.isDirty, true);
    assert.ok(events.some(event => event[kind === 'encoding' ? 2 : 3] === (kind === 'encoding' ? 'utf8bom' : 'typescript')));
  });
}

test('metadata batch installs every final mirror before any actual plugin callback', () => {
  const f = fixture(), seen = [];
  f.manager.acceptEditorsAndDocumentsDelta({ addedDocuments: [f.addition(f.next)] });
  const observe = () => seen.push(f.manager.allDocuments().map(data => [data.document.uri.toString(), data.document.encoding, data.document.languageId, data.document.isDirty]));
  f.documents.onDidChangeDocument(observe); f.documents.onDidRemoveDocument(observe); f.documents.onDidAddDocument(observe);
  f.documents.$acceptDocumentBatch({ id: 'metadata', events: [
    { kind: 'encoding', uri: f.old, encoding: 'utf8bom' },
    { kind: 'language', uri: f.next, oldModeId: 'plaintext', newModeId: 'typescript' },
    { kind: 'dirty', uri: f.old, dirty: false },
  ] });
  assert.equal(seen.length, 4);
  for (const snapshot of seen) assert.deepEqual(snapshot, [[f.old.toString(), 'utf8bom', 'plaintext', false], [f.next.toString(), 'utf8', 'typescript', true]]);
});

test('invalid or unknown metadata rejects the whole batch before changing a real mirror', () => {
  for (const bad of [{ kind: 'encoding', encoding: null }, { kind: 'language', oldModeId: 'plaintext', newModeId: null }, { kind: 'encoding', uri: URI.parse('file:///workspace/repo/missing.ts'), encoding: 'utf8bom' }]) {
    const f = fixture(), seen = []; f.documents.onDidChangeDocument(event => seen.push(event));
    assert.throws(() => f.documents.$acceptDocumentBatch({ id: 'invalid', events: [{ kind: 'dirty', uri: f.old, dirty: false }, { uri: f.old, ...bad }] }));
    assert.equal(f.manager.getDocument(f.old.toString()).document.isDirty, true); assert.deepEqual(seen, []);
  }
});

test('ordinary metadata delegates immediately to the existing native document API', () => {
  const f = fixture(false), seen = [];
  f.documents.onDidChangeDocument(event => seen.push(event.document.encoding));
  f.proxy.$acceptEncodingChanged(f.old, 'utf8bom'); f.proxy.$acceptModelModeChanged(f.old, 'plaintext', 'typescript');
  assert.deepEqual(seen, ['utf8bom']); assert.equal(f.manager.getDocument(f.old.toString()).document.languageId, 'typescript');
  assert.equal(f.host.sequence, 0);
});
