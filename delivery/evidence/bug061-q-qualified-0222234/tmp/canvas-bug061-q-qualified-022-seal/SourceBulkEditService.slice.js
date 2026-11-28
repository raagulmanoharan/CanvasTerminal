class SourceBulkEditService extends MonacoBulkEditService {
  apply(input, options) {
    const edits = this.sourceSession.bulkAdapter.convert(input);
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