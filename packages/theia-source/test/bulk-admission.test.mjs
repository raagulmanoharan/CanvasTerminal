// Actual adapter and pinned ResourceEdit/Yjs; observation stubs detect any admission call.
// This establishes preflight behavior, not service/database atomicity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSourceDoc, getFileText } from '@canvas/source-runtime';
import { ResourceTextEdit, ResourceFileEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { URI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { SourceBulkAdapter } from '../src/browser/bulk.js';
const a = URI.file('/workspace/repo/a.ts'), b = URI.file('/workspace/repo/b.ts');
function fixture() {
  const doc = createSourceDoc();
  const file = { id: 'file-a', path: 'a.ts', version: 1, encoding: 'utf8', eol: 'lf', eolRevision: 'rev-0', utf8Bom: false };
  doc.getMap('manifest').set(file.id, file); getFileText(doc, file.id).insert(0, 'old\n');
  const effects = [];
  const session = { doc, files: new Map([[file.id, file]]), isVariant: () => false, assertWritable() {}, async flush() {}, async upload() { effects.push('upload'); return 'a'.repeat(64); }, async semantic() { effects.push('append'); }, history() { return { async changeEol() { effects.push('eol'); } }; } };
  return { doc, effects, adapter: new SourceBulkAdapter(session) };
}
const eol = () => new ResourceTextEdit(a, { eol: 1 });
const remove = () => new ResourceFileEdit(a, undefined);
const create = () => new ResourceFileEdit(undefined, b, { contents: Promise.resolve(new TextEncoder().encode('new\n')) });
const text = () => new ResourceTextEdit(a, { range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 }, text: 'new' });
for (const [name, edits] of [
  ['text', () => [eol(), text()]],
  ['same-file delete', () => [eol(), remove()]],
  ['same-file delete and create', () => [eol(), remove(), create()]],
]) test(`compound EOL plus ${name} rejects before upload or append`, async () => {
  const f = fixture();
  try { await assert.rejects(f.adapter.apply(edits()), error => error.code === 'unsupported_writer'); assert.deepEqual(f.effects, []); }
  finally { f.doc.destroy(); }
});
test('standalone EOL still delegates to guarded history', async () => {
  const f = fixture();
  try { assert.equal((await f.adapter.apply([eol()])).isApplied, true); assert.deepEqual(f.effects, ['eol']); }
  finally { f.doc.destroy(); }
});
