// Actual public WorkspaceEdit/TextEdit, extension implementation, conversion and
// pinned frontend method. Only RPC transport and source-effect observers are fixtures.
// No browser/service/database atomicity is claimed by this component regression.
import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { WorkspaceEdit, TextEdit, EndOfLine, URI, Position, Range } from '@theia/plugin-ext/lib/plugin/types-impl.js';
import { TextEditorsExtImpl } from '@theia/plugin-ext/lib/plugin/text-editors.js';
import { EditorsAndDocumentsExtImpl } from '@theia/plugin-ext/lib/plugin/editors-and-documents.js';
import { fromTextEdit } from '@theia/plugin-ext/lib/plugin/type-converters.js';
import { WorkspaceTextEditDto, WorkspaceNotebookCellEditDto } from '@theia/plugin-ext/lib/common/plugin-api-rpc.js';
import { ArrayUtils } from '@theia/core/lib/common/array-utils.js';
import { ResourceEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { URI as MonacoURI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { Y, createSourceDoc, getFileText } from '@canvas/source-runtime';
import { SourceBulkAdapter } from '../src/browser/bulk.js';
const require = createRequire(import.meta.url);
const converterSource = await readFile(require.resolve('@theia/plugin-ext/lib/main/browser/languages-main.js'), 'utf8');
const converterBody = converterSource.slice(converterSource.indexOf('export function toMonacoWorkspaceEdit'), converterSource.indexOf('//# sourceMappingURL'));
const toMonacoWorkspaceEdit = new Function('monaco', 'WorkspaceTextEditDto', converterBody.replace('export function', 'return function'))({ Uri: MonacoURI }, WorkspaceTextEditDto);
const mainSource = await readFile(require.resolve('@theia/plugin-ext/lib/main/browser/text-editors-main.js'), 'utf8');
const applyBody = mainSource.slice(mainSource.indexOf('    async $tryApplyWorkspaceEdit('), mainSource.indexOf('    $tryInsertSnippet('));
const Main = new Function('ArrayUtils', 'WorkspaceNotebookCellEditDto', 'toMonacoWorkspaceEdit', 'ResourceEdit', 'toNotebookWorspaceEdit', `return class NativeMain { ${applyBody} }`)(ArrayUtils, WorkspaceNotebookCellEditDto, toMonacoWorkspaceEdit, ResourceEdit, () => { throw Error('Unexpected notebook path'); });
const a = URI.file('/workspace/repo/a.ts'), b = URI.file('/workspace/repo/b.ts'), c = URI.file('/workspace/repo/c.ts');
function fixture() {
  const doc = createSourceDoc(), files = new Map(), effects = [], requests = [];
  for (const [id, uri] of [['file-a', a], ['file-b', b]]) {
    const file = { id, path: uri.path.split('/').at(-1), version: 1, encoding: 'utf8', eol: 'lf', eolRevision: 'rev-0', utf8Bom: false };
    files.set(id, file); doc.getMap('manifest').set(id, file); getFileText(doc, id).insert(0, 'original\n');
  }
  const session = { doc, files, isVariant: () => false, assertWritable() {}, async flush() {}, bindingForUri: () => ({ model: { textEditorModel: { getVersionId: () => 1 } } }),
    async upload() { effects.push({ kind: 'upload' }); return 'a'.repeat(64); },
    async semantic(operations, preconditions) { effects.push({ kind: 'append', operations, preconditions }); for (const operation of operations) if (operation.kind === 'edit') Y.applyUpdate(doc, operation.update); },
    history(fileId) { return { async changeEol(eol) { effects.push({ kind: 'eol', fileId, eol }); } }; },
  };
  const adapter = new SourceBulkAdapter(session), main = new Main(); main.bulkEditService = { apply: (edits, options) => adapter.apply(edits, options) };
  const manager = new EditorsAndDocumentsExtImpl(); manager.rpc = { getProxy: () => ({}) };
  manager.acceptEditorsAndDocumentsDelta({ addedDocuments: [a, b].map(uri => ({ uri, lines: ['original', ''], EOL: '\n', modeId: 'typescript', versionId: 1, isDirty: false, encoding: 'utf8' })) });
  const rpc = { getProxy: () => ({ $tryApplyWorkspaceEdit(dto, metadata) { const serialized = JSON.parse(JSON.stringify(dto)); requests.push(serialized); return main.$tryApplyWorkspaceEdit(serialized, metadata); } }) };
  const api = new TextEditorsExtImpl(rpc, manager);
  return { doc, effects, requests, api, adapter, close() { doc.destroy(); } };
}

test('ordinary public text conversion retains its exact range/text and undefined-EOL shape', () => {
  const edit = TextEdit.replace(new Range(1, 2, 3, 4), 'replacement');
  assert.deepEqual(fromTextEdit(edit), { text: 'replacement', range: { startLineNumber: 2, startColumn: 3, endLineNumber: 4, endColumn: 5 } });
  edit.newEol = undefined;
  assert.equal(Object.hasOwn(fromTextEdit(edit), 'eol'), false);
});
for (const [eol, native, expected] of [[EndOfLine.LF, 0, 'lf'], [EndOfLine.CRLF, 1, 'crlf']]) {
  test(`public standalone EOL ${eol} survives both converters and guarded history`, async () => {
    const f = fixture(), edit = new WorkspaceEdit(); edit.set(a, [TextEdit.setEndOfLine(eol)]);
    try {
      assert.equal(await f.api.applyWorkspaceEdit(edit), true);
      assert.equal(f.requests[0].edits[0].textEdit.eol, native);
      assert.deepEqual(f.effects, [{ kind: 'eol', fileId: 'file-a', eol: expected }]);
      assert.equal(getFileText(f.doc, 'file-a').toString(), 'original\n');
    } finally { f.close(); }
  });
  for (const target of [a, b]) test(`public EOL ${eol} plus ${target === a ? 'same' : 'different'} file text rejects the entire intent`, async () => {
    const f = fixture(), edit = new WorkspaceEdit(); edit.set(a, [TextEdit.setEndOfLine(eol)]); edit.insert(target, new Position(0, 0), 'MUST_NOT_COMMIT\n');
    try {
      assert.equal(await f.api.applyWorkspaceEdit(edit), false);
      assert.deepEqual(f.effects, []);
      assert.equal(getFileText(f.doc, 'file-a').toString(), 'original\n'); assert.equal(getFileText(f.doc, 'file-b').toString(), 'original\n');
    } finally { f.close(); }
  });
}
for (const eol of [EndOfLine.LF, EndOfLine.CRLF]) for (const operation of ['delete', 'rename', 'create', 'delete-and-create']) test(`public EOL ${eol} plus ${operation} rejects before upload/append`, async () => {
  const f = fixture(), edit = new WorkspaceEdit(); edit.set(a, [TextEdit.setEndOfLine(eol)]);
  if (operation.startsWith('delete')) edit.deleteFile(a);
  if (operation === 'rename') edit.renameFile(a, c);
  if (operation.includes('create')) edit.createFile(c);
  try { assert.equal(await f.api.applyWorkspaceEdit(edit), false); assert.deepEqual(f.effects, []); }
  finally { f.close(); }
});
for (const eol of [EndOfLine.LF, EndOfLine.CRLF]) test(`one public TextEdit carrying both replacement text and EOL ${eol} rejects atomically`, async () => {
  const f = fixture(), edit = new WorkspaceEdit(), compound = TextEdit.insert(new Position(0, 0), 'MUST_NOT_COMMIT\n'); compound.newEol = eol; edit.set(a, [compound]);
  try { assert.equal(await f.api.applyWorkspaceEdit(edit), false); assert.deepEqual(f.effects, []); }
  finally { f.close(); }
});
for (const eol of [0, 3, -1, NaN, Infinity, null, false]) test(`invalid public EOL ${String(eol)} rejects before any RPC/submission`, async () => {
  const f = fixture(), edit = new WorkspaceEdit(); edit.set(a, [TextEdit.setEndOfLine(eol)]); edit.insert(b, new Position(0, 0), 'MUST_NOT_COMMIT\n');
  try { await assert.rejects(async () => f.api.applyWorkspaceEdit(edit), /EOL/); assert.deepEqual(f.requests, []); assert.deepEqual(f.effects, []); }
  finally { f.close(); }
});
test('ordinary public text-only edit still reaches one source submission', async () => {
  const f = fixture(), edit = new WorkspaceEdit(); edit.insert(b, new Position(0, 0), 'valid\n');
  try { assert.equal(await f.api.applyWorkspaceEdit(edit), true); assert.equal(f.effects.length, 1); assert.equal(f.effects[0].kind, 'append'); assert.equal(getFileText(f.doc, 'file-b').toString(), 'valid\noriginal\n'); }
  finally { f.close(); }
});
