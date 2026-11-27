import type * as V1 from "/workspace/canvas-ide-integration/packages/contracts/src/index.ts";
import type * as V2 from "/workspace/canvas-ide-integration/packages/contracts/src/source-v2.ts";
import * as f from './common.js';

const typing: V2.SourceSubmissionV2 = f.client;
const guardedSemanticBatch: V2.SourceTransactionV2 = {
  ...f.trusted,
  operations: [f.edit, { kind: 'rename', fileId: f.fileB, expectedVersion: f.version, path: f.path }, f.setEol],
  preconditions: [{ fileId: f.fileA, expectedVersion: f.version }, { fileId: f.fileB, expectedVersion: f.version }],
};
const reconstructed: V2.SourceTransactionV2 = {
  schemaVersion: typing.schemaVersion, scope: typing.scope, operationId: typing.operationId,
  operations: typing.operations, preconditions: typing.preconditions, writerEpoch: 7, requestHash: f.hash,
};
const eolInverse: V2.SetEolV2 = { ...f.setEol, expectedVersion: f.version, expectedEolRevision: f.sourceId, eol: 'crlf' };
const operations: readonly V2.SourceOperationV2[] = [f.createText, f.createBinary, eolInverse,
  { kind: 'mode', fileId: f.fileA, expectedVersion: f.version, executable: true },
  { kind: 'delete', fileId: f.fileB, expectedVersion: f.version },
  { kind: 'replace_binary', fileId: f.fileB, expectedVersion: f.version, blob: f.hash },
];
const noBom: V2.ManifestFileV2 = { ...f.textManifest, utf8Bom: false, eol: 'lf' };
const emptyPage: V2.SourceCommitPageV2 = { ...f.page, afterSequence: 2, throughSequence: 2, commits: [] };
const wire: V2.SourceWireSubmissionV2 = { schemaVersion: 2, scope: f.scope, operationId: f.operationId,
  operations: [{ ...f.edit, update: f.encoded }, f.setEol, f.createText] };
const wireSnapshot: V2.SourceWireSnapshotV2 = { ...f.snapshot, update: f.encoded };
const wirePage: V2.SourceWireCommitPageV2 = { ...f.page, commits: [f.wireCommit] };
const ready: V2.ProjectionStatusV2 = { schemaVersion: 2, scope: f.scope, sourceRevision: f.revision, state: 'ready', acknowledgment: f.projection };
const pending: V2.ProjectionStatusV2 = { ...ready, state: 'pending', acknowledgment: null };
const historicalPending: V2.ProjectionStatusV2 = { ...ready, state: 'pending' };
const failed: V2.ProjectionStatusV2 = { ...pending, state: 'failed', error: f.error };
const acknowledged: Promise<V2.SourceResultV2<V2.ProjectionAcknowledgmentV2>> = f.acknowledger.acknowledge(f.projector, f.projection);
const saved: Promise<V2.SourceResultV2<V1.SavedAcknowledgment>> = f.source.append(f.member, guardedSemanticBatch);
const bootstrap: Promise<V2.SourceResultV2<V2.SourceSnapshotV2>> = f.source.snapshot(f.member, f.scope);
const replay: Promise<V2.SourceResultV2<V2.SourceCommitPageV2>> = f.source.commitsAfter(f.member, { schemaVersion: 2, scope: f.scope, afterSequence: 0 });
const feed: AsyncIterable<V2.SourceResultV2<V2.SourceCommitV2>> = f.source.subscribeCommits(f.member, f.scope);
const status: Promise<V2.SourceResultV2<V2.ProjectionStatusV2>> = f.source.projectionStatus(f.member, f.scope);
const published: Promise<V2.SourceResultV2<V2.CheckpointV2>> = f.source.checkpoint(f.member,
  { schemaVersion: 2, scope: f.scope, operationId: f.operationId, requestHash: f.hash, sourceRevision: f.sourceId });
const legacySaved: Promise<V1.Result<V1.SavedAcknowledgment>> = f.legacySource.append(f.member, f.legacyTransaction);
const legacyPublished: Promise<V1.Result<V1.Checkpoint>> = f.legacySource.checkpoint(f.member,
  { scope: f.scope, operationId: f.operationId, requestHash: f.hash, sourceRevision: f.sourceId });
function describeResult(result: V2.SourceResultV2<V2.SourceSnapshotV2>): V1.SourceRevision | V2.SourceErrorV2 {
  return result.ok ? result.value.revision : result.error;
}
