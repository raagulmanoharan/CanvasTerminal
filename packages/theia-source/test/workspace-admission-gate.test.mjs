// Exact SourceBulkEditService class, real ResourceEdit/source adapter/Yjs/gate.
// Native model state, superclass fallback and source effects are component inputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ResourceEdit, ResourceTextEdit, ResourceFileEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { URI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { createSourceDoc, getFileText } from '@canvas/source-runtime';
import { SourceBulkAdapter } from '../src/browser/bulk.js';
import { SourceProofControls } from '../src/browser/proof-controls.js';
import { canonicalPath } from '../src/common/positions.js';
const source = await readFile(new URL('../src/browser/frontend-module.js', import.meta.url), 'utf8');
const body = source.slice(source.indexOf('class SourceBulkEditService extends'), source.indexOf('\nfor (const Constructor of'));
assert.equal(body.startsWith('class SourceBulkEditService extends'), true);
class Fallback { apply(input, options) { this.fallback = { input, options, result: { isApplied: false, fallback: true } }; return this.fallback.result; } }
const Service = new Function('MonacoBulkEditService', 'ResourceEdit', 'ResourceTextEdit', 'canonicalPath', `return ${body}`)(Fallback, ResourceEdit, ResourceTextEdit, canonicalPath);
const a = URI.file('/workspace/repo/a.ts'), b = URI.file('/workspace/repo/b.ts'), c = URI.file('/workspace/repo/c.ts'), external = URI.file('/tmp/external.ts');
const kind = 'workspace-edit-admission';
const textEdit = (uri = a, versionId = 7) => new ResourceTextEdit(uri, { range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 }, text: 'LOCAL\n' }, versionId);
function fixture({ enabled = true, instrumentation = true } = {}) {
  const doc = createSourceDoc(), files = new Map(), calls = [], effects = [], errors = [];
  let version = 7;
  for (const [id, path] of [['file-a', 'a.ts'], ['file-b', 'b.ts']]) {
    const file = { id, path, version: 1, encoding: 'utf8', eol: 'lf', eolRevision: 'rev-0', utf8Bom: false };
    files.set(id, file); doc.getMap('manifest').set(id, file); getFileText(doc, id).insert(0, 'before\n');
  }
  const session = { enabled, configuration: { proofInstrumentation: instrumentation }, doc, files,
    revision: { id: 'rev-0', sequence: 0, writerEpoch: 1, scope: { workspaceId: 'workspace' } },
    isVariant: () => false, assertWritable() {}, async flush() {},
    bindingForUri: uri => ({ model: { textEditorModel: { id: uri.path === a.path ? 'native-a' : 'native-b', getVersionId: () => uri.path === a.path ? version : 7 } } }),
    async upload() { effects.push({ kind: 'upload' }); return 'a'.repeat(64); },
    async semantic(operations, preconditions) { effects.push({ kind: 'semantic', operations, preconditions }); },
  };
  const controls = session.proofControls = new SourceProofControls(session), adapter = new SourceBulkAdapter(session), service = new Service(); service.sourceSession = session;
  const apply = adapter.apply.bind(adapter);
  adapter.apply = (input, options) => {
    const call = { input, options }; calls.push(call);
    call.promise = apply(input, options).then(result => { call.result = result; return result; }, error => { errors.push(error); throw error; });
    return call.promise;
  };
  return { session, service, controls, calls, effects, errors, doc,
    arm: (fileId = 'file-a') => controls.arm({ kind, fileId, mode: 'pause' }),
    entry: id => controls.inspect().entries.find(entry => entry.id === id),
    advance() { version = 8; getFileText(doc, 'file-a').insert(0, 'PEER\n'); const file = { ...files.get('file-a'), version: 2 }; files.set(file.id, file); doc.getMap('manifest').set(file.id, file); session.revision = { ...session.revision, id: 'rev-1', sequence: 1 }; },
    close() { doc.destroy(); },
  };
}

