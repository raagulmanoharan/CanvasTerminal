// @ts-nocheck
// Runtime validation is tested through the real patched plugin bridge.
// Canvas source publication adapter for Theia 1.77.0.
// The surrounding patched Theia files retain their EPL-2.0 / GPL-2.0 Classpath headers.
import { DocumentDataExt } from './document-data.js';
import { URI, Position } from './types-impl.js';
import * as Converter from './type-converters.js';

/** Validate on isolated mirrors before touching any public TextDocument. */
export function applyDocumentPublication(receiver, batch) {
  if (!batch || typeof batch.id !== 'string' || !Array.isArray(batch.events) || batch.events.length > 4096) throw new Error('Invalid document publication batch');
  const manager = receiver.editorsAndDocuments;
  const staged = new Map();
  const editorIds = new Set(manager.allEditors().map(editor => editor.id));
  for (const data of manager.allDocuments()) {
    const doc = data.document;
    staged.set(doc.uri.toString(), new DocumentDataExt(receiver.proxy, doc.uri, doc.getText().split(/\r\n|\n/), data.eol, doc.languageId, doc.version, doc.isDirty, data.encoding));
  }
  for (const event of batch.events) {
    if (!event || typeof event.kind !== 'string') throw new Error('Invalid document publication event');
    if (event.kind === 'lifecycle') {
      const delta = event.delta;
      if (!delta || typeof delta !== 'object') throw new Error('Invalid document lifecycle');
      for (const uri of delta.removedDocuments ?? []) staged.delete(URI.revive(uri).toString());
      for (const added of delta.addedDocuments ?? []) {
        const uri = URI.revive(added.uri);
        if (staged.has(uri.toString()) || !Array.isArray(added.lines) || !added.lines.every(line => typeof line === 'string') || !Number.isSafeInteger(added.versionId)) throw new Error('Invalid document addition');
        staged.set(uri.toString(), new DocumentDataExt(receiver.proxy, uri, added.lines, added.EOL, added.modeId, added.versionId, added.isDirty, added.encoding));
      }
      for (const id of delta.removedEditors ?? []) editorIds.delete(id);
      for (const added of delta.addedEditors ?? []) {
        if (editorIds.has(added.id) || typeof added.id !== 'string' || !staged.has(URI.revive(added.documentUri).toString()) || !Array.isArray(added.selections) || !Array.isArray(added.visibleRanges) || !added.options || typeof added.options !== 'object') throw new Error('Invalid editor in document publication');
        editorIds.add(added.id);
      }
      if (delta.newActiveEditor !== undefined && delta.newActiveEditor !== null && !editorIds.has(delta.newActiveEditor)) throw new Error('Invalid active editor in publication');
      continue;
    }
    const key = URI.revive(event.uri).toString();
    const data = staged.get(key);
    if (!data) throw new Error('Unknown document in publication');
    if (event.kind === 'encoding') {
      if (typeof event.encoding !== 'string' || !event.encoding) throw new Error('Invalid document encoding');
      data.acceptEncoding(event.encoding);
      continue;
    }
    if (event.kind === 'language') {
      if (typeof event.oldModeId !== 'string' || typeof event.newModeId !== 'string' || !event.newModeId) throw new Error('Invalid document language');
      data.acceptLanguageId(event.newModeId);
      continue;
    }
    if (typeof event.dirty !== 'boolean') throw new Error('Invalid document dirty state');
    if (event.kind === 'change') {
      const e = event.change;
      if (!e || !Array.isArray(e.changes) || !Number.isSafeInteger(e.versionId) || e.versionId <= data.document.version || !['\n', '\r\n'].includes(e.eol)) throw new Error('Invalid document publication version');
      const old = data.document.getText();
      for (const change of e.changes) {
        if (typeof change.text !== 'string' || !Number.isSafeInteger(change.rangeOffset) || !Number.isSafeInteger(change.rangeLength) || change.rangeOffset < 0 || change.rangeLength < 0 || change.rangeOffset + change.rangeLength > old.length) throw new Error('Invalid document publication range');
        const r = change.range;
        if (!r || ![r.startLineNumber, r.startColumn, r.endLineNumber, r.endColumn].every(value => Number.isSafeInteger(value) && value > 0) || r.startLineNumber > data.document.lineCount || r.endLineNumber > data.document.lineCount || r.startColumn > data.document.lineAt(r.startLineNumber - 1).text.length + 1 || r.endColumn > data.document.lineAt(r.endLineNumber - 1).text.length + 1) throw new Error('Invalid document publication position');
        const start = data.document.offsetAt(new Position(r.startLineNumber - 1, r.startColumn - 1));
        const end = data.document.offsetAt(new Position(r.endLineNumber - 1, r.endColumn - 1));
        if (end < start || change.rangeOffset !== start || change.rangeLength !== end - start) throw new Error('Inconsistent document publication offsets');
      }
      data.onEvents(e);
    } else if (event.kind === 'saved') {
      if (!Array.isArray(event.barrier) || !event.barrier.every(id => typeof id === 'string')) throw new Error('Invalid source save barrier');
    } else if (event.kind !== 'dirty') throw new Error('Unsupported document publication event');
    data.acceptIsDirty(event.dirty);
  }
  // Installation is synchronous; extension callbacks cannot run between documents.
  const notifications = [];
  for (const event of batch.events) {
    if (event.kind === 'lifecycle') {
      notifications.push(manager.installEditorsAndDocumentsDelta(event.delta));
      continue;
    }
    const data = manager.getDocument(URI.revive(event.uri).toString());
    if (event.kind === 'encoding') {
      data.acceptEncoding(event.encoding);
      notifications.push(() => receiver._onDidChangeDocument.fire({ document: data.document, reason: undefined, contentChanges: [] }));
      continue;
    }
    if (event.kind === 'language') {
      data.acceptLanguageId(event.newModeId);
      // Keep native close/open language notifications, after every mirror is installed.
      notifications.push(() => { receiver._onDidRemoveDocument.fire(data.document); receiver._onDidAddDocument.fire(data.document); });
      continue;
    }
    data.acceptIsDirty(event.dirty);
    if (event.kind === 'change') {
      data.onEvents(event.change);
      notifications.push(() => receiver._onDidChangeDocument.fire({
        document: data.document,
        reason: event.change.reason,
        contentChanges: event.change.changes.map(change => ({ range: Converter.toRange(change.range), rangeOffset: change.rangeOffset, rangeLength: change.rangeLength, text: change.text })),
      }));
    } else if (event.kind === 'dirty') {
      notifications.push(() => receiver._onDidChangeDocument.fire({ document: data.document, reason: undefined, contentChanges: [] }));
    } else if (event.kind === 'saved') {
      // An older completed barrier must not clear a newer dirty edit.
      notifications.push(() => receiver._onDidSaveTextDocument.fire(data.document));
    }
  }
  for (const notify of notifications) notify();
}
