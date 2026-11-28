// Actual installed native create/init and adapter guard methods, real counted references.
// Minimal model/control values isolate the await boundary; this is not a browser proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { ReferenceCollection } from '@theia/core/lib/common/reference.js';
import { DisposableCollection } from '@theia/core/lib/common/disposable.js';
import { SourceProtocolError } from '@canvas/source-runtime';
import { canonicalPath } from '../src/common/positions.js';
import { SourceProofControls } from '../src/browser/proof-controls.js';
const require = createRequire(import.meta.url);
const native = await readFile(require.resolve('@theia/monaco/lib/browser/monaco-editor.js'), 'utf8');
const binding = await readFile(new URL('../src/browser/model.js', import.meta.url), 'utf8');
const create = native.slice(native.indexOf('    static async create('), native.indexOf('    constructor(uri, document,'));
const init = native.slice(native.indexOf('    async init()'), native.indexOf('    getEncoding()'));
const guards = binding.slice(binding.indexOf('  async beforeWidgetInit()'), binding.indexOf('  localChange(event)'));
assert.ok(create.includes('instance.init') && init.includes('createModelReference') && guards.includes('assertCurrentWidgetModel'));
const Binding = new Function('SourceProtocolError', 'canonicalPath', `return class Binding { report(error) { this.errors.push(error.code); } ${guards} }`)(SourceProtocolError, canonicalPath);
const Editor = new Function('DisposableCollection', `return class MonacoEditor {
  constructor(uri, document, _node, services) { this.uri = uri; this.document = document; this.monacoModelService = services; this.controlDisposals = 0; this.toDispose = new DisposableCollection({ dispose: () => this.controlDisposals++ }); services.constructed = this; }
  dispose() { this.toDispose.dispose(); }
  ${create}
  ${init}
}`)(DisposableCollection);
function deferred() { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; }
function model(id) {
  const value = { id, uri: 'file:///workspace/repo/a.ts', canvasSourceReferenceSafety: true, disposed: false,
    dispose() { this.disposed = true; if (this.binding) this.binding.disposed = true; },
    textEditorModel: { id: `native-${id}`, getVersionId() { return 1; }, isDisposed() { return value.disposed; } },
  };
  return value;
}
for (const scenario of ['stable', 'paused-delete', 'pending-disposed', 'pending-replacement', 'mismatched-live-reference', 'ordinary']) {
  test(`native second reference: ${scenario}`, async () => {
    const uri = 'file:///workspace/repo/a.ts', original = model('original');
    const session = { files: new Map([['original', { id: 'original', path: 'a.ts' }]]), revision: { id: 'r0' }, configuration: { proofInstrumentation: true } };
    session.proofControls = new SourceProofControls(session);
    const adapter = new Binding(); Object.assign(adapter, { model: original, fileId: 'original', session, disposed: false, errors: [] }); original.binding = adapter;
    if (scenario !== 'ordinary') original.textEditorModel.canvasSourceAdapter = { beforeWidgetInit: () => adapter.beforeWidgetInit() };
    const available = new Map([[uri, original]]);
    const registry = new ReferenceCollection(key => available.get(key));
    const first = await registry.acquire(uri), reached = deferred(), resume = deferred();
    let second, secondReleases = 0, replacement;
    const services = { async createModelReference(key) {
      if (scenario === 'pending-replacement' || scenario === 'mismatched-live-reference') { reached.resolve(); await resume.promise; }
      const actual = scenario === 'mismatched-live-reference' ? { object: replacement, dispose() { replacement.dispose(); } } : await registry.acquire(key);
      second = { object: actual.object, dispose() { secondReleases++; actual.dispose(); } };
      reached.resolve(); if (scenario === 'pending-disposed') await resume.promise; return second;
    } };
    const gate = scenario === 'paused-delete' ? session.proofControls.arm({ kind: 'widget-before-init', fileId: 'original' }) : undefined;
    const opening = Editor.create(uri, original, null, services); opening.catch(() => {});
    if (scenario === 'paused-delete') {
      assert.equal(session.proofControls.inspect().entries[0].state, 'reached');
      session.files.delete('original'); original.dispose(); session.proofControls.release(gate);
    } else if (['pending-disposed', 'pending-replacement', 'mismatched-live-reference'].includes(scenario)) {
      await reached.promise;
      if (scenario !== 'mismatched-live-reference') { session.files.delete('original'); original.dispose(); }
      if (scenario !== 'pending-disposed') { replacement = model('replacement'); available.set(uri, replacement); session.files.set('replacement', { id: 'replacement', path: 'a.ts' }); }
      resume.resolve();
    }
    if (scenario === 'stable' || scenario === 'ordinary') {
      const editor = await opening; assert.equal(second.object, original); assert.equal(editor.controlDisposals, 0);
      assert.equal(secondReleases, 0); editor.dispose(); assert.equal(secondReleases, 1);
    } else {
      await assert.rejects(opening, error => error.code === 'stale_source');
      assert.equal(services.constructed.controlDisposals, 1);
      assert.equal(secondReleases, scenario === 'paused-delete' ? 0 : 1);
      if (replacement) assert.equal(replacement.disposed, true);
      assert.deepEqual(adapter.errors, ['stale_source']);
    }
    first.dispose(); registry.dispose();
  });
}
