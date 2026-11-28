// Exact method body from frozen c291 source; only enclosing export class is supplied.
export default class ExactSessionSetEol {
  async setEol(fileId, eol, guard, ownedIdCallback, beforeEnqueue) {
    this.assertWritable(fileId); await this.flush();
    const file = this.files.get(fileId);
    beforeEnqueue?.();
    const record = this.enqueue([{ kind: 'set_eol', fileId, expectedVersion: file.version, expectedEolRevision: guard ?? file.eolRevision, eol }]);
    ownedIdCallback?.(record.request.operationId);
    const receipt = await record.promise; await this.reconcile(); return receipt;
  }
}
