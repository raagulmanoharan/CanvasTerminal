import { URI } from '@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { cloneSourceDoc, getFileText, importUtf8, renderText, validateLogicalText, SourceProtocolError } from '@canvas/source-runtime';
import { ResourceTextEdit, ResourceFileEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { canonicalPath, logicalChanges } from '../common/positions.js';
import { SourceProviderEdits } from './provider-edits.js';

const unsupported = message => new SourceProtocolError(message, 'unsupported_writer');
export class SourceBulkAdapter {
  constructor(session) { this.session = session; this.providerEdits = new SourceProviderEdits(session); session.bulkAdapter = this; }
  convert(input) { return this.providerEdits.convert(input); }
  resources(edit) { return [edit.resource, edit.oldResource, edit.newResource].filter(Boolean); }
  containsCanonical(edits) { return this.session.enabled && edits.some(edit => this.resources(edit).some(uri => canonicalPath(uri) !== undefined)); }
  async textEdits(fileId, edits, expectedVersion) {
    const file = this.session.files.get(fileId);
    const uri = URI.file(`/workspace/repo/${file.path}`);
    return this.apply(edits.map(edit => new ResourceTextEdit(uri, edit)), {}, new Map([[fileId, expectedVersion]]));
  }
  async apply(input, options = {}, expectedVersions, partialStep = false) {
    const edits = this.convert(input);
    if (this.session.isVariant('partial-bulk') && !partialStep && edits.length > 1) {
      // Deliberately wrong: committed prefixes survive a later validation failure.
      let result; for (const edit of edits) result = await this.apply(this.providerEdits.transfer(edits, [edit]), options, expectedVersions, true);
      return result;
    }
    if (options.showPreview || edits.some(edit => edit.metadata?.needsConfirmation)) throw unsupported('Source preview/confirmation edits are unsupported');
    if (!edits.length) return { isApplied: true, ariaSummary: 'No source changes' };
    if (edits.some(edit => !this.resources(edit).length || this.resources(edit).some(uri => canonicalPath(uri) === undefined || canonicalPath(uri) === ''))) throw unsupported('Mixed source/resource batches are unsupported');
    this.session.assertWritable();
    await this.session.flush();
    const assertFresh = () => {
      // Native missing-context enforcement is enabled with the native harness hooks.
      this.providerEdits.assertFresh(edits, edits);
      for (const [id, version] of expectedVersions ?? []) if (this.session.files.get(id)?.version !== version) throw new SourceProtocolError('WorkspaceEdit source version is stale', 'stale_source');
      for (const edit of edits) if (ResourceTextEdit.is(edit) && edit.versionId !== undefined) {
        const binding = this.session.bindingForUri(edit.resource);
        if (!binding || binding.model.textEditorModel.getVersionId() !== edit.versionId) throw new SourceProtocolError('WorkspaceEdit model version is stale', 'stale_source');
      }
    };
    assertFresh();
    const initial = new Map(this.session.files);
    const paths = new Map([...initial.values()].map(file => [file.path, { ...file, original: true }]));
    const candidate = cloneSourceDoc(this.session.doc);
    const stagedOrigin = {}; let stagedUpdate;
    const capture = (update, origin) => { if (origin === stagedOrigin) stagedUpdate = update; };
    candidate.on('update', capture);
    const operations = []; const affected = new Set(); const edited = new Set();
    const textGroups = new Map(); const creates = new Map(); const existingEolIntents = new Set();
    try {
      for (const edit of edits) {
        if (ResourceTextEdit.is(edit)) {
          const path = canonicalPath(edit.resource); const file = paths.get(path);
          if (!file || file.encoding !== 'utf8') throw unsupported('Text edit targets a deleted or opaque source file');
          if (edit.textEdit.insertAsSnippet) throw unsupported('Snippet WorkspaceEdits are unsupported');
          if (edit.versionId !== undefined) {
            const binding = this.session.bindingForUri(edit.resource);
            if (!binding || binding.model.textEditorModel.getVersionId() !== edit.versionId) throw new SourceProtocolError('WorkspaceEdit model version is stale', 'stale_source');
          }
          if (typeof edit.textEdit.eol === 'number') {
            if (edit.textEdit.eol !== 0 && edit.textEdit.eol !== 1) throw unsupported('Unknown source EOL value');
            file.finalEol = edit.textEdit.eol === 1 ? 'crlf' : 'lf';
            if (file.original) existingEolIntents.add(file.id);
          }
          if (edit.textEdit.range && typeof edit.textEdit.text === 'string') {
            let group = textGroups.get(file.id); if (!group) textGroups.set(file.id, group = []);
            group.push({ range: edit.textEdit.range, text: edit.textEdit.text });
          }
          affected.add(file.id);
        } else if (ResourceFileEdit.is(edit)) {
          if (Object.entries(edit.options ?? {}).some(([key, value]) => key !== 'contents' && value !== undefined && value !== false)) throw unsupported('Only plain source file operations without overwrite/copy/recursive/ignore flags are supported');
          const oldPath = edit.oldResource && canonicalPath(edit.oldResource);
          const newPath = edit.newResource && canonicalPath(edit.newResource);
          if (oldPath && newPath) {
            const file = paths.get(oldPath);
            if (!file || paths.has(newPath)) throw new SourceProtocolError('Source rename target conflicts', 'path_conflict');
            paths.delete(oldPath); paths.set(newPath, file); file.path = newPath; affected.add(file.id);
            operations.push({ kind: 'rename', fileId: file.id, expectedVersion: initial.get(file.id).version, path: newPath });
          } else if (oldPath) {
            const file = paths.get(oldPath);
            if (!file || creates.has(file.id) || textGroups.has(file.id)) throw unsupported('Delete requires one existing unedited file in this batch');
            paths.delete(oldPath); affected.add(file.id);
            operations.push({ kind: 'delete', fileId: file.id, expectedVersion: file.version });
          } else if (newPath) {
            if (paths.has(newPath)) throw new SourceProtocolError('Source create path conflicts', 'path_conflict');
            const provided = edit.options?.contents ? await edit.options.contents : new Uint8Array();
            assertFresh();
            const contents = provided instanceof Uint8Array ? provided : provided?.buffer instanceof Uint8Array ? provided.buffer : undefined;
            if (!contents) throw unsupported('Streaming source create content is unsupported');
            const format = importUtf8(contents);
            const file = { id: `file-${crypto.randomUUID()}`, path: newPath, encoding: 'utf8', executable: false, ...format, original: false };
            creates.set(file.id, file); paths.set(newPath, file); affected.add(file.id);
          } else throw unsupported('Unknown structural edit');
        } else throw unsupported('Only text and plain file WorkspaceEdits are supported');
      }
      candidate.transact(() => {
        for (const [id, changes] of textGroups) {
          const fresh = creates.get(id);
          const type = fresh ? undefined : getFileText(candidate, id);
          let text = fresh ? fresh.text : type.toString();
          const normalized = logicalChanges(text, changes);
          for (const change of normalized) {
            text = text.slice(0, change.start) + change.text + text.slice(change.end);
            if (type) { type.delete(change.start, change.end - change.start); type.insert(change.start, change.text); }
          }
          validateLogicalText(text);
          if (fresh) fresh.text = text; else edited.add(id);
        }
      }, stagedOrigin);
      if (existingEolIntents.size && (existingEolIntents.size !== 1 || affected.size !== 1 || creates.size || operations.length || edited.size)) throw unsupported('Combined text/structural and EOL edits require separate explicit intents');
      for (const file of paths.values()) {
        if (creates.has(file.id)) {
          const format = { eol: file.finalEol ?? file.eol, utf8Bom: file.utf8Bom };
          assertFresh();
          const blob = await this.session.upload(renderText(file.text, format));
          operations.push({ kind: 'create', fileId: file.id, path: file.path, blob, encoding: 'utf8', eol: format.eol, executable: false });
        } else if (file.finalEol) {
          operations.push({ kind: 'set_eol', fileId: file.id, expectedVersion: file.version, expectedEolRevision: file.eolRevision, eol: file.finalEol });
        }
      }
      // State-vector diffs also contain historical DeleteSets, including server metadata.
      // The transaction event contains only this staged text intent; a no-op emits none.
      if (edited.size && stagedUpdate) operations.unshift({ kind: 'edit', fileIds: [...edited], update: stagedUpdate });
      if (!operations.length) return { isApplied: true, ariaSummary: 'No source changes' };
      if (operations.length === 1 && operations[0].kind === 'set_eol') {
        const guarded = this.providerEdits.context(edits) || expectedVersions || edits.some(edit => edit.versionId !== undefined);
        await this.session.history(operations[0].fileId).changeEol(operations[0].eol, guarded ? assertFresh : undefined);
        return { isApplied: true, ariaSummary: 'Committed source EOL conversion' };
      }
      if (operations.some(operation => operation.kind === 'set_eol')) throw unsupported('Combined text/structural and EOL edits require separate explicit intents');
      assertFresh();
      const preconditions = [...affected].filter(id => initial.has(id)).map(id => ({ fileId: id, expectedVersion: expectedVersions?.get(id) ?? this.providerEdits.expectedVersion(edits, id) ?? initial.get(id).version }));
      await this.session.semantic(operations, preconditions, [...affected]);
      return { isApplied: true, ariaSummary: `Committed ${affected.size} source files atomically` };
    } finally { candidate.off('update', capture); candidate.destroy(); }
  }
}
