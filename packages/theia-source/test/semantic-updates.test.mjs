// Actual adapter/session/Yjs with retained metadata and unrelated text history.
// Admission/database behavior is separately checked against the real service validator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Y, createSourceDoc, cloneSourceDoc, getFileText } from '@canvas/source-runtime';
import { ResourceTextEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { URI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { SourceBulkAdapter } from '../src/browser/bulk.js';
import { SourceWorkspaceSession } from '../src/browser/session.js';
import { SourcePublication } from '../src/browser/publication.js';
function seed(doc) {
  const files = new Map();
  for (const [id, text] of [['a', 'const x={one:1,two:2};\n'], ['b', 'peer text\n']]) {
    const file = { id, path: `${id}.ts`, version: 1, encoding: 'utf8', eol: 'lf', utf8Bom: false, eolRevision: 'r0', executable: false, blob: 'a'.repeat(64), bytes: text.length };
    doc.getMap('manifest').set(id, file); getFileText(doc, id).insert(0, text);
    const next = { ...file, version: 2 }; doc.getMap('manifest').set(id, next); files.set(id, next);
  }
  const unrelated = getFileText(doc, 'b'); unrelated.insert(0, 'old-'); unrelated.delete(0, 4);
  return files;
}
function edit(id, start, end, text) { return new ResourceTextEdit(URI.file(`/workspace/repo/${id}.ts`), { range: { startLineNumber: 1, startColumn: start + 1, endLineNumber: 1, endColumn: end + 1 }, text }); }
function fixture() {
  const doc = createSourceDoc(), files = seed(doc), submissions = [];
  const session = { doc, files, enabled: true, isVariant: () => false, assertWritable() {}, async flush() {}, async semantic(operations) { submissions.push(operations); } };
  return { doc, submissions, adapter: new SourceBulkAdapter(session) };
}
function apply(doc, operation) {
  const result = cloneSourceDoc(doc); for (const file of result.getMap('manifest').values()) getFileText(result, file.id);
  Y.applyUpdate(result, operation.update); return result;
}
function deletions(doc, update) {
  const result = [];
  for (const [client, intervals] of Y.decodeUpdate(update).ds.clients) for (const interval of intervals) {
    let clock = interval.clock; const end = clock + interval.len;
    while (clock < end) {
      const item = Y.getItem(doc.store, Y.createID(client, clock)), next = Math.min(end, item.id.clock + item.length);
      assert.ok(next > clock); result.push({ root: [...doc.share].find(([, value]) => value === item.parent)?.[0], length: next - clock, content: item.content.constructor.name }); clock = next;
    }
  }
  return result;
}
test('seven formatter insertions exclude all historical manifest/text deletions', async () => {
  const f = fixture(); let result;
  try {
    await f.adapter.apply([7, 8, 9, 13, 15, 19, 20].map(offset => edit('a', offset, offset, ' ')));
    assert.equal(f.submissions.length, 1); assert.equal(f.submissions[0].length, 1);
    const operation = f.submissions[0][0]; assert.deepEqual(operation.fileIds, ['a']);
    assert.equal(Y.decodeUpdate(operation.update).ds.clients.size, 0);
    result = apply(f.doc, operation); assert.equal(getFileText(result, 'a').toString(), 'const x = { one: 1, two: 2 };\n');
    assert.equal(getFileText(result, 'b').toString(), 'peer text\n'); assert.deepEqual([...result.getMap('manifest')], [...f.doc.getMap('manifest')]);
    assert.equal(getFileText(f.doc, 'a').toString(), 'const x={one:1,two:2};\n', 'staging does not mutate optimistic source');
  } finally { result?.destroy(); f.doc.destroy(); }
});
for (const [name, inserted] of [['delete', ''], ['replace', 'value']]) test(`semantic ${name} retains only its new text deletion interval`, async () => {
  const f = fixture(); let result;
  try {
    await f.adapter.apply([edit('a', 6, 7, inserted)]); const operation = f.submissions[0][0];
    result = apply(f.doc, operation); assert.deepEqual(deletions(result, operation.update), [{ root: 'file:a', length: 1, content: 'ContentString' }]);
    assert.equal(getFileText(result, 'a').toString(), `const ${inserted}={one:1,two:2};\n`); assert.equal(getFileText(result, 'b').toString(), 'peer text\n');
  } finally { result?.destroy(); f.doc.destroy(); }
});
test('multi-file text stays one staged update and one semantic submission', async () => {
  const f = fixture(); let result;
  try {
    await f.adapter.apply([edit('a', 6, 7, 'first'), edit('b', 0, 4, 'second')]);
    assert.equal(f.submissions.length, 1); assert.equal(f.submissions[0].length, 1);
    const operation = f.submissions[0][0]; assert.deepEqual(operation.fileIds, ['a', 'b']);
    result = apply(f.doc, operation); assert.deepEqual(new Set(deletions(result, operation.update).map(item => item.root)), new Set(['file:a', 'file:b']));
    assert.equal(deletions(result, operation.update).reduce((sum, item) => sum + item.length, 0), 5);
    assert.equal(getFileText(result, 'a').toString(), 'const first={one:1,two:2};\n'); assert.equal(getFileText(result, 'b').toString(), 'second text\n');
  } finally { result?.destroy(); f.doc.destroy(); }
});
test('no-op bulk text creates no source append despite retained history', async () => {
  const f = fixture();
  try { assert.equal((await f.adapter.apply([edit('a', 0, 0, '')])).isApplied, true); assert.deepEqual(f.submissions, []); }
  finally { f.doc.destroy(); }
});
test('no-op capture returns a genuinely empty Yjs update rather than historical deletions', () => {
  const session = new SourceWorkspaceSession(new SourcePublication()); seed(session.doc);
  try {
    const update = session.capture(['a'], {}, () => {}), decoded = Y.decodeUpdate(update);
    assert.equal(decoded.structs.length, 0); assert.equal(decoded.ds.clients.size, 0);
  } finally { session.dispose(); }
});