test('matching admission pauses before the actual adapter and forwards the original inputs/result', async () => {
  const f = fixture(), id = f.arm(), edits = [textEdit()], options = { label: 'actual-options' };
  try {
    const pending = f.service.apply(edits, options), entry = f.entry(id);
    assert.equal(entry.state, 'reached'); assert.equal(f.calls.length, 0);
    assert.deepEqual(entry.payload, { fileId: 'file-a', sourceRevision: f.session.revision, stage: 'SourceBulkEditService.before-source-admission', modelId: 'native-a', modelVersion: 7,
      edits: [{ uri: a.toString(), versionId: 7, range: edits[0].textEdit.range, text: 'LOCAL\n' }] });
    assert.notEqual(entry.payload.sourceRevision, f.session.revision); assert.notEqual(entry.payload.sourceRevision.scope, f.session.revision.scope);
    assert.notEqual(entry.payload.edits[0].range, edits[0].textEdit.range);
    entry.payload.sourceRevision.sequence = 999; entry.payload.edits[0].range.startLineNumber = 999;
    assert.equal(f.session.revision.sequence, 0); assert.equal(edits[0].textEdit.range.startLineNumber, 1);
    f.controls.release(id); const result = await pending;
    assert.equal(f.calls[0].input, edits); assert.equal(f.calls[0].options, options); assert.equal(result, f.calls[0].result);
    assert.equal(result.isApplied, true); assert.equal(f.effects.length, 1);
    assert.deepEqual(f.entry(id).outcome, { status: 'returned', isApplied: true, sourceRevision: f.session.revision });
  } finally { f.close(); }
});
test('real ResourceEdit conversion is complete before the held payload is sampled', async () => {
  const f = fixture(), id = f.arm(), input = { edits: [{ resource: a, versionId: 7, textEdit: textEdit().textEdit }] };
  try {
    const pending = f.service.apply(input, {}); assert.equal(f.entry(id).payload.edits[0].versionId, 7); assert.equal(f.calls.length, 0);
    f.controls.release(id); await pending; assert.equal(f.calls[0].input[0] instanceof ResourceTextEdit, true); assert.equal(f.calls[0].input[0].versionId, 7);
  } finally { f.close(); }
});
test('an intervening version change records and rethrows the same real stale_source error', async () => {
  const f = fixture(), id = f.arm(), edits = [textEdit()];
  try {
    const pending = f.service.apply(edits, {}); f.advance(); f.controls.release(id);
    let caught; await assert.rejects(pending, error => { caught = error; return error.code === 'stale_source'; });
    assert.equal(caught, f.errors[0]); assert.equal(f.calls[0].input, edits); assert.deepEqual(f.effects, []);
    assert.equal(getFileText(f.doc, 'file-a').toString(), 'PEER\nbefore\n');
    assert.deepEqual(f.entry(id).outcome, { status: 'rejected', code: 'stale_source', message: caught.message, sourceRevision: f.session.revision });
    assert.equal(f.entry(id).payload.modelVersion, 7); assert.equal(f.entry(id).payload.edits[0].versionId, 7);
    assert.equal(f.entry(id).outcome.sourceRevision.sequence, 1);
  } finally { f.close(); }
});
test('a genuinely unversioned edit is observed as null and is never populated from the current model', async () => {
  const f = fixture(), id = f.arm(), edits = [new ResourceTextEdit(a, textEdit().textEdit)];
  try { const pending = f.service.apply(edits, {}); assert.equal(f.entry(id).payload.edits[0].versionId, null); assert.equal(f.entry(id).payload.modelVersion, 7); f.controls.release(id); await pending; assert.equal(f.calls[0].input[0].versionId, undefined); }
  finally { f.close(); }
});
for (const scenario of ['unarmed', 'disabled', 'mismatched-file', 'disabled-after-arm']) test(`${scenario} source path delegates without adding an async gate`, async () => {
  const f = fixture({ instrumentation: scenario !== 'disabled' }), edits = [textEdit()], options = {};
  try {
    let id;
    if (scenario === 'mismatched-file') id = f.arm('file-b');
    if (scenario === 'disabled-after-arm') { id = f.arm(); f.session.configuration.proofInstrumentation = false; }
    const result = f.service.apply(edits, options);
    assert.equal(f.calls.length, 1); assert.equal(result, f.calls[0].promise); assert.equal(f.calls[0].input, edits); assert.equal(f.calls[0].options, options);
    await result; if (id) assert.equal(f.entry(id).state, 'armed'); assert.equal(f.controls.trace.length, 0);
  } finally { f.close(); }
});
for (const scenario of ['structural', 'multiple-files', 'mixed-external', 'missing-file']) test(`${scenario} bypasses the narrow gate and keeps actual adapter behavior`, async () => {
  const f = fixture(), id = f.arm(), edits = scenario === 'structural' ? [new ResourceFileEdit(a, c)] : scenario === 'multiple-files' ? [textEdit(), textEdit(b)] : scenario === 'mixed-external' ? [textEdit(), textEdit(external)] : [textEdit(c)];
  try {
    const result = f.service.apply(edits, {}); assert.equal(f.calls.length, 1); assert.equal(result, f.calls[0].promise); assert.equal(f.calls[0].input, edits);
    if (['mixed-external', 'missing-file'].includes(scenario)) { await assert.rejects(result, error => error.code === 'unsupported_writer'); assert.deepEqual(f.effects, []); }
    else assert.equal((await result).isApplied, true);
    assert.equal(f.entry(id).state, 'armed'); assert.equal(f.controls.trace.length, 0);
  } finally { f.close(); }
});
for (const scenario of ['noncanonical', 'source-disabled']) test(`${scenario} keeps original superclass inputs/result`, () => {
  const f = fixture({ enabled: scenario !== 'source-disabled' }), id = f.arm(), edits = [textEdit(scenario === 'noncanonical' ? external : a)], options = {};
  try { const result = f.service.apply(edits, options); assert.equal(result, f.service.fallback.result); assert.equal(f.service.fallback.input, edits); assert.equal(f.service.fallback.options, options); assert.equal(f.calls.length, 0); assert.equal(f.entry(id).state, 'armed'); }
  finally { f.close(); }
});
test('admission gate requires enabled instrumentation, valid optional FileId and pause mode', () => {
  const f = fixture();
  try {
    for (const fileId of [null, '', '  ', 7]) assert.throws(() => f.controls.arm({ kind, fileId }), /FileId/);
    assert.throws(() => f.controls.arm({ kind, fileId: 'file-a', mode: 'fail' }), /only be paused/);
    f.session.configuration.proofInstrumentation = false; assert.throws(() => f.arm(), /disabled/);
    assert.equal(f.controls.entries.size, 0);
  } finally { f.close(); }
});

