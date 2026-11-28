// Regeneration is explicit and pinned to inspected package preimages. It does not install patches.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const source = process.argv[2];
if (!source) throw new Error('Usage: node generate.mjs /path/to/inspected-packages');
const files = [];
const sha = value => createHash('sha256').update(value).digest('hex');
async function patch(pkg, version, path, transform, fresh) {
  const sourceRoot = join(source, pkg.replace('@', '').replace('/', '-'), 'package');
  const original = fresh === undefined ? await readFile(join(sourceRoot, path), 'utf8') : null;
  let output = original ?? '';
  const replacements = [];
  const replace = (before, after) => {
    if (before !== null && output.split(before).length !== 2) throw new Error(`Nonunique patch anchor ${pkg}/${path}: ${before.slice(0, 100)}`);
    replacements.push({ before, after }); output = before === null ? after : output.replace(before, after);
  };
  if (fresh !== undefined) replace(null, fresh); else transform(replace, original);
  files.push({ package: pkg, version, path, beforeSha256: original === null ? null : sha(original), afterSha256: sha(output), replacements });
}
const pp = (path, transform, fresh) => patch('@theia/plugin-ext', '1.77.0', path, transform, fresh);
for (const [folder, typed] of [['src', true], ['lib', false]]) {
  await pp(`${folder}/plugin/type-converters.${typed ? 'ts' : 'js'}`, r => {
    const signature = typed ? 'export function fromTextEdit(edit: theia.TextEdit): model.TextEdit {' : 'export function fromTextEdit(edit) {';
    r(`${signature}\n    return {\n        text: edit.newText,\n        range: fromRange(edit.range)\n    };\n}`, `${signature}
    const result${typed ? ': model.TextEdit' : ''} = {
        text: edit.newText,
        range: fromRange(edit.range)
    };
    const newEol = edit.newEol;
    if (newEol !== undefined) {
        if (newEol !== types.EndOfLine.LF && newEol !== types.EndOfLine.CRLF) throw new Error('Invalid TextEdit EOL');
        // VS Code EndOfLine is 1/2; the native EndOfLineSequence is 0/1.
        result.eol = newEol === types.EndOfLine.LF ? 0 : 1;
    }
    return result;
}`);
    for (const convert of ['fromTextEdit', 'fromSnippetTextEdit']) {
      r(`modelVersionId: doc?.version,\n                textEdit: ${convert}(entry.edit),`, `modelVersionId: doc?.document.version,\n                textEdit: ${convert}(entry.edit),`);
    }
  });
  await pp(`${folder}/main/browser/languages-main.${typed ? 'ts' : 'js'}`, r => {
    r('resource: monaco.Uri.revive(edit.resource),\n                    textEdit: edit.textEdit,', 'resource: monaco.Uri.revive(edit.resource),\n                    versionId: edit.modelVersionId,\n                    textEdit: edit.textEdit,');
  });
  await pp(`${folder}/main/browser/main-context.${typed ? 'ts' : 'js'}`, (r) => {
    r('openerService, shell, untitledResourceResolver, languageService);', `openerService, shell, untitledResourceResolver, languageService,\n        container.isBound(Symbol.for('canvas.source.publication.v1')) ? ${typed ? '(container.get(Symbol.for(\'canvas.source.publication.v1\')) as { forHost(rpc: RPCProtocol): any })' : 'container.get(Symbol.for(\'canvas.source.publication.v1\'))'}.forHost(rpc) : undefined);`);
  });
  await pp(`${folder}/main/browser/documents-main.${typed ? 'ts' : 'js'}`, r => {
    if (typed) r('private languageService: MonacoLanguages\n    )', 'private languageService: MonacoLanguages,\n        publication?: { documents(proxy: DocumentsExt): DocumentsExt }\n    )');
    else r('untitledResourceResolver, languageService) {', 'untitledResourceResolver, languageService, publication) {');
    r('this.proxy = rpc.getProxy(MAIN_RPC_CONTEXT.DOCUMENTS_EXT);', 'const nativeProxy = rpc.getProxy(MAIN_RPC_CONTEXT.DOCUMENTS_EXT);\n        this.proxy = publication ? publication.documents(nativeProxy) : nativeProxy;');
  });
  await pp(`${folder}/main/browser/editors-and-documents-main.${typed ? 'ts' : 'js'}`, r => {
    r('this.proxy = rpc.getProxy(MAIN_RPC_CONTEXT.EDITORS_AND_DOCUMENTS_EXT);', `const nativeProxy = rpc.getProxy(MAIN_RPC_CONTEXT.EDITORS_AND_DOCUMENTS_EXT);\n        const publication = container.isBound(Symbol.for('canvas.source.publication.v1')) ? ${typed ? '(container.get(Symbol.for(\'canvas.source.publication.v1\')) as { forHost(rpc: RPCProtocol): any })' : 'container.get(Symbol.for(\'canvas.source.publication.v1\'))'}.forHost(rpc) : undefined;\n        this.proxy = publication ? publication.editors(nativeProxy) : nativeProxy;`);
    r('this.modelService, tabsMain);', 'this.modelService, tabsMain, publication);');
    if (typed) r('private readonly tabsMain: TabsMainImpl\n    )', 'private readonly tabsMain: TabsMainImpl,\n        private readonly publication?: { deferStateUpdate(key: object, update: () => void): boolean }\n    )');
    else {
      r('constructor(callback, editorService, cellEditorService, notebookWidgetService, modelService, tabsMain) {', 'constructor(callback, editorService, cellEditorService, notebookWidgetService, modelService, tabsMain, publication) {\n        this.publication = publication;');
    }
    r(typed ? '    private onModelAdded(model: MonacoEditorModel): void {' : '    onModelAdded(model) {', `${typed ? '    private onModelAdded(model: MonacoEditorModel): void {' : '    onModelAdded(model) {'}\n        if (this.publication?.deferStateUpdate(this, () => this.update())) return;`);
    r(typed ? '    private update(): void {' : '    update() {', `${typed ? '    private update(): void {' : '    update() {'}\n        if (this.publication?.deferStateUpdate(this, () => this.update())) return;`);
  });
  await pp(`${folder}/plugin/editors-and-documents.${typed ? 'ts' : 'js'}`, r => {
    const signature = typed ? '    acceptEditorsAndDocumentsDelta(delta: EditorsAndDocumentsDelta): void {' : '    acceptEditorsAndDocumentsDelta(delta) {';
    const install = typed ? 'installEditorsAndDocumentsDelta(delta: EditorsAndDocumentsDelta): () => void {' : 'installEditorsAndDocumentsDelta(delta) {';
    r(signature, `${signature}\n        this.installEditorsAndDocumentsDelta(delta)();\n    }\n\n    ${install}`);
    r('// TODO investigate how to get rid of it to align with VS Code extension host code', 'let activeCleared = false;\n        // TODO investigate how to get rid of it to align with VS Code extension host code');
    r('this._onDidChangeActiveTextEditor.fire(undefined);', 'activeCleared = true;');
    r('// now that the internal state is complete, fire events', 'return () => {\n        if (activeCleared) this._onDidChangeActiveTextEditor.fire(undefined);\n        // All peer document mirrors are installed before any public callback.');
    r('this._onDidChangeActiveTextEditor.fire(this.activeEditor());\n        }\n    }', 'this._onDidChangeActiveTextEditor.fire(this.activeEditor());\n        }\n        };\n    }');
  });
  await pp(`${folder}/plugin/documents.${typed ? 'ts' : 'js'}`, r => {
    const anchor = typed ? 'export class DocumentsExtImpl implements DocumentsExt {' : 'export class DocumentsExtImpl {';
    r(anchor, `import { applyDocumentPublication } from './document-publication.js';\n\n${anchor}\n    $acceptDocumentBatch(batch${typed ? ': any' : ''})${typed ? ': void' : ''} {\n        applyDocumentPublication(this, batch);\n    }`);
  });
}
const receiver = await readFile(join(here, 'publication-receiver.js'), 'utf8');
await pp('lib/plugin/document-publication.js', undefined, receiver);
await pp('src/plugin/document-publication.ts', undefined, '// @ts-nocheck\n// Runtime validation is tested through the real patched plugin bridge.\n' + receiver);
await pp('src/common/plugin-api-rpc.ts', r => r('export interface DocumentsExt {', 'export interface DocumentsExt {\n    /** Internal presentation batch; not an authoritative source append. */\n    $acceptDocumentBatch(batch: { id: string; events: readonly unknown[] }): void;'));
await pp('lib/common/plugin-api-rpc.d.ts', r => r('export interface DocumentsExt {', 'export interface DocumentsExt {\n    $acceptDocumentBatch(batch: { id: string; events: readonly unknown[] }): void;'));
await pp('lib/plugin/documents.d.ts', r => r('export declare class DocumentsExtImpl implements DocumentsExt {', 'export declare class DocumentsExtImpl implements DocumentsExt {\n    $acceptDocumentBatch(batch: { id: string; events: readonly unknown[] }): void;'));
await pp('lib/plugin/editors-and-documents.d.ts', r => r('acceptEditorsAndDocumentsDelta(delta: EditorsAndDocumentsDelta): void;', 'acceptEditorsAndDocumentsDelta(delta: EditorsAndDocumentsDelta): void;\n    installEditorsAndDocumentsDelta(delta: EditorsAndDocumentsDelta): () => void;'));
await patch('@theia/monaco-editor-core', '1.108.201', 'esm/vs/editor/common/model/textModel.js', r => {
  r('    dispose() {\n        this.__isDisposing = true;\n        this._onWillDispose.fire();\n        this._tokenizationTextModelPart.dispose();', `    deferCanvasSourceDisposal() {
        if (!this.__isDisposing || this._isDisposed || this._canvasSourceDisposalState) throw new Error('Invalid source model disposal deferral');
        this._canvasSourceDisposalState = 'deferred';
        let ended = false;
        return () => {
            if (ended) throw new Error('Source model disposal deferral already ended');
            ended = true;
            this._canvasSourceDisposalState = 'finished';
            this._finishCanvasSourceDisposal();
        };
    }
    dispose() {
        if (this._canvasSourceDisposalState) return;
        this.__isDisposing = true;
        this._onWillDispose.fire();
        if (this._canvasSourceDisposalState === 'deferred') return;
        this._finishCanvasSourceDisposal();
    }
    _finishCanvasSourceDisposal() {
        this._tokenizationTextModelPart.dispose();`);
  r('    onDidChangeContent(listener) {', `    beginCanvasSourceUpdate() {\n        if (this._isDisposed) throw new Error('Cannot defer a disposed model');\n        this._eventEmitter.beginDeferredEmit();\n        this._onDidChangeDecorations.beginDeferredEmit();\n        let ended = false;\n        return () => {\n            if (ended) throw new Error('Source model deferral already ended');\n            ended = true;\n            try { this._eventEmitter.endDeferredEmit(); }\n            finally { this._onDidChangeDecorations.endDeferredEmit(); }\n        };\n    }\n    onDidChangeContent(listener) {`);
  r('    setEOL(eol) {', "    setEOL(eol) {\n        if (this.canvasSourceAdapter && !this.canvasSourceAdapter.applying) throw new Error('unsupported_writer: use the source EOL command');");
  r('    pushEOL(eol) {', "    pushEOL(eol) {\n        if (this.canvasSourceAdapter && !this.canvasSourceAdapter.applying) throw new Error('unsupported_writer: use the source EOL command');");
  r('    undo() {\n        return this._undoRedoService.undo(this.uri);', "    undo() {\n        if (this.canvasSourceAdapter) return this.canvasSourceAdapter.history('undo');\n        return this._undoRedoService.undo(this.uri);");
  r('    redo() {\n        return this._undoRedoService.redo(this.uri);', "    redo() {\n        if (this.canvasSourceAdapter) return this.canvasSourceAdapter.history('redo');\n        return this._undoRedoService.redo(this.uri);");
});
await patch('@theia/monaco-editor-core', '1.108.201', 'esm/vs/editor/common/model/textModel.d.ts', r => r('    private readonly _eventEmitter;', '    private readonly _eventEmitter;\n    beginCanvasSourceUpdate(): () => void;\n    deferCanvasSourceDisposal(): () => void;'));
await patch('@theia/monaco-editor-core', '1.108.201', 'esm/vs/editor/contrib/format/browser/format.js', r => {
  r('    let edits;\n    try {\n        const rawEdits = await provider.provideDocumentFormattingEdits', `    const sourceAdapter = model.canvasSourceAdapter;
    if (sourceAdapter) {
        try {
            const canvasFormat = sourceAdapter.beginFormat(provider);
            const rawEdits = await provider.provideDocumentFormattingEdits(model, model.getFormattingOptions(), cts.token);
            await sourceAdapter.formatResponse(canvasFormat, rawEdits);
            const edits = await workerService.computeMoreMinimalEdits(model.uri, rawEdits);
            if (cts.token.isCancellationRequested) {
                throw Object.assign(new Error('stale_source: formatter result was cancelled after a model change'), { code: 'stale_source' });
            }
            if (!edits || edits.length === 0) return false;
            await sourceAdapter.applyFormat(edits, canvasFormat);
            return true;
        } catch (error) {
            sourceAdapter.reportFormat(error);
            throw error;
        } finally {
            cts.dispose();
        }
    }
    let edits;
    try {
        const rawEdits = await provider.provideDocumentFormattingEdits`);
});
await patch('@theia/monaco-editor-core', '1.108.201', 'esm/vs/editor/contrib/format/browser/formattingEdit.js', r => {
  r('    static execute(editor, _edits, addUndoStops) {', "    static execute(editor, _edits, addUndoStops) {\n        if (editor.getModel()?.canvasSourceAdapter) throw new Error('unsupported_writer: only the guarded whole-document formatter is admitted');");
});
await patch('@theia/monaco-editor-core', '1.108.201', 'esm/vs/editor/contrib/rename/browser/rename.js', r => {
  r('        const result = await provider.provideRenameEdits(this.model, this.position, newName, token);', `        const sourceAdapter = this.model.canvasSourceAdapter;
        const sourceCapture = sourceAdapter ? await sourceAdapter.beginWorkspaceEdit() : undefined;
        if (sourceAdapter && token.isCancellationRequested) throw new CancellationError();
        const result = await provider.provideRenameEdits(this.model, this.position, newName, token);`);
  r('        return result;\n    }\n}\nexport function hasProvider', '        return sourceAdapter ? sourceAdapter.guardWorkspaceEdit(sourceCapture, result) : result;\n    }\n}\nexport function hasProvider');
});
await patch('@theia/monaco-editor-core', '1.108.201', 'esm/vs/editor/contrib/codeAction/browser/codeAction.js', (r, original) => {
  r('            const providedCodeActions = await provider.provideCodeActions(model, rangeOrSelection, codeActionContext, cts.token);', `            const sourceAdapter = model.canvasSourceAdapter;
            const sourceCapture = sourceAdapter ? await sourceAdapter.beginWorkspaceEdit() : undefined;
            if (sourceAdapter && cts.token.isCancellationRequested) return emptyCodeActionsResponse;
            const providedCodeActions = await provider.provideCodeActions(model, rangeOrSelection, codeActionContext, cts.token);`);
  r('actions: filteredActions.map(action => new CodeActionItem(action, provider)),', `actions: filteredActions.map(action => {
                    const item = new CodeActionItem(action, provider);
                    return sourceAdapter ? sourceAdapter.guardCodeAction(item, sourceCapture) : item;
                }),`);
  const application = original.slice(original.indexOf('    await item.resolve(token);'), original.indexOf('    if (item.action.command) {'));
  r(application, `    try {
${application.trimEnd().split('\n').map(line => '    ' + line).join('\n')}
    } catch (err) {
        if (item.canvasSourceEditGuard || err?.[Symbol.for('canvas.source.provider-rejection.v1')] === true) notificationService.error(asMessage(err));
        throw err;
    }
`);
});
await patch('@theia/monaco-editor-core', '1.108.201', 'esm/vs/editor/contrib/codeAction/common/types.js', r => {
  r('            let action;\n            try {', `            const sourceGuard = this.canvasSourceEditGuard;
            if (sourceGuard && token.isCancellationRequested) return this;
            const sourceCapture = sourceGuard ? await sourceGuard.beginResolve() : undefined;
            if (sourceGuard && token.isCancellationRequested) return this;
            let action;
            try {`);
  r('action = await this.provider.resolveCodeAction(this.action, token);', 'action = await this.provider.resolveCodeAction(sourceGuard ? sourceGuard.originalAction : this.action, token);');
  r('this.action.edit = action.edit;', 'this.action.edit = sourceGuard ? sourceGuard.resolved(sourceCapture, action.edit) : action.edit;');
});
await patch('@theia/monaco-editor-core', '1.108.201', 'esm/vs/editor/common/services/modelService.js', r => {
  r("import { Emitter } from '../../../base/common/event.js';", "import { Emitter, PauseableEmitter } from '../../../base/common/event.js';");
  r('this._onModelAdded = this._register(new Emitter());', 'this._onModelAdded = this._register(new PauseableEmitter());');
  r('this._onModelRemoved = this._register(new Emitter());', 'this._onModelRemoved = this._register(new PauseableEmitter());');
  r('    createModel(value, languageSelection, resource, isForSimpleWidget = false) {', `    beginCanvasSourceLifecycle() {
        if (this._canvasSourceLifecycle) throw new Error('Source lifecycle deferral already active');
        const lifecycle = { disposals: [] };
        this._canvasSourceLifecycle = lifecycle;
        this._onModelAdded.pause(); this._onModelRemoved.pause();
        let ended = false;
        return () => {
            if (ended) throw new Error('Source lifecycle deferral already ended');
            ended = true;
            const failures = [];
            try {
                // Native removal listeners (including marker cleanup) require a live model.
                // Registry installation is complete; physical tails remain in this sync scope.
                try { this._onModelRemoved.resume(); } catch (error) { failures.push(error); }
                for (const finish of lifecycle.disposals) {
                    try { finish(); } catch (error) { failures.push(error); }
                }
            } finally {
                this._canvasSourceLifecycle = undefined;
                try { this._onModelAdded.resume(); } catch (error) { failures.push(error); }
            }
            if (failures.length) throw new AggregateError(failures, 'Source model disposal failed');
        };
    }
    createModel(value, languageSelection, resource, isForSimpleWidget = false) {`);
  r('    _onWillDispose(model) {\n        const modelId = MODEL_ID(model.uri);', `    _onWillDispose(model) {
        if (this._canvasSourceLifecycle) this._canvasSourceLifecycle.disposals.push(model.deferCanvasSourceDisposal());
        const modelId = MODEL_ID(model.uri);`);
});
for (const [folder, typed] of [['src', true], ['lib', false]]) {
  await patch('@theia/monaco', '1.77.0', `${folder}/browser/monaco-text-model-service.${typed ? 'ts' : 'js'}`, r => {
    const anchor = typed ? '    get models(): MonacoEditorModel[] {' : '    get models() {';
    const code = `    ${typed ? 'private readonly ' : ''}canvasReservations = new Map${typed ? '<string, Promise<void>>' : ''}();\n    canvasReserveModels(uris${typed ? ': readonly string[]' : ''}) {\n        const keys = [...new Set(uris)];\n        const predecessors = keys.map(key => this.canvasReservations.get(key)).filter(Boolean);\n        let resolve${typed ? ': () => void' : ''};\n        const gate = new Promise${typed ? '<void>' : ''}(done => { resolve = done; });\n        for (const key of keys) this.canvasReservations.set(key, gate);\n        let released = false;\n        return { ready: async () => { await Promise.all(predecessors); await this.canvasWaitForModels(keys); }, release: () => {\n            if (released) return; released = true;\n            for (const key of keys) if (this.canvasReservations.get(key) === gate) this.canvasReservations.delete(key);\n            resolve${typed ? '!' : ''}();\n        } };\n    }\n    async canvasWaitForModels(uris${typed ? ': readonly string[]' : ''}) {\n        const collection = ${typed ? '(this._models as any)' : 'this._models'};\n        while (uris.some(uri => collection.pendingValues.has(JSON.stringify(uri)))) {\n            await Promise.allSettled(uris.map(uri => collection.pendingValues.get(JSON.stringify(uri))).filter(Boolean));\n        }\n    }\n    canvasAdoptPrepared(uri${typed ? ': string' : ''}, model${typed ? ': MonacoEditorModel' : ''}, notify${typed ? ': (callback: () => void) => void' : ''}) {\n        const collection = ${typed ? '(this._models as any)' : 'this._models'};\n        const key = JSON.stringify(uri);\n        if (collection.pendingValues.has(key) || collection._values.has(key) || collection.references.has(key)) throw new Error('Cannot adopt over an existing/pending source model');\n        collection._keys.set(key, uri); collection._values.set(key, model);\n        const reference = collection.doAcquire(key, model);\n        this._visibleModels.add(model);\n        const remove = model.onWillDispose(() => { this._visibleModels.delete(model); remove.dispose(); });\n        notify(() => { if (!model.isDisposed()) this.onDidCreateEmitter.fire(model); });\n        return reference;\n    }\n`;
    r(anchor, code + anchor);
    r('return this._models.acquire(raw.toString());', 'const reserved = this.canvasReservations.get(raw.toString());\n        if (reserved) return reserved.then(() => this.createModelReference(raw));\n        return this._models.acquire(raw.toString());');
  });
}
for (const [folder, typed] of [['src', true], ['lib', false]]) {
  await patch('@theia/monaco', '1.77.0', `${folder}/browser/monaco-editor.${typed ? 'ts' : 'js'}`, r => {
    const sourceAdapter = typed ? '(document.textEditorModel as any).canvasSourceAdapter' : 'document.textEditorModel.canvasSourceAdapter';
    r('await instance.init();\n        return instance;', `try {\n            await instance.init();\n            return instance;\n        } catch (error) {\n            if (${sourceAdapter}) instance.dispose();\n            throw error;\n        }`);
    const instanceAdapter = typed ? '(this.document.textEditorModel as any).canvasSourceAdapter' : 'this.document.textEditorModel.canvasSourceAdapter';
    r('this.toDispose.push(await this.monacoModelService.createModelReference(this.uri));', `const sourceAdapter = ${instanceAdapter};\n        if (!sourceAdapter) {\n            this.toDispose.push(await this.monacoModelService.createModelReference(this.uri));\n            return;\n        }\n        const validate = await sourceAdapter.beforeWidgetInit();\n        const reference = await this.monacoModelService.createModelReference(this.uri);\n        try {\n            validate(reference.object);\n            this.toDispose.push(reference);\n        } catch (error) {\n            reference.dispose();\n            throw error;\n        }`);
  });
}
await patch('@theia/monaco', '1.77.0', 'lib/browser/monaco-text-model-service.d.ts', r => r('    get models(): MonacoEditorModel[];', '    canvasReserveModels(uris: readonly string[]): { ready(): Promise<void>; release(): void };\n    canvasWaitForModels(uris: readonly string[]): Promise<void>;\n    canvasAdoptPrepared(uri: string, model: MonacoEditorModel, notify: (callback: () => void) => void): IReference<MonacoEditorModel>;\n    get models(): MonacoEditorModel[];'));
for (const [folder, typed] of [['src', true], ['lib', false]]) {
  await patch('@theia/core', '1.77.0', `${folder}/common/reference.${typed ? 'ts' : 'js'}`, r => {
    r('const disposeObject = value.dispose.bind(value);\n        value.dispose = () => {', `const disposeObject = value.dispose.bind(value);\n        let canvasDisposed = false;\n        value.dispose = () => {\n            if (${typed ? '(value as V & { canvasSourceReferenceSafety?: boolean })' : 'value'}.canvasSourceReferenceSafety && canvasDisposed) return;\n            canvasDisposed = true;`);
  });
}
for (const name of ['model', 'modelService']) {
  await patch('@theia/monaco-editor-core', '1.108.201', `esm/vs/editor/common/services/${name}.d.ts`, r => {
    r('    createModel(value: string | ITextBufferFactory,', '    beginCanvasSourceLifecycle(): () => void;\n    createModel(value: string | ITextBufferFactory,');
  });
}
await writeFile(join(here, 'manifest.json'), JSON.stringify({ schemaVersion: 1, description: 'Pinned native-content deferral and existing plugin document publication bridge', files }, null, 2) + '\n');
console.log(`Recorded ${files.length} pinned patch preimages/postimages.`);
