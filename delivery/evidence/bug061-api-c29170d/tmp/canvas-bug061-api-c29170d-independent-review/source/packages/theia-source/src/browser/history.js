import * as Y from 'yjs';
import { SourceProtocolError } from '@canvas/source-runtime';

export class FileHistory {
  constructor(session, fileId) {
    this.session = session; this.fileId = fileId;
    this.undo = []; this.redo = []; this.owned = new Set(); this.busy = false;
    this.lineage = session.files.get(fileId)?.eolRevision;
    this.manager = new Y.UndoManager(session.getText(fileId), { trackedOrigins: new Set([session.localOrigin]), captureTimeout: 0 });
    this.manager.on('stack-item-added', event => {
      if (!this.dispatching && event.type === 'undo') {
        this.undo.push({ kind: 'text', item: event.stackItem }); this.redo = [];
      }
    });
  }
  describe() { return { undo: this.undo.map(entry => ({ kind: entry.kind, reason: entry.reason, before: entry.before, after: entry.after, guard: entry.guard, beforeLineage: entry.beforeLineage, afterLineage: entry.afterLineage })), redo: this.redo.map(entry => ({ kind: entry.kind, guard: entry.guard })), lineage: this.lineage, busy: this.busy }; }
  barrier(reason) { this.manager.stopCapturing(); this.undo.push({ kind: 'barrier', reason }); this.redo = []; }
  observeCommit(receipt, before, after) {
    if (before?.eolRevision !== after?.eolRevision && after && !this.owned.has(receipt.operationId)) this.lineage = after.eolRevision;
  }
  async changeEol(eol, checkFreshness) {
    if (this.busy) throw new SourceProtocolError('An undo/format action is pending', 'unsupported_writer');
    this.busy = true; this.manager.stopCapturing();
    try {
      await this.session.flush();
      checkFreshness?.();
      const file = this.session.files.get(this.fileId);
      this.session.assertWritable(this.fileId);
      const entry = { kind: 'eol', before: file.eol, after: eol, beforeLineage: this.lineage, guard: file.eolRevision, pending: true };
      let installed = false;
      const installHistory = () => { this.undo.push(entry); this.redo = []; installed = true; };
      if (!checkFreshness) installHistory();
      try {
        const beforeEnqueue = checkFreshness ? () => { checkFreshness(); installHistory(); } : undefined;
        const receipt = await this.session.setEol(this.fileId, eol, file.eolRevision, id => this.owned.add(id), beforeEnqueue);
        await this.session.proofControls?.reached('eol-receipt', { fileId: this.fileId, action: 'change', receipt });
        entry.afterLineage = receipt.revision.id; entry.guard = receipt.revision.id; entry.pending = false;
        // Replay may have installed a later peer EOL before this await resumes.
        if (this.session.files.get(this.fileId)?.eolRevision === receipt.revision.id) this.lineage = entry.afterLineage;
      } catch (error) {
        // Never represent a rejected intent as an undoable successful conversion.
        if (installed) { entry.kind = 'barrier'; entry.reason = 'Rejected EOL intent retained; review source before continuing'; }
        throw error;
      }
    } finally { this.busy = false; }
  }
  async perform(direction) {
    if (this.busy) throw new SourceProtocolError('A history action is pending', 'unsupported_writer');
    const from = direction === 'undo' ? this.undo : this.redo;
    const to = direction === 'undo' ? this.redo : this.undo;
    const entry = from.at(-1);
    if (!entry) return;
    if (entry.kind === 'barrier') throw new SourceProtocolError(entry.reason, 'unsupported_writer');
    this.busy = true; this.manager.stopCapturing();
    try {
      await this.session.flush(); this.session.assertWritable(this.fileId);
      if (from !== (direction === 'undo' ? this.undo : this.redo) || from.at(-1) !== entry) throw new SourceProtocolError('Local history changed while waiting; retry the intended action', 'stale_source');
      const insertionIndex = to.length;
      const finish = () => {
        const index = from.indexOf(entry);
        if (index < 0) throw new Error('Operated history entry disappeared');
        from.splice(index, 1);
        // A later local edit may invalidate redo. Never resurrect that old array.
        if (to === (direction === 'undo' ? this.redo : this.undo)) to.splice(Math.min(insertionIndex, to.length), 0, entry);
      };
      if (entry.kind === 'eol') {
        const expectedLineage = direction === 'undo' ? entry.afterLineage : entry.beforeLineage;
        if (this.lineage !== expectedLineage) throw new SourceProtocolError('A peer EOL operation blocks this history action', 'stale_source');
        const receipt = await this.session.setEol(this.fileId, direction === 'undo' ? entry.before : entry.after, entry.guard, id => this.owned.add(id));
        await this.session.proofControls?.reached('eol-receipt', { fileId: this.fileId, action: direction, receipt });
        const stillOwnHead = this.session.files.get(this.fileId)?.eolRevision === receipt.revision.id;
        if (stillOwnHead) this.lineage = direction === 'undo' ? entry.beforeLineage : entry.afterLineage;
        entry.guard = receipt.revision.id;
        finish();
        // Only a proved local inverse/redo may advance an adjacent guard.
        const nextUndo = [...this.undo].reverse().find(value => value.kind === 'eol' || value.kind === 'barrier');
        const nextRedo = [...this.redo].reverse().find(value => value.kind === 'eol' || value.kind === 'barrier');
        if (stillOwnHead && nextUndo?.kind === 'eol' && nextUndo.afterLineage === this.lineage) nextUndo.guard = receipt.revision.id;
        if (stillOwnHead && nextRedo?.kind === 'eol' && nextRedo.beforeLineage === this.lineage) nextRedo.guard = receipt.revision.id;
      } else {
        const bindings = [...(this.session.bindings.get(this.fileId) ?? [])];
        const selections = new Map(bindings.map(binding => [binding, binding.selectionState()]));
        this.dispatching = true;
        let update;
        try { update = this.session.capture([this.fileId], this.manager, () => this.manager[direction]()); }
        finally { this.dispatching = false; }
        const record = this.session.enqueue([{ kind: 'edit', fileIds: [this.fileId], update }]);
        this.session.publication.install(`local-history:${record.request.operationId}`, bindings.map(binding => binding.model.textEditorModel), () => bindings.forEach(binding => binding.install(selections.get(binding))));
        await record.promise;
        // Dispatcher position changes only after the exact durable receipt.
        finish();
      }
    } finally { this.busy = false; }
  }
  dispose() { this.manager.destroy(); }
}
