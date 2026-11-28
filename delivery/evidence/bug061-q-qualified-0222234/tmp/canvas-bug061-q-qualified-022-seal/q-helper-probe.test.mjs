// Independent Q component probe, AUTHORING ONLY until independent V approval.
// Exact helper/adapter/conversion/history are the subject. Providers,
// models, source commits and transport are controlled inputs. Native caller
// hooks are tested separately; this helper probe proves no native pre-provider capture,
// actual applyCodeAction commands/notifications, durability or UI behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createSourceDoc, cloneSourceDoc, getFileText, renderText, Y } from './source/node_modules/@canvas/source-runtime/index.js';
import { URI } from './source/node_modules/@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { ResourceEdit } from './source/node_modules/@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { SourceBulkAdapter } from './source/packages/theia-source/src/browser/bulk.js';
import { FileHistory } from './source/packages/theia-source/src/browser/history.js';
import ExactSessionSetEol from './session-set-eol-extract.mjs';

const base = new URL('.', import.meta.url), inputs = JSON.parse(fs.readFileSync(new URL('inputs.json', base)));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
for (const [path, expected] of Object.entries(inputs.gitFiles)) assert.equal(digest(fs.readFileSync(new URL('source/' + path, base))), expected.sha256, path);
assert.equal(inputs.sourceCommit, '022223463d4e32fa557f9b47af9ecef1720b2d32');
assert.equal(digest(fs.readFileSync(new URL(inputs.extraction.output, base))), inputs.extraction.outputSha256, 'Exact setEol extraction');
const output = resolve(process.env.Q61_OUT ?? '/tmp/BUG061-Q-OUTPUT-NOT-AUTHORIZED');
assert.ok(process.env.Q61_OUT && output.startsWith('/tmp/'), 'Set Q61_OUT to one NEW /tmp output directory after independent approval');
fs.mkdirSync(output, { recursive: false });
const all = [], deferred = () => { let release; const promise = new Promise(resolve => { release = resolve; }); return { promise, release }; };
const uri = path => URI.file('/workspace/repo/' + path);
const names = { old: 'adjustValue', next: 'renamedValue' };
const initial = {
  A: { path: 'src/compute-definition.ts', version: 11, nativeVersion: 31, value: 'export function adjustValue(value: number): number {\n  return value + 9;\n}\n' },
  B: { path: 'src/compute-consumer.ts', version: 17, nativeVersion: 47, value: 'import { adjustValue } from "./compute-definition";\nexport const answer = adjustValue(8);\n' },
  C: { path: 'src/unrelated.ts', version: 23, nativeVersion: 59, value: 'export const unrelated = "separate";\n' },
};
function ranges(text, sought) {
  const result = []; let from = 0, at;
  while ((at = text.indexOf(sought, from)) >= 0) {
    const prefix = text.slice(0, at), line = prefix.split('\n').length, column = at - prefix.lastIndexOf('\n');
    result.push({ startLineNumber: line, startColumn: column, endLineNumber: line, endColumn: column + sought.length }); from = at + sought.length;
  }
  assert.ok(result.length, 'Controlled fixture symbol must exist'); return result;
}
function fixture(id) {
  const doc = createSourceDoc(), effects = [], events = [], native = new Map(), bindings = new Map(), histories = new Map(), uploads = new Map();
  let sequence = 0, flushCount = 0, uploadHook;
  const note = (event, data = {}) => events.push({ sequence: ++sequence, event, ...data });
  const session = {
    doc, files: new Map(), pending: [], enabled: true, localOrigin: { fixture: id },
    isVariant: () => false,
    assertWritable(fileId) { note('assertWritable', { fileId: fileId ?? null }); },
    async flush() { const ordinal = ++flushCount; note('flush-enter', { ordinal }); await session.flushHook?.(ordinal); note('flush-return', { ordinal }); },
    publication: { async settled() { note('publication-enter'); await session.settledHook?.(); note('publication-return'); } },
    async reconcile() { note('controlled-reconcile'); },
    bindingForUri(resource) { return [...bindings.values()].find(binding => !binding.disposed && binding.model.textEditorModel.uri.toString() === resource.toString() && session.files.get(binding.fileId)?.path === resource.path.slice('/workspace/repo/'.length)); },
    history(fileId) { if (!histories.has(fileId)) histories.set(fileId, new FileHistory(session, fileId)); return histories.get(fileId); },
    getText(fileId) { return getFileText(doc, fileId); },
    async upload(bytes) { const blob = digest(bytes); effects.push({ kind: 'upload', blob, bytes: Buffer.from(bytes).toString('base64') }); uploads.set(blob, Buffer.from(bytes)); note('upload-enter', { blob }); await uploadHook?.(blob); note('upload-return', { blob }); return blob; },
    async semantic(operations, preconditions, fileIds) {
      const candidate = cloneSourceDoc(doc);
      try {
        for (const op of operations) if (op.kind === 'edit') Y.applyUpdate(candidate, op.update);
        const texts = Object.fromEntries([...session.files.keys()].map(fileId => [fileId, getFileText(candidate, fileId).toString()]));
        effects.push({ kind: 'semantic', operations, preconditions, fileIds, texts }); note('semantic-enqueue', { preconditions });
        return { operationId: 'controlled-' + id, durability: 'controlled_component_only', revision: { id: 'controlled-revision' } };
      } finally { candidate.destroy(); }
    },
    enqueue(operations) { effects.push({ kind: 'enqueue', operations }); note('controlled-enqueue'); return { request: { operationId: 'controlled-eol' }, promise: Promise.resolve({ revision: { id: 'controlled-eol-revision' } }) }; },
    setEol(...args) { return ExactSessionSetEol.prototype.setEol.call(session, ...args); },
  };
  const descriptor = (key, value, extra = {}) => Object.freeze({ id: key, path: initial[key].path, version: initial[key].version, encoding: 'utf8', eol: 'lf', eolRevision: 'initial-' + key, utf8Bom: false, executable: false, bytes: Buffer.byteLength(value), blob: digest(value), ...extra });
  for (const [key, seed] of Object.entries(initial)) {
    const file = descriptor(key, seed.value); session.files.set(key, file); doc.getMap('manifest').set(key, file); getFileText(doc, key).insert(0, seed.value);
    const model = { uri: uri(seed.path), version: seed.nativeVersion, value: seed.value, disposed: false, getVersionId() { return this.version; }, getValue() { return this.value; }, isDisposed() { return this.disposed; } };
    native.set(key, model); bindings.set(key, { fileId: key, disposed: false, model: { textEditorModel: model } });
  }
  const adapter = new SourceBulkAdapter(session), guard = adapter.providerEdits;
  function install(key, value = native.get(key).value, metadata = {}, updateNative = true) {
    const old = session.files.get(key), changed = value !== native.get(key).value;
    const file = Object.freeze({ ...old, version: old.version + 1, bytes: Buffer.byteLength(value), blob: digest(value), ...metadata });
    session.files = new Map(session.files); session.files.set(key, file);
    doc.transact(() => { const text = getFileText(doc, key); if (text.toString() !== value) { text.delete(0, text.length); text.insert(0, value); } doc.getMap('manifest').set(key, file); }, { controlledPeer: true });
    if (updateNative) { const model = native.get(key); if (changed) model.version++; model.value = value; model.uri = uri(file.path); }
    note('controlled-commit', { fileId: key, version: file.version, path: file.path }); return file;
  }
  const textEdits = (key, replacement = names.next, text = native.get(key).value, path = session.files.get(key).path) => ranges(text, names.old).map(range => ({ resource: uri(path), textEdit: { range, text: replacement } }));
  const payload = (keys = ['A', 'B']) => ({ edits: keys.flatMap(key => textEdits(key)) });
  async function begin(earlier) { const capture = await guard.begin(bindings.get('A'), earlier); note('helper-capture', { versions: [...capture.files.values()].map(file => ({ fileId: file.id, version: file.version })), initiatingModelVersion: capture.modelVersion }); return capture; }
  async function wrapped(edits) { return guard.wrapWorkspaceEdit(await begin(), edits ? { edits } : payload()); }
  function state() { return { files: [...session.files.values()], native: [...native].map(([key, m]) => ({ key, uri: m.uri.toString(), version: m.version, value: m.value, disposed: m.disposed })), pending: session.pending.map(record => ({ fileIds: record.fileIds, operations: record.request.operations })), docHash: digest(Y.encodeStateAsUpdate(doc)), histories: [...histories].map(([key, history]) => ({ key, description: history.describe() })) }; }
  return { session, adapter, guard, bindings, native, doc, effects, events, uploads, note, install, textEdits, payload, begin, wrapped, state,
    resetFlushCount() { flushCount = 0; }, setUploadHook(hook) { uploadHook = hook; },
    close() { for (const history of histories.values()) history.dispose(); doc.destroy(); },
  };
}
function component(id, title, body) {
  test(id + ' ' + title, { timeout: 15000 }, async () => {
    const f = fixture(id); let result = 'failed', failure;
    try { await body(f); result = 'passed'; }
    catch (error) { failure = { name: error.name, message: error.message, code: error.code, stack: error.stack }; throw error; }
    finally { const record = { id, title, result, failure, events: f.events, effects: f.effects, finalState: f.state(), scope: 'controlled helper component; native integration tested separately' }; all.push(record); fs.writeFileSync(output + '/' + id + '.json', JSON.stringify(record, null, 2) + '\n'); f.close(); }
  });
}
const isStale = error => error.code === 'stale_source';
const semantics = f => f.effects.filter(item => item.kind === 'semantic');
function assertNoEffect(f, before) { assert.deepEqual(f.effects, []); if (before) assert.deepEqual(f.state(), before); }

