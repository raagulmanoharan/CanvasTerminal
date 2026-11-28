import URI from '@theia/core/lib/common/uri';
import * as Y from 'yjs';
import * as monaco from '@theia/monaco-editor-core';
import { renderText, SourceProtocolError } from '@canvas/source-runtime';
import { sourceResource, SourceEditorModel, SourceBinding } from './model.js';
import { lfPosition } from '../common/positions.js';

/** URI changes replace native models; stable FileId/Y.Text/history never changes. */
export class SourceLifecycle {
  constructor(session, models, editors, modelArgs, messages) {
    this.session = session; this.models = models; this.editors = editors; this.modelArgs = modelArgs; this.messages = messages;
    this.pins = new Map(); this.generations = new Map();
    session.lifecycle = this;
    session.prepareLifecycle = (before, after) => this.prepare(before, after);
  }
  async prepare(before, after) {
    if (this.session.draft) return;
    const changed = [...before].filter(([id, previous]) => after.get(id)?.path !== previous.path).map(([id, previous]) => ({ id, previous, next: after.get(id) }));
    if (!changed.length) return;
    const uris = changed.flatMap(plan => [plan.previous, plan.next].filter(Boolean).map(file => URI.fromFilePath(`/workspace/repo/${file.path}`).toString()));
    const reservation = this.models.canvasReserveModels(uris);
    try {
      // Existing factories finish against the old committed state. New opens wait.
      await reservation.ready();
      const plans = [];
      for (const plan of changed) {
        plan.bindings = [...(this.session.bindings.get(plan.id) ?? [])].filter(binding => !binding.disposed);
        // Closed views do not discard pending source work. Deletions still need
        // the install-time retention decision even without a native model.
        if (!plan.bindings.length && plan.next) continue;
        if (plan.next) {
          plan.uri = URI.fromFilePath(`/workspace/repo/${plan.next.path}`);
          const collision = this.models.get(plan.uri.toString());
          if (collision && !plan.bindings.some(binding => binding.model === collision)) {
            if (collision.dirty) throw new SourceProtocolError('A retained draft occupies the renamed path', 'stale_source');
            plan.collision = collision;
          }
        }
        plans.push(plan);
      }
      return selections => {
        // Release before queued editor reopen callbacks, after plugin mirrors settle.
        this.session.publication.afterSettled(() => reservation.release());
        try {
          for (const plan of plans) {
            if (plan.next) this.install(plan, selections);
            // applyCommit retires this receipt before installation. Read remaining work now:
            // preparation can overlap both the committing record and later local typing.
            else if (this.session.pending.some(record => record.fileIds.includes(plan.id))) this.session.publication.afterSettled(() => this.session.quarantine(new SourceProtocolError('A committed deletion affected a file with local pending work; draft retained', 'stale_source')));
            else this.remove(plan);
          }
        } catch (error) { reservation.release(); throw error; }
      };
    } catch (error) { reservation.release(); throw error; }
  }
  remove(plan) {
    this.generations.set(plan.id, (this.generations.get(plan.id) ?? 0) + 1);
    const models = new Set(plan.bindings.map(binding => binding.model));
    for (const widget of this.editors.all) if (models.has(widget.editor.document)) widget.dispose();
    for (const model of models) model.dispose();
    const pin = this.pins.get(plan.id);
    if (pin) {
      this.pins.delete(plan.id); pin.reference.dispose();
    }
    this.session.notify('model-deleted', { fileId: plan.id, path: plan.previous.path });
  }
  install(plan, selections) {
    const generation = (this.generations.get(plan.id) ?? 0) + 1; this.generations.set(plan.id, generation);
    const oldModels = new Set(plan.bindings.map(binding => binding.model));
    const widgets = this.editors.all.filter(widget => oldModels.has(widget.editor.document));
    const views = widgets.map(widget => ({ state: widget.editor.storeViewState(), selections: selections.get(widget.editor.document.binding)?.find(value => value.editor === widget.editor.getControl())?.selections ?? [], active: this.editors.currentEditor === widget }));
    // Dispose old wrappers before adopting any replacement under a recycled key.
    for (const widget of widgets) widget.dispose();
    for (const model of oldModels) model.dispose();
    plan.collision?.dispose();
    this.pins.get(plan.id)?.reference.dispose();
    const resource = sourceResource({ uri: plan.uri, dispose() {} }, this.session, plan.next);
    const replacement = new SourceEditorModel(resource, ...this.modelArgs, this.session, plan.id);
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(renderText(this.session.getText(plan.id).toString(), plan.next));
    replacement.initializePrepared(text);
    new SourceBinding(replacement, this.session, this.messages);
    const reference = this.models.canvasAdoptPrepared(plan.uri.toString(), replacement, callback => this.session.publication.deferNotification(callback));
    const pin = { reference, generation, path: plan.next.path }; this.pins.set(plan.id, pin);
    this.session.notify('model-renamed', { fileId: plan.id, path: plan.next.path, generation });
    this.session.publication.afterDetached(async () => {
      if (this.generations.get(plan.id) !== generation || this.session.files.get(plan.id)?.path !== plan.next.path) return;
      try {
        for (const view of views) {
          const widget = await this.editors.open(plan.uri, { mode: view.active ? 'activate' : 'reveal' });
          if (this.generations.get(plan.id) !== generation || this.session.files.get(plan.id)?.path !== plan.next.path) { widget.dispose(); return; }
          if (view.state) widget.editor.restoreViewState(view.state);
          const logical = this.session.getText(plan.id).toString();
          const restored = view.selections.map(selection => {
            const anchor = Y.createAbsolutePositionFromRelativePosition(selection.anchor, this.session.doc);
            const head = Y.createAbsolutePositionFromRelativePosition(selection.head, this.session.doc);
            if (!anchor || !head) return undefined;
            const a = lfPosition(logical, anchor.index), h = lfPosition(logical, head.index);
            return new monaco.Selection(a.lineNumber, a.column, h.lineNumber, h.column);
          }).filter(Boolean);
          if (restored.length) widget.editor.getControl().setSelections(restored);
        }
        if (this.pins.get(plan.id) === pin && views.length) { this.pins.delete(plan.id); reference.dispose(); }
      } catch (error) {
        // Keep a counted reference and the FileId history if reopening the view fails.
        if (this.generations.get(plan.id) !== generation || this.session.files.get(plan.id)?.path !== plan.next.path) return;
        this.messages.error(`Source rename committed; reopening the view failed: ${error.message}`);
        this.session.notify('rename-view-failed', { fileId: plan.id, generation });
      }
    });
  }
}
