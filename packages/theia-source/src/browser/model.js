import * as Y from 'yjs';
import * as monaco from '@theia/monaco-editor-core';
import { MonacoEditorModel } from '@theia/monaco/lib/browser/monaco-editor-model';
import { Emitter } from '@theia/core/lib/common/event';
import { SourceProtocolError, renderText, normalizeInsertedText } from '@canvas/source-runtime';
import { lfOffset, lfPosition, logicalChanges, contiguousChange, canonicalPath } from '../common/positions.js';

export function sourceResource(resource, session, file) {
  const readOnlyEmitter = new Emitter();
  return {
    uri: resource.uri,
    encoding: 'utf8',
    get version() { return session.files.get(file.id)?.version; },
    get readOnly() { return Boolean(session.failure || session.draft || !session.files.has(file.id) || file.encoding !== 'utf8' || !['owner', 'editor'].includes(session.context?.role)); },
    onDidChangeReadOnly: readOnlyEmitter.event,
    notifyReadOnly() { const value = this.readOnly; if (value !== this.lastReadOnly) { this.lastReadOnly = value; session.publication.deferNotification(() => readOnlyEmitter.fire(value)); } },
    async readContents() {
      const current = session.files.get(file.id);
      if (!current) throw new SourceProtocolError('Source file was deleted', 'stale_source');
      if (current.encoding !== 'utf8') throw new SourceProtocolError('Opaque source is byte-preserved and read-only', 'unsupported_writer');
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(renderText(session.getText(file.id).toString(), current));
    },
    async saveContents() { throw new SourceProtocolError('Whole-resource save is unsupported', 'unsupported_writer'); },
    dispose() { readOnlyEmitter.dispose(); resource.dispose(); },
  };
}

export class SourceEditorModel extends MonacoEditorModel {
  constructor(resource, m2p, p2m, logger, preferences, session, fileId) {
    super(resource, m2p, p2m, logger, preferences);
    this.session = session; this.fileId = fileId;
    this.canvasSourceReferenceSafety = true;
  }
  initialize(value) { if (!this.model && !this.isDisposed()) super.initialize(value); }
  initializePrepared(value) { this.initialize(value); }
  fireDidChangeContent(event) {
    if (!this.binding) return super.fireDidChangeContent(event);
    if (!this.binding.applying && !this.session.publication.depth) {
      try { this.binding.localChange(event); }
      catch (error) { this.session.quarantine(error); this.binding.report(error); }
    }
    this.setDirty(this.session.dirty(this.fileId));
    this.onDidChangeContentEmitter.fire(this.asContentChangedEvent(event));
  }
  setDirty(value) {
    if (!this.session?.publication.depth) return super.setDirty(value);
    if (this._dirty === value) return;
    this._dirty = value;
    if (!value) this.bufferSavedVersionId = this.model.getAlternativeVersionId();
    this.session.publication.deferNotification(() => this.onDirtyChangedEmitter.fire(undefined));
  }
  async save(options) {
    if (!this.binding) throw new Error('Source model is not bound');
    try {
      if (this.session.isVariant('premature-save')) {
        // Deliberately wrong: native saved notification before durable receipt.
        this.binding.lastSaveBarrier = this.session.pending.filter(record => record.fileIds.includes(this.fileId)).map(record => record.request.operationId);
        this.setDirty(false); this.fireDidSaveModel(); await this.session.publication.settled(); return;
      }
      // Each save has its own barrier. New typing does not cancel an older durable receipt.
      await this.session.flush();
      const token = this.cancelSave();
      await this.fireWillSaveModel(token, options);
      if (token.isCancellationRequested) throw new SourceProtocolError('Source save participant cancelled', 'stale_source');
      const ids = await this.session.barrier(this.fileId);
      this.binding.lastSaveBarrier = ids;
      this.binding.refreshDirty();
      this.fireDidSaveModel();
      await this.session.publication.settled();
    } catch (error) {
      this.binding.report(error);
      throw error;
    }
  }
  async doSync() { await this.session.reconcile(); }
  doSave(_token, _overwriteEncoding, options) { return this.save(options); }
  undo() { return this.binding.history.perform('undo'); }
  redo() { return this.binding.history.perform('redo'); }
  revert() { throw new SourceProtocolError('Canonical revert needs a reviewed source edit', 'unsupported_writer'); }
  applySnapshot() { throw new SourceProtocolError('Canonical snapshot replacement is unsupported', 'unsupported_writer'); }
  setEncoding() { throw new SourceProtocolError('Canonical encoding conversion is unsupported', 'unsupported_writer'); }
}

