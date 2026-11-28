// Real public API/manager/converters/native method/adapter. Transport and source
// effects are controlled component inputs; these tests do not claim durable writes.
import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { WorkspaceEdit, TextEdit, SnippetTextEdit, SnippetString, URI, Position, Range } from '@theia/plugin-ext/lib/plugin/types-impl.js';
import { TextEditorsExtImpl } from '@theia/plugin-ext/lib/plugin/text-editors.js';
import { EditorsAndDocumentsExtImpl } from '@theia/plugin-ext/lib/plugin/editors-and-documents.js';
import { fromWorkspaceEdit } from '@theia/plugin-ext/lib/plugin/type-converters.js';
import { WorkspaceTextEditDto, WorkspaceNotebookCellEditDto } from '@theia/plugin-ext/lib/common/plugin-api-rpc.js';
import { ArrayUtils } from '@theia/core/lib/common/array-utils.js';
import { ResourceEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { URI as MonacoURI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { Y, createSourceDoc, getFileText, cloneSourceDoc } from '@canvas/source-runtime';
import { SourceBulkAdapter } from '../src/browser/bulk.js';
const require = createRequire(import.meta.url);
const converterSource = await readFile(require.resolve('@theia/plugin-ext/lib/main/browser/languages-main.js'), 'utf8');
const converterBody = converterSource.slice(converterSource.indexOf('export function toMonacoWorkspaceEdit'), converterSource.indexOf('//# sourceMappingURL'));
const toMonacoWorkspaceEdit = new Function('monaco', 'WorkspaceTextEditDto', converterBody.replace('export function', 'return function'))({ Uri: MonacoURI }, WorkspaceTextEditDto);
const mainSource = await readFile(require.resolve('@theia/plugin-ext/lib/main/browser/text-editors-main.js'), 'utf8');
const applyBody = mainSource.slice(mainSource.indexOf('    async $tryApplyWorkspaceEdit('), mainSource.indexOf('    $tryInsertSnippet('));
const Main = new Function('ArrayUtils', 'WorkspaceNotebookCellEditDto', 'toMonacoWorkspaceEdit', 'ResourceEdit', 'toNotebookWorspaceEdit', `return class NativeMain { ${applyBody} }`)(ArrayUtils, WorkspaceNotebookCellEditDto, toMonacoWorkspaceEdit, ResourceEdit, () => { throw Error('Unexpected notebook path'); });
const a = URI.file('/workspace/repo/a.ts'), b = URI.file('/workspace/repo/b.ts'), c = URI.file('/workspace/repo/c.ts');
function fixture({ document = true, advanceAtRpc = false } = {}) {
  const doc = createSourceDoc(), files = new Map(), effects = [], requests = [], native = [], errors = [];
  let nativeVersion = 7;
  for (const [id, path] of [['file-a', 'a.ts'], ['file-b', 'b.ts']]) {
    const file = { id, path, version: 1, encoding: 'utf8', eol: 'lf', eolRevision: 'rev-0', utf8Bom: false };
    files.set(id, file); doc.getMap('manifest').set(id, file); getFileText(doc, id).insert(0, 'before\n');
  }
  function advance() {
    getFileText(doc, 'file-a').insert(0, 'peer!!\n');
    const file = { ...files.get('file-a'), version: 2 }; files.set(file.id, file); doc.getMap('manifest').set(file.id, file); nativeVersion = 8;
  }
  const session = { doc, files, isVariant: () => false, assertWritable() {}, async flush() {}, bindingForUri: uri => ({ model: { textEditorModel: { getVersionId: () => uri.path.endsWith('/a.ts') ? nativeVersion : 7 } } }),
    async upload() { effects.push({ kind: 'upload' }); return 'a'.repeat(64); },
    async semantic(operations, preconditions) {
      const preview = cloneSourceDoc(doc);
      try { for (const operation of operations) if (operation.kind === 'edit') Y.applyUpdate(preview, operation.update); effects.push({ kind: 'semantic', preconditions, text: getFileText(preview, 'file-a').toString() }); }
      finally { preview.destroy(); }
    },
  };
  const adapter = new SourceBulkAdapter(session), main = new Main();
  main.bulkEditService = { async apply(edits, options) { native.push(edits); try { return await adapter.apply(edits, options); } catch (error) { errors.push(error); throw error; } } };
  const manager = new EditorsAndDocumentsExtImpl(); manager.rpc = { getProxy: () => ({}) };
  if (document) manager.acceptEditorsAndDocumentsDelta({ addedDocuments: [a, b].map(uri => ({ uri, lines: ['before', ''], EOL: '\n', modeId: 'typescript', versionId: 7, isDirty: false, encoding: 'utf8' })) });
  const rpc = { getProxy: () => ({ $tryApplyWorkspaceEdit(dto, metadata) { const serialized = JSON.parse(JSON.stringify(dto)); requests.push(serialized); if (advanceAtRpc) advance(); return main.$tryApplyWorkspaceEdit(serialized, metadata); } }) };
  return { doc, effects, requests, native, errors, manager, main, advance, api: new TextEditorsExtImpl(rpc, manager), close() { doc.destroy(); } };
}
const replace = () => TextEdit.replace(new Range(0, 0, 0, 6), 'AFTER');
for (const kind of ['text', 'snippet']) test(`actual document wrapper version survives public ${kind} conversion and native revival`, () => {
  const f = fixture(), edit = new WorkspaceEdit();
  edit.set(a, [kind === 'text' ? replace() : SnippetTextEdit.replace(new Range(0, 0, 0, 6), new SnippetString('AFTER'))]);
  try {
    assert.equal(f.manager.getDocument(a.toString()).version, undefined);
    assert.equal(f.manager.getDocument(a.toString()).document.version, 7);
    const dto = JSON.parse(JSON.stringify(fromWorkspaceEdit(edit, f.manager)));
    assert.equal(dto.edits[0].modelVersionId, 7);
    const [native] = ResourceEdit.convert(toMonacoWorkspaceEdit(dto)); assert.equal(native.versionId, 7);
    if (kind === 'snippet') assert.equal(native.textEdit.insertAsSnippet, true);
  } finally { f.close(); }
});
test('actual public current-version text edit remains one source submission', async () => {
  const f = fixture(), edit = new WorkspaceEdit(); edit.set(a, [replace()]);
  try { assert.equal(await f.api.applyWorkspaceEdit(edit), true); assert.equal(f.requests[0].edits[0].modelVersionId, 7); assert.equal(f.native[0][0].versionId, 7); assert.deepEqual(f.effects, [{ kind: 'semantic', preconditions: [{ fileId: 'file-a', expectedVersion: 1 }], text: 'AFTER\n' }]); }
  finally { f.close(); }
});
test('actual public stale edit preserves the peer prefix and rejects before source submission', async () => {
  const f = fixture({ advanceAtRpc: true }), edit = new WorkspaceEdit(); edit.set(a, [replace()]);
  try { assert.equal(await f.api.applyWorkspaceEdit(edit), false); assert.equal(f.errors[0].code, 'stale_source'); assert.deepEqual(f.effects, []); assert.equal(getFileText(f.doc, 'file-a').toString(), 'peer!!\nbefore\n'); }
  finally { f.close(); }
});
test('one stale public text edit rejects a batch containing earlier text and create before any upload', async () => {
  const f = fixture({ advanceAtRpc: true }), edit = new WorkspaceEdit(); edit.insert(b, new Position(0, 0), 'MUST_NOT_COMMIT\n'); edit.createFile(c); edit.set(a, [replace()]);
  try { assert.equal(await f.api.applyWorkspaceEdit(edit), false); assert.equal(f.errors[0].code, 'stale_source'); assert.deepEqual(f.effects, []); assert.equal(getFileText(f.doc, 'file-b').toString(), 'before\n'); }
  finally { f.close(); }
});
test('an explicitly versioned incoming DTO independently reaches the native stale guard', async () => {
  const f = fixture(); f.advance();
  try {
    const result = await f.main.$tryApplyWorkspaceEdit({ edits: [{ resource: a, modelVersionId: 7, textEdit: { range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 7 }, text: 'AFTER' } }] });
    assert.equal(result, false); assert.equal(f.native[0][0].versionId, 7); assert.equal(f.errors[0].code, 'stale_source'); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
test('a missing optional document keeps the actual public edit unversioned', async () => {
  const f = fixture({ document: false }), edit = new WorkspaceEdit(); edit.set(a, [replace()]);
  try { assert.equal(await f.api.applyWorkspaceEdit(edit), true); assert.equal(Object.hasOwn(f.requests[0].edits[0], 'modelVersionId'), false); assert.equal(f.native[0][0].versionId, undefined); assert.equal(f.effects.length, 1); }
  finally { f.close(); }
});
for (const kind of ['text', 'snippet']) test(`provider ${kind} conversion without a manager remains unversioned`, () => {
  const edit = new WorkspaceEdit(); edit.set(a, [kind === 'text' ? replace() : SnippetTextEdit.insert(new Position(0, 0), new SnippetString('AFTER'))]);
  const dto = JSON.parse(JSON.stringify(fromWorkspaceEdit(edit)));
  assert.equal(Object.hasOwn(dto.edits[0], 'modelVersionId'), false); assert.equal(ResourceEdit.convert(toMonacoWorkspaceEdit(dto))[0].versionId, undefined);
});
test('file operation options/metadata remain unchanged by native text version mapping', () => {
  const dto = { edits: [{ oldResource: a, newResource: b, options: { overwrite: false }, metadata: { label: 'rename' } }] };
  const [native] = ResourceEdit.convert(toMonacoWorkspaceEdit(dto));
  assert.equal(native.oldResource.toString(), a.toString()); assert.equal(native.newResource.toString(), b.toString()); assert.deepEqual(native.options, dto.edits[0].options); assert.deepEqual(native.metadata, dto.edits[0].metadata);
});
test('preserving snippet versions does not admit unsupported source snippet writers', async () => {
  const f = fixture(), edit = new WorkspaceEdit(); edit.set(a, [SnippetTextEdit.insert(new Position(0, 0), new SnippetString('AFTER'))]);
  try { assert.equal(await f.api.applyWorkspaceEdit(edit), false); assert.equal(f.native[0][0].versionId, 7); assert.equal(f.errors[0].code, 'unsupported_writer'); assert.deepEqual(f.effects, []); }
  finally { f.close(); }
});
