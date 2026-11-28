// Exact installed native formatter function and cancellation class; real MessageService.
// Provider/model/client boundaries are controlled here. Actual notification UI is Q's proof.
import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { MessageService } from '@theia/core/lib/common/message-service.js';
import { MessageType } from '@theia/core/lib/common/message-service-protocol.js';
import { CancellationTokenSource, CancellationToken } from '@theia/monaco-editor-core/esm/vs/base/common/cancellation.js';
import { Emitter } from '@theia/monaco-editor-core/esm/vs/base/common/event.js';
const require = createRequire(import.meta.url);
const source = await readFile(require.resolve('@theia/monaco-editor-core/esm/vs/editor/contrib/format/browser/format.js'), 'utf8');
const functionText = source.slice(source.indexOf('export async function formatDocumentWithProvider('), source.indexOf('export async function getDocumentRangeFormattingEditsUntilResult'));
const cancellation = await readFile(require.resolve('@theia/monaco-editor-core/esm/vs/editor/contrib/editorState/browser/editorState.js'), 'utf8');
const cancellationClass = cancellation.slice(cancellation.indexOf('export class TextModelCancellationTokenSource'), cancellation.indexOf('//# sourceMappingURL'));
const TextModelCancellation = new Function('CancellationTokenSource', `${cancellationClass.replace('export class', 'class')}; return TextModelCancellationTokenSource;`)(CancellationTokenSource);
const binding = await readFile(new URL('../src/browser/model.js', import.meta.url), 'utf8');
const reportMethod = binding.slice(binding.indexOf('  report(error)'), binding.indexOf('  async beforeWidgetInit()'));
const BindingReport = new Function(`return class BindingReport { ${reportMethod} }`)();
const workerKey = Symbol('worker'), signalKey = Symbol('signal');
const format = new Function('IEditorWorkerService', 'IAccessibilitySignalService', 'isCodeEditor', 'TextModelCancellationTokenSource', `${functionText.replace('export async function', 'async function')}; return formatDocumentWithProvider;`)(workerKey, signalKey, () => false, TextModelCancellation);

function fixture(failure, canonical = true) {
  const events = new Emitter(), messages = [], notifications = [], calls = [];
  const rejected = failure === 'provider-string' ? 'provider rejected without Error object' : Object.assign(new Error(`${failure} rejected`), { code: 'stale_source' });
  let subscriptions = 0, disposals = 0, commits = 0;
  const model = { uri: 'file:///workspace/repo/format.ts', getFormattingOptions: () => ({ tabSize: 2 }), onDidChangeContent(listener) {
    subscriptions++; const subscription = events.event(listener);
    return { dispose() { disposals++; subscription.dispose(); } };
  } };
  const reporter = new BindingReport();
  reporter.fileId = 'format-file'; reporter.session = { notify: (...args) => notifications.push(args) };
  reporter.messages = new MessageService({ showMessage(message) { messages.push(message); return new Promise(() => {}); } });
  const failAt = stage => { calls.push(stage); if (failure === stage) throw rejected; };
  if (canonical) model.canvasSourceAdapter = {
    beginFormat() { failAt('begin'); return { id: 'real-boundary-token' }; },
    async formatResponse() { failAt('response'); if (failure === 'cancel') events.fire({}); },
    async applyFormat() { failAt('apply'); commits++; },
    reportFormat(error) { reporter.report(error); },
  };
  const provider = { async provideDocumentFormattingEdits() { failAt('provider'); if (failure === 'provider-string') throw rejected; if (!canonical && failure === 'cancel') events.fire({}); return failure === 'empty' ? [] : [{ text: 'formatted' }]; } };
  const accessor = { get(key) { if (key === workerKey) return { async computeMoreMinimalEdits(_uri, edits) { failAt('worker'); return edits; } }; if (key === signalKey) return { playSignal() {} }; throw Error('Unexpected native service'); } };
  return { run: () => format(accessor, provider, model, 1, CancellationToken.None, true), messages, notifications, calls, rejected,
    observed: () => ({ subscriptions, disposals, commits }), dispose: () => events.dispose() };
}

for (const stage of ['begin', 'provider', 'response', 'worker', 'cancel', 'apply', 'provider-string']) {
  test(`native canonical formatter reports and rejects ${stage} failure`, async () => {
    const f = fixture(stage);
    const outcome = await Promise.race([f.run().then(value => ({ value }), error => ({ error })), new Promise(resolve => setTimeout(() => resolve({ timedOut: true }), 100))]);
    assert.equal(outcome.timedOut, undefined, 'rejection must not wait for notification dismissal');
    assert.ok('error' in outcome, 'failure must remain rejected');
    if (stage !== 'cancel') assert.equal(outcome.error, f.rejected, 'preserve original rejection');
    else assert.match(outcome.error.message, /stale_source/);
    assert.equal(f.messages.length, 1, 'actual MessageService forwards one visible error');
    assert.equal(f.messages[0].type, MessageType.Error);
    assert.equal(f.messages[0].text, outcome.error?.message ?? String(outcome.error));
    assert.equal(f.notifications.length, 1);
    assert.deepEqual(f.observed(), { subscriptions: 1, disposals: 1, commits: 0 }); f.dispose();
  });
}
test('native canonical formatter success and empty response remain explicit', async () => {
  for (const stage of ['success', 'empty']) {
    const f = fixture(stage); assert.equal(await f.run(), stage === 'success');
    assert.deepEqual(f.messages, []); assert.deepEqual(f.observed(), { subscriptions: 1, disposals: 1, commits: stage === 'success' ? 1 : 0 }); f.dispose();
  }
});
test('ordinary formatter cancellation and provider failure retain the stock path', async () => {
  const cancelled = fixture('cancel', false); assert.equal(await cancelled.run(), true); assert.deepEqual(cancelled.messages, []); assert.equal(cancelled.observed().disposals, 1); cancelled.dispose();
  const failed = fixture('provider', false); await assert.rejects(failed.run(), error => error === failed.rejected); assert.deepEqual(failed.messages, []); assert.equal(failed.observed().disposals, 1); failed.dispose();
});
