// Real pinned native models, registry, marker service and removal listeners. Only
// configuration/DI inputs are fixtures; this is component evidence, not a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TextModel } from '@theia/monaco-editor-core/esm/vs/editor/common/model/textModel.js';
import { ModelService } from '@theia/monaco-editor-core/esm/vs/editor/common/services/modelService.js';
import { MarkerDecorationsService } from '@theia/monaco-editor-core/esm/vs/editor/common/services/markerDecorationsService.js';
import { MarkerService } from '@theia/monaco-editor-core/esm/vs/platform/markers/common/markerService.js';
import { LanguageService } from '@theia/monaco-editor-core/esm/vs/editor/common/services/languageService.js';
import { LanguageConfigurationService } from '@theia/monaco-editor-core/esm/vs/editor/common/languages/languageConfigurationRegistry.js';
import { TokenizationTextModelPart } from '@theia/monaco-editor-core/esm/vs/editor/common/model/tokens/tokenizationTextModelPart.js';
import { UndoRedoService } from '@theia/monaco-editor-core/esm/vs/platform/undoRedo/common/undoRedoService.js';
import { URI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { Event } from '@theia/monaco-editor-core/esm/vs/base/common/event.js';
import { errorHandler, setUnexpectedErrorHandler } from '@theia/monaco-editor-core/esm/vs/base/common/errors.js';
import { SourcePublication } from '../src/browser/publication.js';

function fixture() {
  const errors = [], previous = errorHandler.getUnexpectedErrorHandler();
  setUnexpectedErrorHandler(error => errors.push(error));
  const configuration = { onDidChangeConfiguration: Event.None, getValue: key => key === 'editor' ? {} : undefined };
  const language = new LanguageService(), languageConfiguration = new LanguageConfigurationService(configuration, language);
  const undo = new UndoRedoService({}, {});
  const instantiation = { createInstance(Type, ...args) {
    if (Type === TextModel) return new Type(...args, undo, language, languageConfiguration, instantiation);
    if (Type === TokenizationTextModelPart) return new Type(...args, language, languageConfiguration, instantiation, { supportsLanguage: () => false });
    return new Type(...args);
  } };
  const models = new ModelService(configuration, { getEOL: () => '\n' }, undo, instantiation);
  const markers = new MarkerService(), decorations = new MarkerDecorationsService(models, markers);
  const publication = new SourcePublication(); publication.beginLifecycle = () => models.beginCanvasSourceLifecycle();
  const create = (name, value) => models.createModel(value, 'plaintext', URI.parse(`file:///workspace/repo/${name}`));
  const mark = model => markers.changeOne('native-disposal-test', model.uri, [{ severity: 8, message: 'test marker', startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 2 }]);
  return { models, publication, errors, create, mark, decorations, close() {
    for (const model of models.getModels()) model.dispose();
    decorations.dispose(); markers.dispose(); models.dispose(); languageConfiguration.dispose(); language.dispose();
    setUnexpectedErrorHandler(previous);
  } };
}

test('deferred native removal reads the real old model and final registry before physical disposal', async () => {
  const f = fixture();
  try {
    const old = f.create('old.ts', 'old text'), peer = f.create('peer.ts', 'old peer'); f.mark(old);
    const seen = []; let replacement;
    f.models.onModelRemoved(model => seen.push({ text: model.getValue(), disposed: model.isDisposed(), current: f.models.getModels().map(value => value.getValue()).sort() }));
    f.publication.install('rename', [old, peer], () => {
      old.dispose(); peer.setValue('new peer'); replacement = f.create('new.ts', 'new text');
    });
    await f.publication.completed();
    assert.deepEqual(f.errors, []);
    assert.deepEqual(seen, [{ text: 'old text', disposed: false, current: ['new peer', 'new text'] }]);
    assert.equal(old.isDisposed(), true); assert.equal(replacement.isDisposed(), false);
    assert.equal(f.decorations._markerDecorations.has(old.uri), false);
  } finally { f.close(); }
});

test('same-URI replacement clears old decorations before adding the real new model', () => {
  const f = fixture();
  try {
    const old = f.create('same.ts', 'before'); f.mark(old); let replacement;
    f.publication.install('reuse-uri', [old], () => { old.dispose(); replacement = f.create('same.ts', 'after'); });
    assert.deepEqual(f.errors, []);
    assert.equal(f.models.getModel(old.uri), replacement);
    assert.equal(f.decorations._markerDecorations.get(old.uri).model, replacement);
    assert.equal(old.isDisposed(), true); assert.equal(replacement.isDisposed(), false);
    assert.ok(replacement.getAllDecorations().length > 0);
  } finally { f.close(); }
});

test('reentrant and repeated disposal retires a scoped model exactly once', () => {
  const f = fixture();
  try {
    const old = f.create('once.ts', 'text'); let will = 0, removed = 0, tails = 0;
    old.onWillDispose(() => { will++; old.dispose(); });
    f.models.onModelRemoved(model => { removed++; model.dispose(); });
    const disposeTokens = old._tokenizationTextModelPart.dispose.bind(old._tokenizationTextModelPart);
    old._tokenizationTextModelPart.dispose = () => { tails++; disposeTokens(); };
    f.publication.install('once', [old], () => { old.dispose(); old.dispose(); }); old.dispose();
    assert.deepEqual(f.errors, []); assert.deepEqual({ will, removed, tails }, { will: 1, removed: 1, tails: 1 });
  } finally { f.close(); }
});

test('throwing removal observer and action still drain all native disposal tails synchronously', () => {
  const f = fixture();
  try {
    const a = f.create('a.ts', 'a'), b = f.create('b.ts', 'b');
    f.models.onModelRemoved(() => { throw new Error('observer failure'); });
    assert.throws(() => f.publication.install('throwing', [a, b], () => { a.dispose(); b.dispose(); throw new Error('action failure'); }), /action failure/);
    assert.equal(a.isDisposed(), true); assert.equal(b.isDisposed(), true);
    assert.equal(f.errors.length, 2); assert.ok(f.errors.every(error => error.message === 'observer failure'));
    const fresh = f.create('fresh.ts', 'fresh'); let alive;
    f.models.onModelRemoved(model => { if (model === fresh) alive = !model.isDisposed(); });
    fresh.dispose(); assert.equal(alive, true); assert.equal(fresh.isDisposed(), true);
    assert.equal(f.models._canvasSourceLifecycle, undefined);
  } finally { f.close(); }
});

test('ordinary native disposal retains its immediate live-model notification contract', () => {
  const f = fixture();
  try {
    const old = f.create('ordinary.ts', 'ordinary'); f.mark(old); const seen = [];
    f.models.onModelRemoved(model => seen.push([model.getValue(), model.isDisposed(), f.models.getModel(model.uri)]));
    old.dispose();
    assert.deepEqual(seen, [['ordinary', false, null]]);
    assert.equal(old.isDisposed(), true); assert.deepEqual(f.errors, []);
  } finally { f.close(); }
});

test('a failed physical tail cannot strand another model or the lifecycle scope', () => {
  const f = fixture();
  try {
    const a = f.create('first-tail.ts', 'a'), b = f.create('second-tail.ts', 'b');
    const finish = a._finishCanvasSourceDisposal.bind(a);
    a._finishCanvasSourceDisposal = () => { finish(); throw new Error('tail failure'); };
    assert.throws(() => f.publication.install('tail-error', [a, b], () => { a.dispose(); b.dispose(); }), error => error instanceof AggregateError && error.errors[0].message === 'tail failure');
    assert.equal(a.isDisposed(), true); assert.equal(b.isDisposed(), true);
    assert.equal(f.models._canvasSourceLifecycle, undefined); assert.equal(f.publication.depth, 0);
    const next = f.models.beginCanvasSourceLifecycle(); next(); assert.deepEqual(f.errors, []);
  } finally { f.close(); }
});

test('nested lifecycle start is rejected without adding a pause or leaking disposal work', () => {
  const f = fixture();
  try {
    const old = f.create('nested.ts', 'text'); let removed = 0;
    f.models.onModelRemoved(() => { removed++; });
    const finish = f.models.beginCanvasSourceLifecycle();
    assert.throws(() => f.models.beginCanvasSourceLifecycle(), /already active/);
    old.dispose(); assert.equal(removed, 0); finish();
    assert.equal(removed, 1); assert.equal(old.isDisposed(), true); assert.deepEqual(f.errors, []);
    assert.throws(finish, /already ended/);
  } finally { f.close(); }
});