component('Q61-D00', 'fresh exact helper and real conversion preserve one complete intended edit', async f => {
  const input = await f.wrapped(), converted = f.adapter.convert(input);
  assert.notEqual(converted, input.edits); assert.equal(converted[0].constructor.name, 'ResourceTextEdit'); assert.equal(f.guard.context(converted), f.guard.context(input));
  assert.equal((await f.adapter.apply(converted)).isApplied, true); assert.equal(semantics(f).length, 1);
  const actual = semantics(f)[0]; assert.deepEqual(actual.preconditions, [{ fileId: 'A', expectedVersion: 11 }, { fileId: 'B', expectedVersion: 17 }]);
  assert.equal(actual.texts.A, initial.A.value.replaceAll(names.old, names.next)); assert.equal(actual.texts.B, initial.B.value.replaceAll(names.old, names.next)); assert.equal(actual.texts.C, initial.C.value);
});
component('Q61-D01', 'helper capture held across controlled provider delay rejects changed second file', async f => {
  const entered = deferred(), release = deferred(), actualProviderObject = { async provide(model, name) { assert.equal(this, actualProviderObject); assert.equal(model, f.native.get('A')); assert.equal(name, names.next); const old = f.payload(); f.note('controlled-provider-enter'); entered.release(); await release.promise; f.note('controlled-provider-return'); return old; } };
  const operation = (async () => { const captured = await f.begin(); const result = await actualProviderObject.provide(f.native.get('A'), names.next); return f.guard.wrapWorkspaceEdit(captured, result); })();
  await entered.promise; const a = f.native.get('A'), aVersion = a.version; f.install('B', '// B moved while provider is pending\n' + initial.B.value); const peer = f.state(); release.release(); const held = await operation;
  await assert.rejects(f.adapter.apply(held), isStale); assert.equal(f.native.get('A'), a); assert.equal(a.version, aVersion); assertNoEffect(f, peer);
  const captureAt = f.events.find(e => e.event === 'helper-capture').sequence, providerAt = f.events.find(e => e.event === 'controlled-provider-enter').sequence, mutationAt = f.events.find(e => e.event === 'controlled-commit').sequence;
  assert.ok(captureAt < providerAt && providerAt < mutationAt); f.note('boundary-limit', { nativeCallerTimingProved: false });
});
component('Q61-D02', 'eager action retains discovery while waiting for application', async f => {
  const original = { title: 'Eager cross-file action', cacheId: 101, edit: f.payload() }, item = f.guard.bindCodeAction({ action: original }, await f.begin());
  f.install('B', '// menu waited\n' + initial.B.value); const peer = f.state(); await assert.rejects(f.adapter.apply(item.action.edit), isStale); assertNoEffect(f, peer);
});
for (const timing of ['before-resolve', 'during-resolve']) component('Q61-D03-' + timing, 'lazy discovery cannot be refreshed by a later resolve capture', async f => {
  const original = { title: 'Lazy cross-file action', cacheId: 207 }, item = f.guard.bindCodeAction({ action: original }, await f.begin()), descriptor = item.canvasSourceEditGuard;
  assert.equal(descriptor.originalAction, original); assert.equal(Object.keys(item).includes('canvasSourceEditGuard'), false);
  const prefix = '// Q61_LONG_PEER_' + 'P'.repeat(256) + '\n';
  if (timing === 'before-resolve') f.install('B', prefix + initial.B.value);
  const resolveCapture = await descriptor.beginResolve(), entered = deferred(), release = deferred();
  const returnedEdit = { edits: ranges(initial.B.value, names.old).map(range => ({ resource: uri(initial.B.path), textEdit: { range, text: names.next } })) };
  const provider = { async resolve(candidate) { assert.equal(candidate, original); f.note('controlled-resolver-enter'); entered.release(); await release.promise; f.note('controlled-resolver-return'); return returnedEdit; } };
  const resolving = provider.resolve(descriptor.originalAction); await entered.promise;
  if (timing === 'during-resolve') f.install('B', prefix + initial.B.value);
  // Every stale DTO range remains valid against current text: a missing discovery
  // guard must be caught by actual rejection/effects, never invalid-position noise.
  const lines = f.native.get('B').value.split('\n');
  for (const { textEdit: { range } } of returnedEdit.edits) assert.ok(range.startLineNumber >= 1 && range.endLineNumber <= lines.length && range.startColumn >= 1 && range.endColumn <= lines[range.endLineNumber - 1].length + 1);
  const peer = f.state(); release.release(); item.action.edit = descriptor.resolved(resolveCapture, await resolving);
  await assert.rejects(f.adapter.apply(item.action.edit), isStale); assertNoEffect(f, peer);
  assert.equal(f.guard.context(item.action.edit).captures.length, 2);
  if (timing === 'during-resolve') { const enter=f.events.find(e=>e.event==='controlled-resolver-enter').sequence, mutation=f.events.find(e=>e.event==='controlled-commit').sequence, returned=f.events.find(e=>e.event==='controlled-resolver-return').sequence; assert.ok(enter < mutation && mutation < returned); }
});
component('Q61-D04', 'own optimistic text is acknowledged before helper computation basis', async f => {
  const optimistic = '// own unsaved prefix\n' + initial.A.value, model = f.native.get('A'); model.value = optimistic; model.version++;
  const text = getFileText(f.doc, 'A'); text.delete(0, text.length); text.insert(0, optimistic); f.session.pending = [{ fileIds: ['A'], request: { operations: [{ kind: 'edit', fileIds: ['A'] }] } }];
  const waiting = deferred(), ack = deferred(); f.session.flushHook = async () => { waiting.release(); await ack.promise; f.install('A', optimistic, {}, false); f.session.pending = []; f.session.flushHook = undefined; };
  let computeStarted = false; const start = (async () => { const capture = await f.begin(); computeStarted = true; f.note('controlled-provider-enter'); return capture; })();
  await waiting.promise; assert.equal(computeStarted, false); const version = model.version; ack.release(); const capture = await start;
  assert.equal(capture.files.get('A').version, 12); assert.equal(capture.modelVersion, version); assert.equal(capture.model, model);
  await f.adapter.apply(f.guard.wrapWorkspaceEdit(capture, f.payload(['A']))); assert.equal(semantics(f).length, 1); assert.deepEqual(semantics(f)[0].preconditions, [{ fileId: 'A', expectedVersion: 12 }]); assert.equal(semantics(f)[0].texts.A, optimistic.replaceAll(names.old, names.next));
});
for (const change of ['model', 'publication-map']) component('Q61-D05-' + change, 'setup change rejects instead of silently sampling a new basis', async f => {
  const entered = deferred(), release = deferred();
  if (change === 'model') f.session.flushHook = async () => { entered.release(); await release.promise; };
  else f.session.settledHook = async () => { entered.release(); await release.promise; };
  const begin = f.begin(); await entered.promise; if (change === 'model') f.native.get('A').version++; else f.install('C', '// new map during setup\n' + initial.C.value); release.release();
  await assert.rejects(begin, isStale); assertNoEffect(f); assert.equal(f.events.some(e => e.event === 'helper-capture'), false);
});
component('Q61-D06', 'unrelated source commit after capture remains acceptable', async f => {
  const input = await f.wrapped(); f.install('C', '// unrelated newer head\n' + initial.C.value); const c = f.native.get('C').value; await f.adapter.apply(input);
  assert.equal(semantics(f).length, 1); assert.deepEqual(semantics(f)[0].preconditions, [{ fileId: 'A', expectedVersion: 11 }, { fileId: 'B', expectedVersion: 17 }]); assert.equal(semantics(f)[0].texts.C, c);
});
component('Q61-D07', 'reused WorkspaceEdit and edit array cannot mutate or refresh an old wrapper', async f => {
  const original = f.payload(['B']), array = original.edits, old = f.guard.wrapWorkspaceEdit(await f.begin(), original); f.install('B', '// moved\n' + initial.B.value);
  array.splice(0, array.length, ...f.textEdits('B', 'freshName')); const fresh = f.guard.wrapWorkspaceEdit(await f.begin(), original);
  assert.notEqual(old.edits, array); assert.notEqual(fresh.edits, old.edits); assert.equal(old.edits[0].textEdit.text, names.next); assert.equal(old.edits[0].textEdit.range.startLineNumber, 1);
  await assert.rejects(f.adapter.apply(old), isStale); assertNoEffect(f); await f.adapter.apply(fresh); assert.equal(semantics(f).length, 1); assert.equal(semantics(f)[0].texts.B, f.native.get('B').value.replaceAll(names.old, 'freshName'));
});
component('Q61-D08', 'same original lazy candidate reused without source or payload change invalidates old owner', async f => {
  const original = { title: 'Same object', cacheId: 300 }, old = f.guard.bindCodeAction({ action: original }, await f.begin()), fresh = f.guard.bindCodeAction({ action: original }, await f.begin());
  assert.deepEqual([...f.session.files.values()].map(x => x.version), [11, 17, 23]); await assert.rejects(old.canvasSourceEditGuard.beginResolve(), isStale); assertNoEffect(f);
  const next = await fresh.canvasSourceEditGuard.beginResolve(), provider = { async resolve(candidate) { assert.equal(candidate, original); return f.payload(['B']); } };
  fresh.action.edit = fresh.canvasSourceEditGuard.resolved(next, await provider.resolve(fresh.canvasSourceEditGuard.originalAction)); await f.adapter.apply(fresh.action.edit); assert.equal(semantics(f).length, 1);
});
component('Q61-D09', 'same-source mutated original candidate/edit/command gets a fresh immutable projection', async f => {
  const command = { id: 'original.command', title: 'Original command', arguments: ['selected'] }, rawEdit = f.payload(['B']), original = { title: 'Original action', cacheId: 401, command, edit: rawEdit };
  const old = f.guard.bindCodeAction({ action: original }, await f.begin()); original.title = 'New action'; original.cacheId = 402; command.id = 'new.command'; command.arguments.push('new'); rawEdit.edits[0].textEdit.text = 'newTarget';
  const fresh = f.guard.bindCodeAction({ action: original }, await f.begin()); assert.equal(old.action.title, 'Original action'); assert.equal(old.action.command.id, 'original.command'); assert.deepEqual(old.action.command.arguments, ['selected']); assert.notEqual(old.action.command, command); assert.notEqual(old.action.command.arguments, command.arguments); assert.equal(old.action.edit.edits[0].textEdit.text, names.next);
  await assert.rejects(f.adapter.apply(old.action.edit), isStale); assertNoEffect(f); await f.adapter.apply(fresh.action.edit); assert.equal(semantics(f).length, 1); assert.equal(semantics(f)[0].texts.B, initial.B.value.replace(names.old, 'newTarget').replace(names.old, names.next));
});
component('Q61-D10', 'lazy original identity survives legitimate resolve and later command mutation invalidates edit', async f => {
  const command = { id: 'selected.command', title: 'Selected', arguments: [7] }, original = Object.create({ get title() { return 'Inherited lazy action'; }, get command() { return command; } }); original.cacheId = 501;
  const item = f.guard.bindCodeAction({ action: original }, await f.begin()), descriptor = item.canvasSourceEditGuard, capture = await descriptor.beginResolve();
  const provider = { async resolve(candidate) { assert.equal(this, provider); assert.equal(candidate, original); const edit = f.payload(['B']); candidate.edit = edit; return edit; } };
  item.action.edit = descriptor.resolved(capture, await provider.resolve(descriptor.originalAction)); assert.equal(f.guard.context(item.action.edit).captures.length, 2); assert.equal(item.action.title, 'Inherited lazy action'); assert.equal(item.action.command.id, 'selected.command');
  command.id = 'later.command'; command.arguments.push(9); assert.equal(item.action.command.id, 'selected.command'); assert.deepEqual(item.action.command.arguments, [7]);
  await assert.rejects(f.adapter.apply(item.action.edit), isStale); assertNoEffect(f); f.note('boundary-limit', { actualCommandExecutionAndNotificationTested: false });
});
component('Q61-D11', 'actual ResourceEdit conversion rejects stale peer state before structural context checks', async f => {
  const a = await f.wrapped(), b = await f.wrapped(), converted = f.adapter.convert(a);
  const prefix = '// Q61_LONG_PEER_' + 'P'.repeat(256) + '\n'; f.install('B', prefix + initial.B.value); const peer=f.state();
  // Native options deliberately absent: if provenance transfer is lost this is
  // an ordinary public batch and would accept corrupt but in-bounds old ranges.
  await assert.rejects(f.adapter.apply(converted), isStale); assertNoEffect(f,peer);
  assert.equal(f.guard.context(converted), f.guard.context(a));
  for (const bad of [ResourceEdit.convert(a), [...converted], [...converted, ...f.adapter.convert(b)]]) assert.throws(() => f.guard.assertFresh(bad, bad, { code: 'undoredo.rename' }), isStale);
});
for (const kind of ['create', 'rename']) component('Q61-D12-' + kind, 'pending absent destination conflicts even without an existing target ID', async f => {
  const input = await f.wrapped([{ newResource: uri('src/new-destination.ts') }]); f.session.pending.push({ fileIds: ['unknown-to-manifest'], request: { operations: [{ kind, fileId: 'unknown-to-manifest', path: 'src/new-destination.ts' }] } });
  const pending = f.state(); await assert.rejects(f.adapter.apply(input), isStale); assertNoEffect(f, pending);
});
for (const kind of ['create', 'rename']) component('Q61-D13-' + kind, 'virtual structural destination remains valid for following text edit', async f => {
  const path = 'src/virtual-destination.ts', old = kind === 'create' ? 'export const adjustValue = 2;\n' : initial.B.value;
  const structural = kind === 'create' ? { newResource: uri(path), options: { contents: Promise.resolve(new TextEncoder().encode(old)) } } : { oldResource: uri(initial.B.path), newResource: uri(path) };
  const text = ranges(old, names.old).map(range => ({ resource: uri(path), textEdit: { range, text: names.next } })); await f.adapter.apply(await f.wrapped([structural, ...text])); assert.equal(semantics(f).length, 1);
  const effect = semantics(f)[0]; assert.deepEqual(effect.preconditions, kind === 'create' ? [] : [{ fileId: 'B', expectedVersion: 17 }]);
  if (kind === 'create') { const create = effect.operations.find(x => x.kind === 'create'); assert.equal(f.uploads.get(create.blob).toString('utf8'), old.replaceAll(names.old, names.next)); }
  else { assert.ok(effect.operations.some(x => x.kind === 'rename' && x.path === path)); assert.equal(effect.texts.B, old.replaceAll(names.old, names.next)); }
});
component('Q61-D14', 'staleness during contents wait starts no new upload or semantic append', async f => {
  const entered = deferred(), release = deferred(), contents = { then(yes, no) { entered.release(); return release.promise.then(yes, no); } };
  const input = await f.wrapped([...f.textEdits('B'), { newResource: uri('src/awaited-create.ts'), options: { contents } }]), apply = f.adapter.apply(input);
  await entered.promise; f.install('B', '// changed while content waited\n' + initial.B.value); const peer = f.state(); release.release(new TextEncoder().encode('new file\n')); await assert.rejects(apply, isStale); assertNoEffect(f, peer);
});
component('Q61-D15', 'change during started upload may leave transfer but prevents semantic append', async f => {
  const entered = deferred(), release = deferred(); f.setUploadHook(async () => { entered.release(); await release.promise; });
  const input = await f.wrapped([...f.textEdits('B'), { newResource: uri('src/inflight-create.ts'), options: { contents: Promise.resolve(new TextEncoder().encode('new file\n')) } }]), apply = f.adapter.apply(input);
  await entered.promise; assert.equal(f.effects.filter(x => x.kind === 'upload').length, 1); f.install('B', '// peer during upload\n' + initial.B.value); const peer = f.state(); release.release(); await assert.rejects(apply, isStale); assert.equal(semantics(f).length, 0); assert.equal(f.effects.length, 1); assert.deepEqual(f.state(), peer);
});
component('Q61-D16', 'guarded EOL inner flush rejects before enqueue without undo/redo mutation', async f => {
  const input = await f.wrapped([{ resource: uri(initial.A.path), textEdit: { eol: 1 } }]), history = f.session.history('A'), undo = history.undo, redo = history.redo;
  undo.push({ kind: 'text', reason: 'retained undo' }); redo.push({ kind: 'text', reason: 'retained redo' }); const undoBefore = [...undo], redoBefore = [...redo];
  f.resetFlushCount(); const entered = deferred(), release = deferred(); f.session.flushHook = async ordinal => { if (ordinal === 3) { f.note('inner-setEol-flush-held'); entered.release(); await release.promise; } };
  const apply = f.adapter.apply(input); await entered.promise; assert.equal(history.busy, true); f.install('A', f.native.get('A').value, { eolRevision: 'peer-format-lineage' }, false); release.release(); await assert.rejects(apply, isStale);
  assert.equal(history.undo, undo); assert.equal(history.redo, redo); assert.deepEqual(undo, undoBefore); assert.deepEqual(redo, redoBefore); assert.equal(history.busy, false); assertNoEffect(f);
});
component('Q61-D17', 'replacement initiating native model at equal URI/text/version remains stale', async f => {
  const input = await f.wrapped(), old = f.native.get('A'), replacement = { ...old }; f.bindings.get('A').model.textEditorModel = replacement; assert.equal(replacement.uri.toString(), old.uri.toString()); assert.equal(replacement.version, old.version); assert.equal(replacement.value, old.value);
  await assert.rejects(f.adapter.apply(input), isStale); assertNoEffect(f);
});
test.after(() => {
  const report = { schemaVersion: 1, kind: 'independent_provider_helper_component_probe', sourceCommit: inputs.sourceCommit, inputManifestSha256: digest(fs.readFileSync(new URL('inputs.json', base))), checks: all.map(({ id, title, result, failure }) => ({ id, title, result, failure })), pass: all.filter(x => x.result === 'passed').length, fail: all.filter(x => x.result !== 'passed').length, boundary: 'Controlled helper component inputs; actual native provider/command/notification paths are tested separately, not by this helper file. No durable DB/browser/provider/runtime or product gate proof.', nativeHookProtectionQualified: false, architectureProofsVerified: [], productReleaseGatesPassed: [], normalGroupsQualified: [], mutantsQualified: [], scratchQualified: [] };
  fs.writeFileSync(output + '/report.json', JSON.stringify(report, null, 2) + '\n');
});
