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

import { writeFileSync } from "node:fs";
test("V: unregistered canonical code-action rejection visibly notifies before attached command", async () => {
  const f = fixture(); let set, caught;
  try {
    delete f.model.canvasSourceAdapter;
    f.model.uri = URI.file("/tmp/noncanonical-query.ts");
    set = await f.actions({ provideCodeActions: () => ({ actions: [{ title: "Canonical edit from external query", edit: { edits: [text("a.ts")] }, command: { id: "must.not.run" } }], dispose() {} }) });
    const item = set.validActions[0];
    assert.equal(item.canvasSourceEditGuard, undefined);
    try { await f.apply(item); } catch (error) { caught = error; }
    const evidence = { inputGuardPresent: Boolean(item.canvasSourceEditGuard), error: caught && { name: caught.name, code: caught.code, message: caught.message }, messages: f.messages, commands: f.commands, effects: f.effects, subject: "Exact patched applyCodeAction -> actual SourceBulkEditService/SourceBulkAdapter; controlled native provider/model/transport" };
    writeFileSync("/tmp/canvas-bug061-native-20b45a7-independent-review/unregistered-notification-observation.json", JSON.stringify(evidence, null, 2) + "\n");
    assert.equal(caught?.code, "stale_source");
    assert.deepEqual(f.effects, []); assert.deepEqual(f.commands, []);
    assert.equal(f.messages.length, 1, "Canonical admission rejection must reach the native notification seam even without an item guard");
  } finally { set?.dispose(); f.close(); }
});
