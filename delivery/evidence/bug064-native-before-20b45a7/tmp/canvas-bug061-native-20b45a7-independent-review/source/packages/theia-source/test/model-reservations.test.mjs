// Exact installed pin-bound registry hooks with the real ReferenceCollection.
// Minimal disposable values test synchronization only, not browser/editor behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { ReferenceCollection } from '@theia/core/lib/common/reference.js';
import { Emitter } from '@theia/core/lib/common/event.js';
const require = createRequire(import.meta.url);
const source = await readFile(require.resolve('@theia/monaco/lib/browser/monaco-text-model-service.js'), 'utf8');
const hooks = source.slice(source.indexOf('    canvasReservations ='), source.indexOf('    get models()'));
const acquire = source.slice(source.indexOf('    createModelReference(raw)'), source.indexOf('    async loadModel(uri)'));
assert.ok(hooks.includes('canvasReserveModels') && acquire.includes('canvasReservations'));
const Registry = new Function('ReferenceCollection', 'Emitter', `return class Registry {
  constructor(factory) { this._models = new ReferenceCollection(factory); this._visibleModels = new Set(); this.onDidCreateEmitter = new Emitter(); }
  ${hooks}
  ${acquire}
}`)(ReferenceCollection, Emitter);
function model() {
  const will = new Emitter();
  return { canvasSourceReferenceSafety: true, disposed: false, disposeCount: 0, onWillDispose: will.event, isDisposed() { return this.disposed; }, dispose() { if (!this.disposed) { this.disposed = true; this.disposeCount++; will.fire(); will.dispose(); } } };
}
test('pending old load settles; new opens receive the counted adopted model after release', async () => {
  let finishOld; const called = [];
  const registry = new Registry(uri => { called.push(uri); return new Promise(resolve => { finishOld = resolve; }); });
  const oldOpen = registry.createModelReference('old');
  const reserved = registry.canvasReserveModels(['old', 'new']);
  let newReady = false; const newOpen = registry.createModelReference('new').then(value => { newReady = true; return value; });
  const oldModel = model(); finishOld(oldModel);
  const oldReference = await oldOpen; await reserved.ready();
  assert.equal(newReady, false); assert.deepEqual(called, ['old']);
  oldModel.dispose(); const replacement = model();
  const pin = registry.canvasAdoptPrepared('new', replacement, notify => notify());
  reserved.release(); const newReference = await newOpen;
  assert.equal(newReference.object, replacement); assert.deepEqual(called, ['old']);
  oldReference.dispose(); pin.dispose(); assert.equal(replacement.disposed, false);
  newReference.dispose(); assert.equal(replacement.disposeCount, 1);
  oldModel.dispose(); assert.equal(registry._models.get('new'), undefined);
});
test('queued rename reservations keep later opens fenced until the last release', async () => {
  const created = [];
  const registry = new Registry(uri => { created.push(uri); return model(); });
  const first = registry.canvasReserveModels(['a', 'b']);
  const second = registry.canvasReserveModels(['b', 'c']);
  let secondReady = false; const ready = second.ready().then(() => { secondReady = true; });
  const open = registry.createModelReference('b');
  await Promise.resolve(); assert.equal(secondReady, false); assert.deepEqual(created, []);
  first.release(); await ready; assert.equal(secondReady, true); assert.deepEqual(created, []);
  second.release(); const reference = await open; assert.deepEqual(created, ['b']); reference.dispose();
});
test('failed pending factory settles without leaving a reservation or adopted-key overwrite', async () => {
  let reject; const registry = new Registry(() => new Promise((_resolve, no) => { reject = no; }));
  const failed = registry.createModelReference('a'); failed.catch(() => {});
  const reserved = registry.canvasReserveModels(['a']); reject(Error('fixture load failed'));
  await reserved.ready(); await assert.rejects(failed, /fixture load/);
  const replacement = model(); const pin = registry.canvasAdoptPrepared('a', replacement, notify => notify());
  reserved.release(); const opened = await registry.createModelReference('a'); assert.equal(opened.object, replacement);
  pin.dispose(); opened.dispose(); assert.equal(replacement.disposeCount, 1);
});
