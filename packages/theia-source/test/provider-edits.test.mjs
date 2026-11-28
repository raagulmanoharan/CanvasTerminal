// Real source guard/adapter/conversion/history; provider/model/transport are controlled inputs.
// Genuine native provider and durable runtime verification are separate gates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSourceDoc, cloneSourceDoc, getFileText, Y } from '@canvas/source-runtime';
import { URI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { ResourceEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { SourceBulkAdapter } from '../src/browser/bulk.js';
import { FileHistory } from '../src/browser/history.js';
import { SourceWorkspaceSession } from '../src/browser/session.js';
const uri = path => URI.file(`/workspace/repo/${path}`);
const range = () => ({ startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 7 });
const text = path => ({ resource: uri(path), textEdit: { range: range(), text: 'AFTER' } });
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };

function fixture() {
  const doc = createSourceDoc(), effects = [], histories = new Map(), bindings = new Map();
  const session = {
    doc, files: new Map(), pending: [], enabled: true, localOrigin: {},
    publication: { async settled() {} },
    isVariant: () => false, assertWritable() {}, async flush() {}, async reconcile() {},
    bindingForUri(resource) { return [...bindings.values()].find(binding => !binding.disposed && binding.model.textEditorModel.uri.toString() === resource.toString() && session.files.get(binding.fileId)?.path === resource.path.slice('/workspace/repo/'.length)); },
    history(id) { if (!histories.has(id)) histories.set(id, new FileHistory(session, id)); return histories.get(id); },
    getText: id => getFileText(doc, id),
    async upload() { effects.push({ kind: 'upload' }); return 'a'.repeat(64); },
    async semantic(operations, preconditions) {
      const candidate = cloneSourceDoc(doc);
      try {
        for (const operation of operations) if (operation.kind === 'edit') Y.applyUpdate(candidate, operation.update);
        effects.push({ kind: 'semantic', operations, preconditions, texts: Object.fromEntries([...session.files.keys()].map(id => [id, getFileText(candidate, id).toString()])) });
      } finally { candidate.destroy(); }
    },
    enqueue(operations) { effects.push({ kind: 'enqueue', operations }); return { request: { operationId: 'owned-eol' }, promise: Promise.resolve({ revision: { id: 'next-eol' } }) }; },
    setEol(...args) { return SourceWorkspaceSession.prototype.setEol.call(session, ...args); },
  };
  for (const id of ['a', 'b', 'c']) {
    const file = { id, path: `${id}.ts`, version: 1, encoding: 'utf8', eol: 'lf', eolRevision: 'eol-0', utf8Bom: false, executable: false };
    session.files.set(id, file); doc.getMap('manifest').set(id, file); getFileText(doc, id).insert(0, 'before\n');
    const native = { uri: uri(file.path), version: 7, getVersionId() { return this.version; }, isDisposed: () => false };
    bindings.set(id, { fileId: id, disposed: false, model: { textEditorModel: native } });
  }
  const adapter = new SourceBulkAdapter(session), guard = adapter.providerEdits;
  function advance(id, changes = {}, content = true) {
    const file = { ...session.files.get(id), version: session.files.get(id).version + 1, ...changes };
    session.files = new Map(session.files); session.files.set(id, file); doc.getMap('manifest').set(id, file);
    if (content) { getFileText(doc, id).insert(0, 'PEER-PREFIX\n'); bindings.get(id).model.textEditorModel.version++; }
  }
  return { session, adapter, guard, bindings, effects, doc, advance,
    begin: () => guard.begin(bindings.get('a')),
    async wrap(edits = [text('a.ts'), text('b.ts')]) { return guard.wrapWorkspaceEdit(await this.begin(), { edits }); },
    close() { for (const history of histories.values()) history.dispose(); doc.destroy(); },
  };
}

test('compute capture protects the second affected file without an initiating model change', async () => {
  const f = fixture();
  try {
    const input = await f.wrap(), initiatingVersion = f.bindings.get('a').model.textEditorModel.version;
    f.advance('b');
    await assert.rejects(f.adapter.apply(input), error => error.code === 'stale_source');
    assert.equal(f.bindings.get('a').model.textEditorModel.version, initiatingVersion); assert.deepEqual(f.effects, []);
    assert.equal(getFileText(f.doc, 'b').toString(), 'PEER-PREFIX\nbefore\n');
    const fresh = await f.wrap([text('a.ts')]);
    assert.equal((await f.adapter.apply(fresh)).isApplied, true);
    assert.deepEqual(f.effects[0].preconditions, [{ fileId: 'a', expectedVersion: 1 }]);
  } finally { f.close(); }
});
test('unrelated committed changes after compute are accepted with affected-only versions', async () => {
  const f = fixture();
  try {
    const input = await f.wrap(); f.advance('c'); await f.adapter.apply(input);
    assert.deepEqual(f.effects[0].preconditions, [{ fileId: 'a', expectedVersion: 1 }, { fileId: 'b', expectedVersion: 1 }]);
    assert.equal(f.effects[0].texts.c, 'PEER-PREFIX\nbefore\n');
  } finally { f.close(); }
});
test('own optimistic text is flushed before capture without resampling the native model', async () => {
  const f = fixture();
  try {
    f.session.pending.push({ fileIds: ['a'], request: { operations: [] } });
    getFileText(f.doc, 'a').insert(0, 'LOCAL\n');
    f.bindings.get('a').model.textEditorModel.version = 8;
    f.session.flush = async () => { f.advance('a', {}, false); f.session.pending = []; };
    const capture = await f.begin();
    assert.equal(capture.files.get('a').version, 2); assert.equal(capture.modelVersion, 8);
    f.session.flush = async () => {};
    const edit = text('a.ts'); edit.textEdit.range.startLineNumber = 2; edit.textEdit.range.endLineNumber = 2;
    await f.adapter.apply(f.guard.wrapWorkspaceEdit(capture, { edits: [edit] }));
    assert.equal(f.effects[0].preconditions[0].expectedVersion, 2);
    assert.equal(f.effects[0].texts.a, 'LOCAL\nAFTER\n');
  } finally { f.close(); }
});
for (const change of ['model', 'publication-map', 'pending']) test(`provider setup rejects ${change} changes before computation`, async () => {
  const f = fixture();
  try {
    if (change === 'model') f.session.flush = async () => { f.bindings.get('a').model.textEditorModel.version++; };
    if (change === 'publication-map') f.session.publication.settled = async () => { f.advance('c'); };
    if (change === 'pending') f.session.publication.settled = async () => { f.session.pending.push({ fileIds: ['c'], request: { operations: [] } }); };
    await assert.rejects(f.begin(), error => error.code === 'stale_source'); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
test('reused provider WorkspaceEdit and range objects cannot refresh or mutate an older wrapper', async () => {
  const f = fixture(), original = { edits: [text('b.ts')] };
  try {
    const old = f.guard.wrapWorkspaceEdit(await f.begin(), original);
    f.advance('b'); original.edits[0].textEdit.text = 'NEWER'; original.edits[0].textEdit.range.startColumn = 2;
    original.edits[0].textEdit.range.startLineNumber = 2; original.edits[0].textEdit.range.endLineNumber = 2;
    const newer = f.guard.wrapWorkspaceEdit(await f.begin(), original);
    assert.equal(old.edits[0].textEdit.text, 'AFTER'); assert.equal(old.edits[0].textEdit.range.startColumn, 1);
    await assert.rejects(f.adapter.apply(old), error => error.code === 'stale_source'); assert.deepEqual(f.effects, []);
    await f.adapter.apply(newer); assert.equal(f.effects.length, 1);
  } finally { f.close(); }
});
test('actual conversion transfers provenance; lost or mixed native context fails closed at the guard', async () => {
  const f = fixture();
  try {
    const input = await f.wrap(), converted = f.adapter.convert(input);
    assert.equal(converted[0].constructor.name, 'ResourceTextEdit'); assert.equal(f.guard.context(converted), f.guard.context(input));
    f.advance('b'); await assert.rejects(f.adapter.apply(converted), error => error.code === 'stale_source');
    for (const lost of [ResourceEdit.convert(input), [...converted]]) assert.throws(() => f.guard.assertFresh(lost, lost, { code: 'undoredo.rename' }), error => error.code === 'stale_source');
    assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
for (const change of ['cacheId', 'edit']) test(`lazy action original ${change} mutation invalidates its owner`, async () => {
  const f = fixture(), original = { title: 'Lazy fix', cacheId: 1 };
  try {
    const item = f.guard.bindCodeAction({ action: original }, await f.begin());
    if (change === 'cacheId') original.cacheId = 2; else original.edit = { edits: [text('a.ts')] };
    await assert.rejects(item.canvasSourceEditGuard.beginResolve(), error => error.code === 'stale_source');
  } finally { f.close(); }
});
test('action reuse invalidates old ownership and legitimate same-candidate resolve retains both captures', async () => {
  const f = fixture(), original = { title: 'Lazy fix', cacheId: 1 };
  try {
    const old = f.guard.bindCodeAction({ action: original }, await f.begin());
    const item = f.guard.bindCodeAction({ action: original }, await f.begin());
    await assert.rejects(old.canvasSourceEditGuard.beginResolve(), error => error.code === 'stale_source');
    const resolveCapture = await item.canvasSourceEditGuard.beginResolve();
    original.edit = { edits: [text('b.ts')] };
    item.action.edit = item.canvasSourceEditGuard.resolved(resolveCapture, original.edit);
    assert.equal(item.canvasSourceEditGuard.originalAction, original);
    assert.equal(f.guard.context(item.action.edit).captures.length, 2);
    await f.adapter.apply(item.action.edit); assert.equal(f.effects.length, 1);
  } finally { f.close(); }
});
test('prototype fields and held command/argument containers are materialized', async () => {
  const f = fixture(), command = { id: 'original.command', title: 'Original', arguments: ['old'] };
  const original = Object.create({ get title() { return 'Inherited fix'; }, get command() { return command; }, get edit() { return { edits: [text('a.ts')] }; } });
  try {
    // Stable inherited edit getter, as expected by the native provider contract.
    const edit = original.edit; Object.defineProperty(original, 'edit', { get: () => edit });
    const item = f.guard.bindCodeAction({ action: original }, await f.begin());
    assert.equal(item.action.title, 'Inherited fix'); assert.notEqual(item.action.command, command); assert.notEqual(item.action.command.arguments, command.arguments);
    command.id = 'mutated.command'; command.arguments.push('new');
    assert.equal(item.action.command.id, 'original.command'); assert.deepEqual(item.action.command.arguments, ['old']);
    await assert.rejects(f.adapter.apply(item.action.edit), error => error.code === 'stale_source'); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
for (const operation of ['create', 'rename']) test(`pending ${operation} destination conflicts with captured absence`, async () => {
  const f = fixture();
  try {
    const input = await f.wrap([{ newResource: uri('new.ts') }]);
    f.session.pending.push({ fileIds: ['new-file'], request: { operations: [{ kind: operation, fileId: 'new-file', path: 'new.ts' }] } });
    await assert.rejects(f.adapter.apply(input), error => error.code === 'stale_source'); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
for (const kind of ['create', 'rename']) test(`ordered ${kind}-then-text retains virtual destination support`, async () => {
  const f = fixture();
  try {
    const structural = kind === 'create' ? { newResource: uri('new.ts'), options: { contents: Promise.resolve(new TextEncoder().encode('before\n')) } } : { oldResource: uri('b.ts'), newResource: uri('new.ts') };
    await f.adapter.apply(await f.wrap([structural, text('new.ts')]));
    assert.equal(f.effects.at(-1).kind, 'semantic');
    assert.deepEqual(f.effects.at(-1).preconditions, kind === 'rename' ? [{ fileId: 'b', expectedVersion: 1 }] : []);
  } finally { f.close(); }
});
test('late stale contents rejects before first upload or semantic append', async () => {
  const f = fixture(), content = deferred();
  try {
    const input = await f.wrap([text('b.ts'), { newResource: uri('new.ts'), options: { contents: content.promise } }]);
    const pending = f.adapter.apply(input); await new Promise(resolve => setImmediate(resolve));
    f.advance('b'); content.resolve(new Uint8Array());
    await assert.rejects(pending, error => error.code === 'stale_source'); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
for (const change of ['delete', 'replace-id', 'rename', 'destination']) test(`captured endpoint ${change} rejects before effects`, async () => {
  const f = fixture();
  try {
    const input = await f.wrap(change === 'destination' ? [{ newResource: uri('new.ts') }] : [{ oldResource: uri('b.ts') }]);
    if (change === 'rename') f.advance('b', { path: 'moved.ts' }, false);
    else {
      const next = new Map(f.session.files);
      if (change === 'destination') next.set('new', { ...next.get('b'), id: 'new', path: 'new.ts' });
      else { const old = next.get('b'); next.delete('b'); if (change === 'replace-id') next.set('replacement', { ...old, id: 'replacement' }); }
      f.session.files = next;
    }
    await assert.rejects(f.adapter.apply(input), error => error.code === 'stale_source'); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
test('a peer change during blob upload prevents the later semantic append', async () => {
  const f = fixture();
  try {
    const input = await f.wrap([text('b.ts'), { newResource: uri('new.ts') }]);
    f.session.upload = async () => { f.effects.push({ kind: 'upload' }); f.advance('b'); return 'a'.repeat(64); };
    await assert.rejects(f.adapter.apply(input), error => error.code === 'stale_source');
    assert.deepEqual(f.effects, [{ kind: 'upload' }]);
  } finally { f.close(); }
});
test('the formatter expected source version still rejects before a compound upload', async () => {
  const f = fixture();
  try {
    f.advance('a', {}, false);
    await assert.rejects(f.adapter.apply({ edits: [text('a.ts'), { newResource: uri('new.ts') }] }, {}, new Map([['a', 1]])), error => error.code === 'stale_source');
    assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
test('guarded EOL nested-flush staleness preserves undo and redo', async () => {
  const f = fixture();
  try {
    const input = await f.wrap([{ resource: uri('a.ts'), textEdit: { eol: 1 } }]);
    const history = f.session.history('a'), redo = history.redo; redo.push({ retained: true });
    let flushes = 0;
    f.session.flush = async () => { if (++flushes === 3) f.advance('a', { eolRevision: 'peer-eol' }, false); };
    await assert.rejects(f.adapter.apply(input), error => error.code === 'stale_source');
    assert.deepEqual(history.undo, []); assert.equal(history.redo, redo); assert.deepEqual(redo, [{ retained: true }]); assert.equal(history.busy, false); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
test('guarded EOL synchronous enqueue failure retains a rejection barrier', async () => {
  const f = fixture();
  try {
    const input = await f.wrap([{ resource: uri('a.ts'), textEdit: { eol: 1 } }]);
    f.session.enqueue = () => { throw Error('controlled synchronous enqueue failure'); };
    await assert.rejects(f.adapter.apply(input), /controlled synchronous enqueue failure/);
    assert.equal(f.session.history('a').undo.at(-1).kind, 'barrier'); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
