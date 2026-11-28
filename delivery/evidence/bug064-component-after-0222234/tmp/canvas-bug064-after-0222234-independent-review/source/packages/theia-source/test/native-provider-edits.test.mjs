// Exact pinned installed native harnesses, with real source adapter/conversion/gate/Yjs.
// Providers, models and transport are controlled component inputs, not live TS evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { createSourceDoc, cloneSourceDoc, getFileText, Y } from '@canvas/source-runtime';
import { URI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { Emitter } from '@theia/monaco-editor-core/esm/vs/base/common/event.js';
import { CancellationToken, CancellationTokenSource } from '@theia/monaco-editor-core/esm/vs/base/common/cancellation.js';
import { CancellationError, isCancellationError } from '@theia/monaco-editor-core/esm/vs/base/common/errors.js';
import { Disposable, DisposableStore } from '@theia/monaco-editor-core/esm/vs/base/common/lifecycle.js';
import { coalesce, equals, isNonEmptyArray } from '@theia/monaco-editor-core/esm/vs/base/common/arrays.js';
import { HierarchicalKind } from '@theia/monaco-editor-core/esm/vs/base/common/hierarchicalKind.js';
import { Range } from '@theia/monaco-editor-core/esm/vs/editor/common/core/range.js';
import { CodeActionKind, filtersAction, mayIncludeActionsOfKind } from '@theia/monaco-editor-core/esm/vs/editor/contrib/codeAction/common/types.js';
import { ResourceTextEdit, ResourceEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { SourceBulkAdapter } from '../src/browser/bulk.js';
import { SourceProofControls } from '../src/browser/proof-controls.js';
import { canonicalPath } from '../src/common/positions.js';
const require = createRequire(import.meta.url);
const nativeRoot = process.env.CANVAS_THEIA_NATIVE_TEST_ROOT ?? dirname(require.resolve('@theia/monaco-editor-core/package.json'));
const nativeRead = path => readFile(join(nativeRoot, 'esm/vs/editor', path), 'utf8');
const renameSource = await nativeRead('contrib/rename/browser/rename.js');
const actionSource = await nativeRead('contrib/codeAction/browser/codeAction.js');
const typesSource = await nativeRead('contrib/codeAction/common/types.js');
assert.match(renameSource, /sourceAdapter\.beginWorkspaceEdit/);
assert.match(actionSource, /sourceAdapter\.guardCodeAction/);
assert.match(typesSource, /sourceGuard\.beginResolve/);
const unexpected = [];
const RenameSkeleton = new Function('nls', 'Range', 'CancellationError', `${renameSource.slice(renameSource.indexOf('class RenameSkeleton'), renameSource.indexOf('export function hasProvider'))}; return RenameSkeleton;`)({ localize: (_id, message) => message }, Range, CancellationError);
const CodeActionItem = new Function('onUnexpectedExternalError', `${typesSource.slice(typesSource.indexOf('export class CodeActionItem'), typesSource.indexOf('//# sourceMappingURL')).replace('export class', 'class')}; return CodeActionItem;`)(error => unexpected.push(error));
const stateSource = await nativeRead('contrib/editorState/browser/editorState.js');
const TextModelCancellationTokenSource = new Function('CancellationTokenSource', `${stateSource.slice(stateSource.indexOf('export class TextModelCancellationTokenSource'), stateSource.indexOf('//# sourceMappingURL')).replace('export class', 'class')}; return TextModelCancellationTokenSource;`)(CancellationTokenSource);
const getCodeActions = new Function('Disposable', 'DisposableStore', 'coalesce', 'equals', 'isNonEmptyArray', 'TextModelCancellationTokenSource', 'CodeActionKind', 'CodeActionItem', 'filtersAction', 'mayIncludeActionsOfKind', 'HierarchicalKind', 'isCancellationError', 'onUnexpectedExternalError', `${actionSource.slice(actionSource.indexOf('class ManagedCodeActionSet'), actionSource.indexOf('export var ApplyCodeActionReason')).replace('export async function', 'async function')}; return getCodeActions;`)(Disposable, DisposableStore, coalesce, equals, isNonEmptyArray, TextModelCancellationTokenSource, CodeActionKind, CodeActionItem, filtersAction, mayIncludeActionsOfKind, HierarchicalKind, isCancellationError, error => unexpected.push(error));
const keys = Object.fromEntries(['bulk', 'command', 'telemetry', 'notification', 'signal'].map(name => [name, Symbol(name)]));
const applyCodeAction = new Function('IBulkEditService', 'ICommandService', 'ITelemetryService', 'INotificationService', 'IAccessibilitySignalService', 'CancellationToken', 'AccessibilitySignal', 'ApplyCodeActionReason', 'EditSources', 'languages', 'CODE_ACTION_SOUND_APPLIED_DURATION', `${actionSource.slice(actionSource.indexOf('export async function applyCodeAction('), actionSource.indexOf("CommandsRegistry.registerCommand('_executeCodeActionProvider'")).replace('export async function', 'async function')}; return applyCodeAction;`)(keys.bulk, keys.command, keys.telemetry, keys.notification, keys.signal, CancellationToken, {}, { OnSave: 'onSave' }, { codeAction: () => ({}) }, { ProviderId: { fromExtensionId: id => id } }, 0);
const frontendSource = await readFile(new URL('../src/browser/frontend-module.js', import.meta.url), 'utf8');
const bulkBody = frontendSource.slice(frontendSource.indexOf('class SourceBulkEditService extends'), frontendSource.indexOf('\nfor (const Constructor of'));
const BulkService = new Function('MonacoBulkEditService', 'ResourceTextEdit', 'canonicalPath', `return ${bulkBody}`)(class { apply() { return { fallback: true }; } }, ResourceTextEdit, canonicalPath);
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };
const text = path => ({ resource: URI.file(`/workspace/repo/${path}`), textEdit: { range: new Range(1, 1, 1, 7), text: 'AFTER' } });
function fixture() {
  const doc = createSourceDoc(), bindings = new Map(), events = new Map(), trace = [], effects = [], commands = [], messages = [];
  let subscriptions = 0;
  const session = { doc, files: new Map(), pending: [], enabled: true, configuration: { proofInstrumentation: true },
    revision: { id: 'r0', sequence: 0, writerEpoch: 1, scope: { workspaceId: 'component' } },
    publication: { async settled() {} }, assertWritable() {}, isVariant: () => false, async flush() {},
    bindingForUri(uri) { return [...bindings.values()].find(binding => !binding.disposed && binding.model.textEditorModel.uri.toString() === uri.toString() && session.files.get(binding.fileId)?.path === canonicalPath(uri)); },
    async semantic(operations, preconditions) {
      const candidate = cloneSourceDoc(doc);
      try { for (const op of operations) if (op.kind === 'edit') Y.applyUpdate(candidate, op.update); effects.push({ preconditions, texts: Object.fromEntries([...session.files.keys()].map(id => [id, getFileText(candidate, id).toString()])) }); }
      finally { candidate.destroy(); }
    }, async upload() { effects.push({ upload: true }); return 'a'.repeat(64); },
  };
  for (const id of ['a', 'b', 'c']) {
    const file = { id, path: `${id}.ts`, version: 1, encoding: 'utf8', eol: 'lf', eolRevision: 'e0', utf8Bom: false };
    session.files.set(id, file); doc.getMap('manifest').set(id, file); getFileText(doc, id).insert(0, 'before\n');
    const emitter = new Emitter(); events.set(id, emitter);
    const model = { uri: URI.file(`/workspace/repo/${id}.ts`), version: 7, getVersionId() { return this.version; }, isDisposed: () => false,
      onDidChangeContent(listener) { subscriptions++; const disposable = emitter.event(listener); return { dispose() { subscriptions--; disposable.dispose(); } }; } };
    bindings.set(id, { fileId: id, disposed: false, model: { textEditorModel: model } });
  }
  const adapter = new SourceBulkAdapter(session), controls = session.proofControls = new SourceProofControls(session), service = new BulkService(); service.sourceSession = session;
  const binding = bindings.get('a'), model = binding.model.textEditorModel;
  model.canvasSourceAdapter = {
    async beginWorkspaceEdit() { const capture = await adapter.providerEdits.begin(binding); trace.push({ kind: 'basis', a: capture.files.get('a').version, b: capture.files.get('b').version }); return capture; },
    guardWorkspaceEdit: (capture, result) => adapter.providerEdits.wrapWorkspaceEdit(capture, result),
    guardCodeAction: (item, capture) => adapter.providerEdits.bindCodeAction(item, capture),
  };
  const accessor = { get(key) {
    if (key === keys.bulk) return service;
    if (key === keys.command) return { executeCommand: (...args) => commands.push(args) };
    if (key === keys.telemetry) return { publicLog2() {} };
    if (key === keys.notification) return { error: message => messages.push(message) };
    if (key === keys.signal) return { playSignal() {} };
    throw Error('Unexpected native accessor');
  } };
  async function actions(provider, token = CancellationToken.None) {
    const registryEvents = new Emitter();
    const registry = { all: () => [provider], onDidChange: registryEvents.event };
    try { return await getCodeActions(registry, model, new Range(1, 1, 1, 7), { type: 1, filter: { includeSourceActions: true } }, { report() {} }, token); }
    finally { registryEvents.dispose(); }
  }
  return { session, adapter, service, controls, model, bindings, trace, effects, commands, messages, actions,
    rename(provider) { return new RenameSkeleton(model, { lineNumber: 1, column: 1 }, { ordered: () => [provider] }).provideRenameEdits('AFTER', CancellationToken.None); },
    apply: item => applyCodeAction(accessor, item, 'fromCodeActions'),
    subscriptions: () => subscriptions,
    advance(id, content = true) {
      const file = { ...session.files.get(id), version: session.files.get(id).version + 1 }; session.files = new Map(session.files); session.files.set(id, file); doc.getMap('manifest').set(id, file);
      if (content) { getFileText(doc, id).insert(0, 'PEER-PREFIX\n'); bindings.get(id).model.textEditorModel.version++; events.get(id).fire({}); }
      trace.push({ kind: 'peer', fileId: id });
    },
    close() { for (const event of events.values()) event.dispose(); doc.destroy(); },
  };
}

test('native rename captures before delayed provider computation, rejects changed second file, permits fresh retry', async () => {
  const f = fixture(), invoked = deferred(), returned = deferred();
  try {
    const pending = f.rename({ async provideRenameEdits() { f.trace.push({ kind: 'provider-invoked' }); const result = { edits: [text('a.ts'), text('b.ts')] }; f.trace.push({ kind: 'coordinates-computed' }); invoked.resolve(); await returned.promise; return result; } });
    await invoked.promise; f.advance('b'); returned.resolve(); const result = await pending;
    assert.deepEqual(f.trace.map(event => event.kind), ['basis', 'provider-invoked', 'coordinates-computed', 'peer']);
    await assert.rejects(f.service.apply(result, { code: 'undoredo.rename' }), error => error.code === 'stale_source'); assert.deepEqual(f.effects, []); assert.equal(f.model.version, 7);
    const fresh = await f.rename({ provideRenameEdits: () => ({ edits: [text('a.ts')] }) });
    await f.service.apply(fresh, { code: 'undoredo.rename' }); assert.equal(f.effects.length, 1);
  } finally { f.close(); }
});
test('native multi-file guard survives actual conversion and held source admission gate', async () => {
  const f = fixture();
  try {
    const result = await f.rename({ provideRenameEdits: () => ({ edits: [text('a.ts'), text('b.ts')] }) });
    const id = f.controls.arm({ kind: 'workspace-edit-admission', mode: 'pause' });
    const pending = f.service.apply(result, { code: 'undoredo.rename' });
    assert.equal(f.controls.inspect().entries.find(entry => entry.id === id).state, 'reached');
    f.advance('b'); f.controls.release(id);
    await assert.rejects(pending, error => error.code === 'stale_source'); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
test('native provider runs after an own optimistic edit is confirmed without losing its bytes', async () => {
  const f = fixture(); let providerText;
  try {
    getFileText(f.session.doc, 'a').insert(0, 'LOCAL\n'); f.model.version = 8;
    f.session.pending.push({ fileIds: ['a'], request: { operations: [] } });
    f.session.flush = async () => { if (f.session.pending.length) { f.advance('a', false); f.session.pending = []; } };
    const result = await f.rename({ provideRenameEdits() {
      providerText = getFileText(f.session.doc, 'a').toString();
      const edit = text('a.ts'); edit.textEdit.range = new Range(2, 1, 2, 7); return { edits: [edit] };
    } });
    assert.equal(providerText, 'LOCAL\nbefore\n'); assert.equal(f.trace.find(event => event.kind === 'basis').a, 2);
    await f.service.apply(result, { code: 'undoredo.rename' });
    assert.deepEqual(f.effects[0].preconditions, [{ fileId: 'a', expectedVersion: 2 }]); assert.equal(f.effects[0].texts.a, 'LOCAL\nAFTER\n');
  } finally { f.close(); }
});
test('native eager code-action captures before compute and stops attached command with a visible rejection', async () => {
  const f = fixture(), invoked = deferred(), returned = deferred(); let disposed = 0, set;
  try {
    const pending = f.actions({ async provideCodeActions() { f.trace.push({ kind: 'provider-invoked' }); const action = { title: 'Eager', edit: { edits: [text('b.ts')] }, command: { id: 'must.not.run' } }; f.trace.push({ kind: 'coordinates-computed' }); invoked.resolve(); await returned.promise; return { actions: [action], dispose() { disposed++; } }; } });
    await invoked.promise; f.advance('b'); returned.resolve(); set = await pending;
    assert.deepEqual(f.trace.map(event => event.kind), ['basis', 'provider-invoked', 'coordinates-computed', 'peer']);
    await assert.rejects(f.apply(set.validActions[0]), error => error.code === 'stale_source');
    assert.deepEqual(f.commands, []); assert.deepEqual(f.effects, []); assert.equal(f.messages.length, 1);
  } finally { set?.dispose(); assert.equal(disposed, 1); assert.equal(f.subscriptions(), 0); f.close(); }
});
for (const when of ['before-resolve', 'during-resolve']) test(`native lazy action retains discovery basis ${when} under default None`, async () => {
  const f = fixture(), invoked = deferred(), returned = deferred(), original = { title: 'Lazy', cacheId: 1, command: { id: 'must.not.run' } }; let set, actualCandidate;
  try {
    set = await f.actions({ provideCodeActions: () => ({ actions: [original], dispose() {} }), async resolveCodeAction(candidate) { actualCandidate = candidate; const result = { ...candidate, edit: { edits: [text('b.ts')] } }; invoked.resolve(); await returned.promise; return result; } });
    if (when === 'before-resolve') f.advance('b');
    const pending = f.apply(set.validActions[0]); await invoked.promise;
    if (when === 'during-resolve') f.advance('b'); returned.resolve();
    await assert.rejects(pending, error => error.code === 'stale_source');
    assert.equal(actualCandidate, original); assert.deepEqual(f.commands, []); assert.deepEqual(f.effects, []); assert.equal(f.messages.length, 1);
  } finally { set?.dispose(); f.close(); }
});
test('native same-candidate lazy resolution accepts unrelated changes and executes unchanged attached command', async () => {
  const f = fixture(), original = { title: 'Lazy', command: { id: 'after.success', arguments: ['held'] } }; let set, actual;
  try {
    set = await f.actions({ provideCodeActions: () => ({ actions: [original], dispose() {} }), resolveCodeAction(candidate) { actual = candidate; candidate.edit = { edits: [text('b.ts')] }; return candidate; } });
    f.advance('c'); await f.apply(set.validActions[0]);
    assert.equal(actual, original); assert.equal(f.effects.length, 1); assert.deepEqual(f.effects[0].preconditions, [{ fileId: 'b', expectedVersion: 1 }]);
    assert.deepEqual(f.commands, [['after.success', 'held']]); assert.deepEqual(f.messages, []);
  } finally { set?.dispose(); f.close(); }
});
test('native stale lazy initiating state rejects before provider or attached command under None', async () => {
  const f = fixture(); let set, calls = 0;
  try {
    set = await f.actions({ provideCodeActions: () => ({ actions: [{ title: 'Lazy stale initiator', command: { id: 'must.not.run' } }], dispose() {} }), resolveCodeAction() { calls++; return { edit: { edits: [text('b.ts')] } }; } });
    f.advance('a');
    await assert.rejects(f.apply(set.validActions[0]), error => error.code === 'stale_source');
    assert.equal(calls, 0); assert.deepEqual(f.commands, []); assert.deepEqual(f.effects, []); assert.equal(f.messages.length, 1);
  } finally { set?.dispose(); f.close(); }
});
test('native reused candidate/cache/edit cannot turn a held action into a newer operation', async () => {
  const f = fixture(), original = { title: 'Old action', cacheId: 1 }; let first, second;
  try {
    const provider = { provideCodeActions: () => ({ actions: [original], dispose() {} }), resolveCodeAction: candidate => ({ ...candidate, edit: { edits: [text('b.ts')] } }) };
    first = await f.actions(provider); original.title = 'New action'; original.cacheId = 2; original.edit = { edits: [text('b.ts')] };
    second = await f.actions(provider);
    await assert.rejects(f.apply(first.validActions[0]), error => error.code === 'stale_source'); assert.deepEqual(f.effects, []);
    await f.apply(second.validActions[0]); assert.equal(f.effects.length, 1);
  } finally { first?.dispose(); second?.dispose(); f.close(); }
});
test('native discovery cancellation during setup never invokes provider and releases subscriptions', async () => {
  const f = fixture(), flush = deferred(), started = deferred(); let calls = 0, set;
  try {
    f.session.flush = async () => { started.resolve(); await flush.promise; };
    const pending = f.actions({ provideCodeActions() { calls++; return { actions: [], dispose() {} }; } });
    await started.promise; f.advance('a'); flush.resolve(); set = await pending;
    assert.equal(calls, 0); assert.equal(set.validActions.length, 0); assert.equal(f.subscriptions(), 0);
  } finally { set?.dispose(); f.close(); }
});
test('native discovery parent-token cancellation during stable setup skips provider work', async () => {
  const f = fixture(), flush = deferred(), started = deferred(), parent = new CancellationTokenSource(); let calls = 0, set;
  try {
    f.session.flush = async () => { started.resolve(); await flush.promise; };
    const pending = f.actions({ provideCodeActions() { calls++; return { actions: [], dispose() {} }; } }, parent.token);
    await started.promise; parent.cancel(); flush.resolve(); set = await pending;
    assert.equal(calls, 0); assert.equal(set.validActions.length, 0); assert.equal(f.subscriptions(), 0);
  } finally { set?.dispose(); parent.dispose(); f.close(); }
});
test('ordinary noncanonical native provider and fallback keep original result identity', async () => {
  const f = fixture(), result = { edits: [{ resource: URI.file('/tmp/external.ts'), textEdit: text('a.ts').textEdit }] };
  try {
    delete f.model.canvasSourceAdapter; f.model.uri = URI.file('/tmp/query.ts');
    assert.equal(await f.rename({ provideRenameEdits: () => result }), result);
    assert.deepEqual(f.service.apply(result, { code: 'undoredo.rename' }), { fallback: true }); assert.deepEqual(f.effects, []);
  } finally { f.close(); }
});
test('canonical native edit from an external query visibly rejects before its attached command', async () => {
  const f = fixture(); let set, caught;
  try {
    delete f.model.canvasSourceAdapter; f.model.uri = URI.file('/tmp/external-query.ts');
    set = await f.actions({ provideCodeActions: () => ({ actions: [{ title: 'Canonical from external query', edit: { edits: [text('a.ts')] }, command: { id: 'must.not.run' } }], dispose() {} }) });
    assert.equal(set.validActions[0].canvasSourceEditGuard, undefined);
    await assert.rejects(f.apply(set.validActions[0]), error => { caught = error; return error.code === 'stale_source'; });
    assert.equal(f.messages.length, 1); assert.equal(f.messages[0], caught.message); assert.deepEqual(f.commands, []); assert.deepEqual(f.effects, []);
    assert.equal(Object.getOwnPropertyDescriptor(caught, Symbol.for('canvas.source.provider-rejection.v1')).enumerable, false);
  } finally { set?.dispose(); f.close(); }
});
test('ordinary unbranded external native rejection preserves its stock notification behavior', async () => {
  const f = fixture(), ordinary = Error('ordinary noncanonical failure'); let set;
  try {
    delete f.model.canvasSourceAdapter; f.model.uri = URI.file('/tmp/external-query.ts');
    const edit = { ...text('a.ts'), resource: URI.file('/tmp/external-target.ts') };
    set = await f.actions({ provideCodeActions: () => ({ actions: [{ title: 'External action', edit: { edits: [edit] }, command: { id: 'must.not.run' } }], dispose() {} }) });
    f.service.apply = async () => { throw ordinary; };
    await assert.rejects(f.apply(set.validActions[0]), error => error === ordinary);
    assert.deepEqual(f.messages, []); assert.deepEqual(f.commands, []); assert.deepEqual(f.effects, []);
  } finally { set?.dispose(); f.close(); }
});
test('ordinary external lazy provider errors retain the native swallowed-error route', async () => {
  const f = fixture(), ordinary = Error('ordinary external provider failure'); let set;
  try {
    delete f.model.canvasSourceAdapter; f.model.uri = URI.file('/tmp/external-query.ts');
    set = await f.actions({ provideCodeActions: () => ({ actions: [{ title: 'External lazy action' }], dispose() {} }), resolveCodeAction() { throw ordinary; } });
    await f.apply(set.validActions[0]);
    assert.equal(unexpected.at(-1), ordinary); assert.deepEqual(f.messages, []); assert.deepEqual(f.commands, []); assert.deepEqual(f.effects, []);
  } finally { set?.dispose(); f.close(); }
});
test('native unregistered or concatenated provider results reject, ordinary public input remains supported', async () => {
  const f = fixture();
  try {
    const result = await f.rename({ provideRenameEdits: () => ({ edits: [text('a.ts')] }) });
    for (const lost of [{ edits: [...result.edits] }, ResourceEdit.convert(result)]) await assert.rejects(f.service.apply(lost, { code: 'undoredo.rename' }), error => error.code === 'stale_source');
    assert.deepEqual(f.effects, []);
    await f.service.apply({ edits: [text('a.ts')] }, {}); assert.equal(f.effects.length, 1);
  } finally { f.close(); }
});
