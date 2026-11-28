import { ContainerModule, decorate, injectable, inject, named } from '@theia/core/shared/inversify';
import { FrontendApplicationContribution } from '@theia/core/lib/browser/frontend-application-contribution';
import { CommandContribution, CommandRegistry } from '@theia/core/lib/common/command';
import { MessageService } from '@theia/core/lib/common/message-service';
import { ILogger } from '@theia/core/lib/common/logger';
import { MonacoEditorModelFactory, MonacoTextModelService } from '@theia/monaco/lib/browser/monaco-text-model-service';
import { MonacoEditorModel } from '@theia/monaco/lib/browser/monaco-editor-model';
import { MonacoToProtocolConverter } from '@theia/monaco/lib/browser/monaco-to-protocol-converter';
import { ProtocolToMonacoConverter } from '@theia/monaco/lib/browser/protocol-to-monaco-converter';
import { EditorPreferences } from '@theia/editor/lib/common/editor-preferences';
import { EditorManager } from '@theia/editor/lib/browser/editor-manager';
import { MonacoEditorProvider } from '@theia/monaco/lib/browser/monaco-editor-provider';
import { MonacoEditorCommandHandlers } from '@theia/monaco/lib/browser/monaco-command';
import { MonacoWorkspace } from '@theia/monaco/lib/browser/monaco-workspace';
import { MonacoBulkEditService } from '@theia/monaco/lib/browser/monaco-bulk-edit-service';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { FileSystemFrontendContribution } from '@theia/filesystem/lib/browser/filesystem-frontend-contribution';
import { UndoCommand, RedoCommand } from '@theia/monaco-editor-core/esm/vs/editor/browser/editorExtensions.js';
import { ICodeEditorService } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/codeEditorService.js';
import { ResourceEdit, ResourceTextEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { SourceProtocolError } from '@canvas/source-runtime';
import { SourcePublication, PUBLICATION } from './publication.js';
import { SourceWorkspaceSession } from './session.js';
import { SourceEditorModel, SourceBinding, sourceResource } from './model.js';
import { SourceBulkAdapter } from './bulk.js';
import { SourceFileService, SourceFilesystemContribution } from './file-service.js';
import { SourceLifecycle } from './lifecycle.js';
import { sourceProofObserver } from './proof-observer.js';
import { IModelService } from '@theia/monaco-editor-core/esm/vs/editor/common/services/model.js';
import { StandaloneServices } from '@theia/monaco-editor-core/esm/vs/editor/standalone/browser/standaloneServices.js';
import { canonicalPath } from '../common/positions.js';
import * as monaco from '@theia/monaco-editor-core';
import { IContextKeyService } from '@theia/monaco-editor-core/esm/vs/platform/contextkey/common/contextkey.js';

class SourceEditorProvider extends MonacoEditorProvider {
  doCreateEditor(uri, factory) {
    return super.doCreateEditor(uri, async (overrides, toDispose) => {
      try { return await factory(overrides, toDispose); }
      catch (error) {
        if (this.sourceSession.enabled && canonicalPath(uri) !== undefined) {
          toDispose.dispose();
          for (const [service, instance] of overrides ?? []) if (service === IContextKeyService) instance.dispose();
          this.sourceSession.notify('widget-open-rejected', { uri: uri.toString(), code: error.code ?? error.message });
        }
        throw error;
      }
    });
  }
  async runSaveParticipants(editor, token, options) {
    if (!(editor.document instanceof SourceEditorModel)) return super.runSaveParticipants(editor, token, options);
    // Native format action is patched at its real provider/result boundary. No snapshot rollback.
    const preference = this.editorPreferences.get({ preferenceName: 'editor.formatOnSave', overrideIdentifier: editor.document.languageId }, false, editor.uri.toString());
    // FormatType is a pinned Theia const enum: ON=1, OFF=2, DIRTY=3.
    if (preference && options?.formatType !== 2 && (options?.formatType !== 3 || editor.document.dirty)) await editor.runAction('editor.action.formatDocument');
    if (token.isCancellationRequested) throw new SourceProtocolError('Source save was cancelled', 'stale_source');
  }
}
class SourceCommands extends MonacoEditorCommandHandlers {
  setEol(editor, lineEnding) {
    if (!(editor.document instanceof SourceEditorModel)) return super.setEol(editor, lineEnding);
    return editor.document.binding.history.changeEol(lineEnding === 'CRLF' || lineEnding === '\r\n' ? 'crlf' : 'lf').catch(error => editor.document.binding.report(error));
  }
}
class SourceWorkspace extends MonacoWorkspace {
  applyBulkEdit(edits, options) {
    return this.sourceSession.bulkAdapter.containsCanonical(edits) ? this.sourceSession.bulkAdapter.apply(edits, options) : super.applyBulkEdit(edits, options);
  }
}
class SourceBulkEditService extends MonacoBulkEditService {
  apply(input, options) {
    const edits = Array.isArray(input) ? input : ResourceEdit.convert(input);
    const session = this.sourceSession, adapter = session.bulkAdapter;
    if (!adapter.containsCanonical(edits)) return super.apply(input, options);
    const controls = session.proofControls, kind = 'workspace-edit-admission';
    if (!controls.hasArmed(kind) || !edits.every(edit => ResourceTextEdit.is(edit))) return adapter.apply(edits, options);
    const files = edits.map(edit => [...session.files.values()].find(file => file.path === canonicalPath(edit.resource)));
    if (!files.length || files.some(file => !file)) return adapter.apply(edits, options);
    const fileIds = [...new Set(files.map(file => file.id))], singleFileId = fileIds.length === 1 ? fileIds[0] : undefined;
    if (!controls.hasArmed(kind, singleFileId)) return adapter.apply(edits, options);
    const observed = edits.map(edit => ({ uri: edit.resource.toString(), versionId: edit.versionId ?? null,
      range: edit.textEdit.range ? structuredClone(edit.textEdit.range) : null, text: edit.textEdit.text ?? null,
      ...(edit.textEdit.eol !== undefined ? { eol: edit.textEdit.eol } : {}) }));
    const common = { sourceRevision: structuredClone(session.revision), stage: 'SourceBulkEditService.before-source-admission' };
    let payload;
    if (singleFileId) {
      const native = session.bindingForUri(edits[0].resource)?.model.textEditorModel;
      payload = { fileId: singleFileId, ...common, modelId: native?.id ?? null, modelVersion: native?.getVersionId() ?? null, edits: observed };
    } else {
      payload = { fileIds, ...common, edits: observed.map((edit, index) => {
        const native = session.bindingForUri(edits[index].resource)?.model.textEditorModel;
        return { ...edit, fileId: files[index].id, modelId: native?.id ?? null, modelVersion: native?.getVersionId() ?? null };
      }) };
    }
    return this.applyAfterProof(edits, options, payload);
  }
  async applyAfterProof(edits, options, payload) {
    const session = this.sourceSession, controls = session.proofControls;
    const id = await controls.reached('workspace-edit-admission', payload);
    try {
      const result = await session.bulkAdapter.apply(edits, options);
      controls.recordOutcome(id, { status: 'returned', isApplied: result.isApplied, sourceRevision: structuredClone(session.revision) });
      return result;
    } catch (error) {
      controls.recordOutcome(id, { status: 'rejected', code: error.code ?? null, message: error.message ?? String(error), sourceRevision: structuredClone(session.revision) });
      throw error;
    }
  }
}
for (const Constructor of [SourceEditorProvider, SourceCommands, SourceWorkspace, SourceBulkEditService, SourceFileService, SourceFilesystemContribution]) {
  decorate(injectable(), Constructor);
  decorate(inject(SourceWorkspaceSession), Constructor.prototype, 'sourceSession');
}

class SourceFrontend {
  inspect() {
    const bindings = [...this.session.bindings.values()].flatMap(set => [...set]).filter(binding => !binding.disposed);
    const native = StandaloneServices.get(IModelService).getModels();
    const publicModels = monaco.editor.getModels();
    const canonical = native.filter(model => canonicalPath(model.uri) !== undefined);
    return { ...this.session.status(), files: [...this.session.files.values()], models: bindings.map(binding => ({ fileId: binding.fileId, uri: binding.model.uri, modelId: binding.model.textEditorModel.id, text: binding.model.textEditorModel.getValue(), eol: binding.model.textEditorModel.getEOL(), dirty: binding.model.dirty, version: binding.model.textEditorModel.getVersionId(), history: binding.history.describe() })), runtimeIdentity: { ...this.session.runtimeIdentity(), sameMonacoRegistry: native.length === publicModels.length && native.every(model => publicModels.includes(model)), uniqueCanonicalUris: new Set(canonical.map(model => model.uri.toString())).size === canonical.length, everyBoundModelInNativeRegistry: bindings.every(binding => native.includes(binding.model.textEditorModel)), canonicalUris: canonical.map(model => model.uri.toString()), nativeEditors: monaco.editor.getEditors().map(editor => ({ editorId: editor.getId(), modelId: editor.getModel()?.id ?? null, uri: editor.getModel()?.uri.toString() ?? null })) }, events: this.session.events, publication: this.session.publication.trace, proofControls: this.session.proofControls.inspect() };
  }
  async onStart() {
    try {
      this.session.publication.beginLifecycle = () => StandaloneServices.get(IModelService).beginCanvasSourceLifecycle();
      this.lifecycle = new SourceLifecycle(this.session, this.models, this.editors, [this.m2p, this.p2m, this.logger, this.preferences], this.messages);
      await this.session.start();
      if (!this.session.enabled) return;
      for (const [command, direction] of [[UndoCommand, 'undo'], [RedoCommand, 'redo']]) command.addImplementation(20000, 'canvas-source-history', accessor => {
        const editor = accessor.get(ICodeEditorService).getFocusedCodeEditor();
        if (!editor?.hasTextFocus()) return false;
        const binding = this.session.bindingForUri(editor.getModel()?.uri);
        if (!binding) return false;
        // A rejected source action is still handled: no native undo fallback.
        const history = this.session.isVariant('global-undo') && this.session.lastLocalFileId ? this.session.history(this.session.lastLocalFileId) : binding.history;
        history.perform(direction).catch(error => binding.report(error));
        return true;
      });
      this.session.logicalFileEvents = (before, after) => this.files.publish(before, after);
      this.statusElement = document.createElement('div');
      this.statusElement.id = 'canvas-source-status'; this.statusElement.setAttribute('role', 'status');
      Object.assign(this.statusElement.style, { position: 'fixed', bottom: '26px', right: '12px', zIndex: '1000', font: '12px sans-serif', padding: '6px 10px', background: '#20362c', color: '#eefbf2', border: '1px solid #4f6f59', borderRadius: '4px', maxWidth: 'min(520px, 90vw)' });
      document.body.append(this.statusElement);
      const update = status => { this.statusElement.textContent = status.draft ? 'Source draft retained · writes stopped · use Export source draft' : status.fault ? status.fault : `${status.online ? 'Source connected' : 'Source offline'} · revision ${status.revision?.sequence ?? '—'} · ${status.pending.length ? `${status.pending.length} unsaved operation(s)` : 'durably saved'}`; };
      this.session.onChange(update); update(this.session.status());
    } catch (error) { this.messages.error(error.message); }
  }
  registerCommands(registry) {
    registry.registerCommand({ id: 'canvas.source.proof.arm' }, { execute: request => this.session.proofControls.arm(request) });
    registry.registerCommand({ id: 'canvas.source.proof.inspect' }, { execute: () => this.session.proofControls.inspect() });
    registry.registerCommand({ id: 'canvas.source.proof.release' }, { execute: id => this.session.proofControls.release(id) });
    registry.registerCommand({ id: 'canvas.source.inspect', label: 'Inspect source proof state' }, { execute: () => this.inspect() });
    registry.registerCommand({ id: 'canvas.source.reconcile', label: 'Reconcile collaborative source' }, { execute: async () => { await this.session.authenticate(); await this.session.reconcile(); this.session.pump(); return this.session.status(); } });
    registry.registerCommand({ id: 'canvas.source.exportDraft', label: 'Export source draft' }, { execute: (download = true) => {
      const draft = this.session.exportDraft();
      if (download) { const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'canvas-source-unsaved-draft.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 0); }
      return draft;
    } });
    registry.registerCommand({ id: 'canvas.source.observeNative', label: 'Observe source native model publication' }, { execute: paths => {
      this.nativeObservers?.forEach(disposable => disposable.dispose()); this.nativeObservations = [];
      const bindings = paths.map(path => { const file = this.session.fileForPath(path); return [...(this.session.bindings.get(file?.id) ?? [])].find(binding => !binding.disposed); });
      if (bindings.some(binding => !binding)) throw new Error('Open every observed source file first');
      const snapshot = () => bindings.map(({ fileId }) => {
        const binding = [...(this.session.bindings.get(fileId) ?? [])].find(value => !value.disposed && !value.model.textEditorModel.isDisposed());
        if (!binding) return { fileId, absent: true };
        const model = binding.model.textEditorModel;
        return { fileId, uri: binding.model.uri, modelId: model.id, version: model.getVersionId(), text: model.getValue(), eol: model.getEOL(), dirty: binding.model.dirty };
      });
      this.nativeObservers = bindings.map(binding => binding.model.textEditorModel.onDidChangeContent(() => { this.nativeObservations.push(snapshot()); }));
      return true;
    } });
    registry.registerCommand({ id: 'canvas.source.nativeObservations' }, { execute: () => this.nativeObservations ?? [] });
  }
}
decorate(injectable(), SourceFrontend);
decorate(inject(SourceWorkspaceSession), SourceFrontend.prototype, 'session');
decorate(inject(MessageService), SourceFrontend.prototype, 'messages');
decorate(inject(FileService), SourceFrontend.prototype, 'files');
decorate(inject(MonacoTextModelService), SourceFrontend.prototype, 'models');
decorate(inject(EditorManager), SourceFrontend.prototype, 'editors');
decorate(inject(MonacoToProtocolConverter), SourceFrontend.prototype, 'm2p');
decorate(inject(ProtocolToMonacoConverter), SourceFrontend.prototype, 'p2m');
decorate(inject(EditorPreferences), SourceFrontend.prototype, 'preferences');
decorate(inject(ILogger), SourceFrontend.prototype, 'logger');
decorate(named('monaco:MonacoTextModelService'), SourceFrontend.prototype, 'logger');

export default new ContainerModule((bind, _unbind, _isBound, rebind) => {
  // Named alias of the existing native service for the local proof runner.
  bind(Symbol.for('canvas.source.command-service.v1')).toService(CommandRegistry);
  bind(SourcePublication).toConstantValue(new SourcePublication());
  bind(PUBLICATION).toService(SourcePublication);
  bind(SourceWorkspaceSession).toDynamicValue(({ container }) => { const session = new SourceWorkspaceSession(container.get(SourcePublication)); new SourceBulkAdapter(session); return session; }).inSingletonScope();
  bind(Symbol.for('canvas.source.session-observer.v1')).toDynamicValue(({ container }) => sourceProofObserver(container.get(SourceWorkspaceSession)));
  bind(MonacoEditorModelFactory).toDynamicValue(({ container }) => ({
    scheme: 'file',
    createModel: async resource => {
      const session = container.get(SourceWorkspaceSession);
      await session.start();
      const args = [container.get(MonacoToProtocolConverter), container.get(ProtocolToMonacoConverter), container.getNamed(ILogger, 'monaco:MonacoTextModelService'), container.get(EditorPreferences)];
      if (!session.enabled || canonicalPath(resource.uri) === undefined) return new MonacoEditorModel(resource, ...args);
      const file = session.fileForUri(resource.uri);
      if (!file) throw new SourceProtocolError('Canonical file is absent from source', 'stale_source');
      const model = new SourceEditorModel(sourceResource(resource, session, file), ...args, session, file.id);
      await model.load();
      new SourceBinding(model, session, container.get(MessageService));
      return model;
    },
  }));
  rebind(MonacoEditorProvider).to(SourceEditorProvider).inSingletonScope();
  rebind(MonacoEditorCommandHandlers).to(SourceCommands).inSingletonScope();
  rebind(MonacoWorkspace).to(SourceWorkspace).inSingletonScope();
  rebind(MonacoBulkEditService).to(SourceBulkEditService).inSingletonScope();
  rebind(FileService).to(SourceFileService).inSingletonScope();
  rebind(FileSystemFrontendContribution).to(SourceFilesystemContribution).inSingletonScope();
  bind(SourceFrontend).toSelf().inSingletonScope();
  bind(FrontendApplicationContribution).toService(SourceFrontend);
  bind(CommandContribution).toService(SourceFrontend);
});
