import assert from 'node:assert/strict';
import{createHash}from'node:crypto';
import{createSourceDoc,cloneSourceDoc,getFileText,Y}from'./source/node_modules/@canvas/source-runtime/index.js';
import{URI}from'./source/node_modules/@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import{SourceBulkAdapter}from'./source/packages/theia-source/src/browser/bulk.js';
import{FileHistory}from'./source/packages/theia-source/src/browser/history.js';
import ExactSessionSetEol from './session-set-eol-extract.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const uri=path=>URI.file('/workspace/repo/'+path);
const names={old:'adjustValue',next:'renamedValue'};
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
export function fixture(id) {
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

export {initial,names,ranges};