test('whole-batch observation retains actual per-file identities and unchanged dispatch', async () => {
  const f = fixture(), id = f.controls.arm({ kind, mode: 'pause' }), edits = [textEdit(b), new ResourceTextEdit(a, textEdit().textEdit)], options = { label: 'provider-batch' };
  try {
    const pending = f.service.apply(edits, options), entry = f.entry(id);
    assert.equal(entry.state, 'reached'); assert.equal(f.calls.length, 0);
    assert.deepEqual(entry.payload, { fileIds: ['file-b', 'file-a'], sourceRevision: f.session.revision, stage: 'SourceBulkEditService.before-source-admission',
      edits: [
        { uri: b.toString(), fileId: 'file-b', versionId: 7, range: edits[0].textEdit.range, text: 'LOCAL\n', modelId: 'native-b', modelVersion: 7 },
        { uri: a.toString(), fileId: 'file-a', versionId: null, range: edits[1].textEdit.range, text: 'LOCAL\n', modelId: 'native-a', modelVersion: 7 },
      ] });
    for (const field of ['fileId', 'modelId', 'modelVersion']) assert.equal(Object.hasOwn(entry.payload, field), false);
    entry.payload.edits[0].range.startLineNumber = 999; entry.payload.sourceRevision.sequence = 999;
    assert.equal(edits[0].textEdit.range.startLineNumber, 1); assert.equal(f.session.revision.sequence, 0);
    f.controls.release(id); const result = await pending;
    assert.equal(result, f.calls[0].result); assert.equal(result.isApplied, true); assert.equal(f.calls[0].input, edits); assert.equal(f.calls[0].options, options);
    assert.equal(f.effects.length, 1); assert.deepEqual(f.effects[0].preconditions, [{ fileId: 'file-b', expectedVersion: 1 }, { fileId: 'file-a', expectedVersion: 1 }]);
    assert.equal(f.calls[0].input[1].versionId, undefined); assert.deepEqual(f.entry(id).outcome, { status: 'returned', isApplied: true, sourceRevision: f.session.revision });
  } finally { f.close(); }
});
test('real native multi-file conversion precedes the batch gate and original stale errors propagate', async () => {
  const f = fixture(), id = f.controls.arm({ kind }), input = { edits: [a, b].map(resource => ({ resource, versionId: 7, textEdit: textEdit(resource).textEdit })) };
  try {
    const pending = f.service.apply(input, {}); assert.deepEqual(f.entry(id).payload.fileIds, ['file-a', 'file-b']); f.advance(); f.controls.release(id);
    let caught; await assert.rejects(pending, error => { caught = error; return error.code === 'stale_source'; });
    assert.equal(caught, f.errors[0]); assert.equal(f.calls[0].input.every(edit => edit instanceof ResourceTextEdit), true); assert.deepEqual(f.effects, []);
    assert.equal(f.entry(id).outcome.code, 'stale_source'); assert.equal(f.entry(id).outcome.message, caught.message);
  } finally { f.close(); }
});
for (const armOrder of ['batch-first', 'single-first']) for (const requestOrder of ['batch-first', 'single-first']) test(`gate scopes remain separate with ${armOrder} arming and ${requestOrder} requests`, async () => {
  const f = fixture();
  try {
    let batchId, singleId;
    if (armOrder === 'batch-first') { batchId = f.controls.arm({ kind }); singleId = f.arm(); }
    else { singleId = f.arm(); batchId = f.controls.arm({ kind }); }
    const firstId = requestOrder === 'batch-first' ? batchId : singleId, secondId = requestOrder === 'batch-first' ? singleId : batchId;
    const first = f.service.apply(requestOrder === 'batch-first' ? [textEdit(), textEdit(b)] : [textEdit()], {});
    assert.equal(f.entry(firstId).state, 'reached'); assert.equal(f.entry(secondId).state, 'armed'); f.controls.release(firstId); await first;
    const second = f.service.apply(requestOrder === 'batch-first' ? [textEdit()] : [textEdit(), textEdit(b)], {});
    assert.equal(f.entry(secondId).state, 'reached'); assert.equal(f.entry(firstId).state, 'released'); f.controls.release(secondId); await second;
  } finally { f.close(); }
});
test('an unarmed multi-file request preserves immediate adapter dispatch', async () => {
  const f = fixture(), edits = [textEdit(), textEdit(b)], options = {};
  try { const result = f.service.apply(edits, options); assert.equal(result, f.calls[0].promise); assert.equal(f.calls[0].input, edits); assert.equal(f.calls[0].options, options); assert.equal((await result).isApplied, true); assert.equal(f.controls.trace.length, 0); }
  finally { f.close(); }
});
for (const scenario of ['single-file', 'structural', 'mixed-external', 'missing-file', 'disabled']) test(`whole-batch arm leaves ${scenario} dispatch unchanged`, async () => {
  const f = fixture(), id = f.controls.arm({ kind });
  const edits = scenario === 'single-file' ? [textEdit()] : scenario === 'structural' ? [new ResourceFileEdit(a, c), textEdit(b)] : scenario === 'mixed-external' ? [textEdit(), textEdit(external)] : scenario === 'missing-file' ? [textEdit(), textEdit(c)] : [textEdit(), textEdit(b)];
  if (scenario === 'disabled') f.session.configuration.proofInstrumentation = false;
  try {
    const result = f.service.apply(edits, {}); assert.equal(result, f.calls[0].promise); assert.equal(f.calls[0].input, edits);
    if (['mixed-external', 'missing-file'].includes(scenario)) await assert.rejects(result, error => error.code === 'unsupported_writer'); else assert.equal((await result).isApplied, true);
    assert.equal(f.entry(id).state, 'armed'); assert.equal(f.controls.trace.length, 0);
  } finally { f.close(); }
});
test('whole-batch arm still denies fail mode and private-disabled use', () => {
  const f = fixture();
  try { assert.throws(() => f.controls.arm({ kind, mode: 'fail' }), /only be paused/); f.session.configuration.proofInstrumentation = false; assert.throws(() => f.controls.arm({ kind }), /disabled/); assert.equal(f.controls.entries.size, 0); }
  finally { f.close(); }
});