export class SourceBinding {
  constructor(model, session, messages) {
    this.model = model; this.session = session; this.fileId = model.fileId; this.messages = messages;
    this.logical = session.getText(this.fileId).toString(); this.applying = false; this.disposed = false;
    this.lastSaveBarrier = []; this.attachment = session.attach(this);
    model.binding = this;
    model.textEditorModel.canvasSourceAdapter = {
      get applying() { return model.binding.applying; },
      history: direction => this.history.perform(direction).catch(error => this.report(error)),
      beginFormat: provider => this.beginFormat(provider),
      formatResponse: (token, edits) => this.formatResponse(token, edits),
      reportFormat: error => this.report(error),
      beforeWidgetInit: () => this.beforeWidgetInit(),
      applyFormat: (edits, token) => this.applyFormat(edits, token),
      beginWorkspaceEdit: () => session.bulkAdapter.providerEdits.begin(this),
      guardWorkspaceEdit: (capture, result) => session.bulkAdapter.providerEdits.wrapWorkspaceEdit(capture, result),
      guardCodeAction: (item, capture) => session.bulkAdapter.providerEdits.bindCodeAction(item, capture),
    };
    const file = session.files.get(this.fileId);
    this.applying = true;
    try { model.textEditorModel.setEOL(file.eol === 'crlf' ? 1 : 0); }
    finally { this.applying = false; }
    this.disposal = model.onWillDispose(() => { this.disposed = true; this.attachment.dispose(); });
    this.refreshDirty();
  }
  report(error) {
    // MessageService resolves when a notification is dismissed; rejection must not wait for it.
    this.messages?.error(error?.message ?? String(error));
    this.session.notify('writer-rejected', { code: error?.code ?? 'unsupported_writer', fileId: this.fileId });
  }
  async beforeWidgetInit() {
    const native = this.model.textEditorModel;
    this.assertCurrentWidgetModel(native);
    await this.session.proofControls.reached('widget-before-init', { fileId: this.fileId, requestedUri: this.model.uri, modelId: native.id, modelVersion: native.getVersionId(), sourceRevision: this.session.revision, generation: this.session.lifecycle?.generations.get(this.fileId) ?? 0, stage: 'MonacoEditor.init-before-second-model-reference' });
    this.assertCurrentWidgetModel(native);
    return acquired => this.assertCurrentWidgetModel(native, acquired);
  }
  assertCurrentWidgetModel(native, acquired = this.model) {
    const file = this.session.files.get(this.fileId);
    if (this.disposed || native.isDisposed() || acquired !== this.model || !file || file.path !== canonicalPath(this.model.uri)) {
      const error = new SourceProtocolError('The requested source file was renamed, deleted or replaced while opening; open its current path', 'stale_source');
      this.report(error); throw error;
    }
  }
  localChange(event) {
    if (event.isEolChange) throw new SourceProtocolError('Use the explicit source EOL command', 'unsupported_writer');
    let edits = logicalChanges(this.logical, event.changes);
    if (this.session.isVariant('wrong-crlf-offset')) edits = event.changes.map(change => ({ start: change.rangeOffset, end: change.rangeOffset + change.rangeLength, text: normalizeInsertedText(change.text) })).sort((a, b) => b.start - a.start);
    if (this.session.isVariant('whole-file-overwrite')) edits = [{ start: 0, end: this.session.getText(this.fileId).length, text: normalizeInsertedText(this.model.textEditorModel.getValue()) }];
    this.session.localText(this.fileId, edits);
    this.logical = this.session.getText(this.fileId).toString();
  }
  selectionState() {
    const type = this.session.getText(this.fileId);
    return monaco.editor.getEditors().filter(editor => editor.getModel() === this.model.textEditorModel).map(editor => ({ editor, selections: (editor.getSelections() ?? []).map(selection => ({
      anchor: Y.createRelativePositionFromTypeIndex(type, lfOffset(this.logical, selection.selectionStartLineNumber, selection.selectionStartColumn)),
      head: Y.createRelativePositionFromTypeIndex(type, lfOffset(this.logical, selection.positionLineNumber, selection.positionColumn)),
    })) }));
  }
  install(capturedSelections) {
    if (this.session.draft) { this.refreshDirty(); return; }
    const file = this.session.files.get(this.fileId);
    if (!file) { this.model.resource.notifyReadOnly(); this.refreshDirty(); return; }
    const selections = capturedSelections ?? [];
    const logical = this.session.getText(this.fileId).toString();
    this.applying = true;
    try {
      if (logical !== this.logical) this.model.textEditorModel.applyEdits([contiguousChange(this.logical, logical)]);
      this.logical = logical;
      this.model.textEditorModel.setEOL(file.eol === 'crlf' ? 1 : 0);
      this.model.resourceVersion = file.version;
      this.refreshDirty();
      // TextModel content is installed before its deferred view projections update.
      // Native cursor/property reads must wait for every model's content release.
      this.session.publication.deferNotification(() => {
        if (this.disposed || this.model.textEditorModel.isDisposed()) return;
        const current = this.session.getText(this.fileId).toString();
        for (const { editor, selections: saved } of selections) {
          if (editor.getModel() !== this.model.textEditorModel) continue;
          const restored = saved.map(value => {
            const anchor = Y.createAbsolutePositionFromRelativePosition(value.anchor, this.session.doc);
            const head = Y.createAbsolutePositionFromRelativePosition(value.head, this.session.doc);
            if (!anchor || !head) return undefined;
            const a = lfPosition(current, anchor.index), h = lfPosition(current, head.index);
            return new monaco.Selection(a.lineNumber, a.column, h.lineNumber, h.column);
          }).filter(Boolean);
          if (restored.length) editor.setSelections(restored);
        }
      });
    } finally { this.applying = false; }
  }
  refreshDirty() { this.model.setDirty(this.session.dirty(this.fileId)); this.model.resource.notifyReadOnly(); }
  beginFormat(provider) {
    const id = provider.extensionId?.value ?? provider.extensionId?.id;
    if (id !== 'vscode.typescript-language-features') throw new SourceProtocolError('Only the curated TypeScript formatter is supported', 'unsupported_writer');
    const file = this.session.files.get(this.fileId);
    this.session.assertWritable(this.fileId);
    const token = { id: `format-${crypto.randomUUID()}`, fileId: this.fileId, fileVersion: file.version, modelVersion: this.model.textEditorModel.getVersionId(), provider: id };
    this.session.notify('formatter-request', token);
    return token;
  }
  async formatResponse(token, edits) {
    if (!token) return;
    this.session.notify('formatter-response', { ...token, edits: edits?.length ?? 0 });
    await this.session.proofControls.reached('formatter-response', { ...token, edits });
  }
  async applyFormat(edits, token) {
    if (this.model.textEditorModel.getVersionId() !== token.modelVersion) throw new SourceProtocolError('Formatter result used a stale model', 'stale_source');
    await this.session.bulkAdapter.textEdits(this.fileId, edits, token.fileVersion);
    this.session.notify('formatter-committed', { fileId: this.fileId, provider: token.provider });
  }
}
