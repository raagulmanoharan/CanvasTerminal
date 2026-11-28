import type {
  AuthorizedContext, Checkpoint, CheckpointRequest, ExecutionRevisionId,
  FileId, FileVersion, Id, OperationId, RelativePath, SavedAcknowledgment,
  Scope, Sha256, SourceOperation, SourceRevision, SourceRevisionId,
  SourceTransaction,
} from '../src/index.js';
import type {
  AuthorizedProjectorContextV2, CheckpointRequestV2, CheckpointV2,
  CollaborativeSourceV2, ExactFilePreconditionsV2, ManifestFileV2,
  ProjectionAcknowledgmentV2, ProjectionAcknowledgerV2, ProjectionStatusV2,
  SetEolV2, SourceCommitPageV2, SourceCommitV2, SourceCreateV2,
  SourceErrorCodeV2, SourceOperationV2, SourceResultV2, SourceSnapshotV2, SourceSubmissionV2,
  SourceTransactionV2, SourceUpdateBase64V2, SourceWireCommitPageV2,
  SourceWireCommitV2, SourceWireSnapshotV2, SourceWireSubmissionV2,
} from '../src/source-v2.js';

declare const member: AuthorizedContext;
declare const scope: Scope;
declare const file: FileId;
declare const otherFile: FileId;
declare const version: FileVersion;
declare const operationId: OperationId;
declare const hash: Sha256;
declare const path: RelativePath;
declare const revision: SourceRevision;
declare const eolRevision: SourceRevisionId;
declare const executionRevision: ExecutionRevisionId;
declare const saved: SavedAcknowledgment;
declare const source: CollaborativeSourceV2;
declare const projector: ProjectionAcknowledgerV2;
declare const projectorContext: AuthorizedProjectorContextV2;
declare const projectorId: Id<'source-projector'>;
declare const encodedUpdate: SourceUpdateBase64V2;
declare const update: Uint8Array;
declare const currentVersion: FileVersion;
declare const localConversionRevision: SourceRevisionId;

// Ordinary typing has no exact-version precondition, so concurrent text can merge.
const typing: SourceSubmissionV2 = {
  schemaVersion: 2, scope, operationId,
  operations: [{ kind: 'edit', fileIds: [file], update }],
};
const trusted: SourceTransactionV2 = {
  schemaVersion: 2, scope, operationId, writerEpoch: 4, requestHash: hash,
  operations: typing.operations,
};
source.append(member, trusted);
// Semantic edits can guard both affected existing files in the same transaction.
const preconditions: ExactFilePreconditionsV2 = [
  { fileId: file, expectedVersion: version },
  { fileId: otherFile, expectedVersion: version },
];
const semantic: SourceTransactionV2 = {
  ...trusted, preconditions,
  operations: [{ kind: 'edit', fileIds: [file, otherFile], update }],
};
source.append(member, semantic);

const textCreate: SourceCreateV2 = {
  kind: 'create', fileId: file, path, blob: hash,
  encoding: 'utf8', eol: 'crlf', executable: false,
};
const binaryCreate: SourceCreateV2 = {
  kind: 'create', fileId: otherFile, path, blob: hash,
  encoding: 'binary', executable: true,
};
const conversion: SetEolV2 = {
  kind: 'set_eol', fileId: file, expectedVersion: version,
  expectedEolRevision: eolRevision, eol: 'lf',
};
// These are separate supported operation shapes, not one ordered runtime batch.
const operationVariants: readonly SourceOperationV2[] = [
  textCreate, binaryCreate,
  { kind: 'rename', fileId: file, expectedVersion: version, path },
  { kind: 'delete', fileId: otherFile, expectedVersion: version },
  { kind: 'mode', fileId: file, expectedVersion: version, executable: true },
  { kind: 'replace_binary', fileId: otherFile, expectedVersion: version, blob: hash },
  conversion,
];
// A semantic text change and its explicit EOL intent share one commit boundary.
const atomicBatch: SourceTransactionV2 = {
  ...trusted, preconditions,
  operations: [
    { kind: 'edit', fileIds: [file, otherFile], update },
    conversion,
  ],
};
source.append(member, atomicBatch);

// Reusing the local conversion's committed revision with a fresh file version expresses
// EOL undo after peer typing; a later peer EOL operation fails at the server.
const inverseConversion: SetEolV2 = {
  ...conversion, eol: 'crlf', expectedVersion: currentVersion,
  expectedEolRevision: localConversionRevision,
};
source.append(member, { ...trusted, operations: [inverseConversion] });

// Client fields cannot smuggle trusted authority state, including through variables.
// @ts-expect-error A browser submission has no trusted writer fence or request hash.
source.append(member, typing);
// @ts-expect-error A trusted transaction cannot be substituted for the untrusted DTO.
const transactionAsSubmission: SourceSubmissionV2 = trusted;
// @ts-expect-error Wire submissions cannot supply the server-owned writer epoch.
const suppliedFence: SourceSubmissionV2 = { ...typing, writerEpoch: 4 };
// @ts-expect-error Wire submissions cannot supply the server-computed request hash.
const suppliedHash: SourceSubmissionV2 = { ...typing, requestHash: hash };
// @ts-expect-error Protocol v1 is not a source-v2 envelope.
const wrongSchema: SourceSubmissionV2 = { ...typing, schemaVersion: 1 };
// @ts-expect-error Atomic mutation batches must contain an operation.
const emptyBatch: SourceSubmissionV2 = { ...typing, operations: [] };
// @ts-expect-error A supplied precondition set must be nonempty; typing omits it.
const emptyPreconditions: SourceTransactionV2 = { ...trusted, preconditions: [] };
// @ts-expect-error Semantic file guards require branded file versions.
const unversionedGuard: SourceTransactionV2 = { ...trusted, preconditions: [{ fileId: file, expectedVersion: 3 }] };

// Editable create requires explicit EOL; binary metadata cannot masquerade as text.
// @ts-expect-error Editable text creation must declare its format policy.
const undeclaredEol: SourceCreateV2 = { kind: 'create', fileId: file, path, blob: hash, encoding: 'utf8', executable: false };
// @ts-expect-error A binary create cannot carry an editable text format.
const binaryEol: SourceCreateV2 = { ...binaryCreate, eol: 'lf' };
// @ts-expect-error BOM is derived from admitted blob bytes, not chosen by a create caller.
const callerBom: SourceCreateV2 = { ...textCreate, utf8Bom: true };
const textWithCallerBom = { ...textCreate, utf8Bom: true };
const binaryWithCallerBom = { ...binaryCreate, utf8Bom: false };
// @ts-expect-error Existing text objects cannot bypass server-derived BOM through structural assignment.
const structuralTextBom: SourceCreateV2 = textWithCallerBom;
// @ts-expect-error Binary creation also forbids a caller-supplied BOM policy.
const structuralBinaryBom: SourceCreateV2 = binaryWithCallerBom;
// @ts-expect-error Lone-CR is outside the editable format envelope.
const unsupportedEol: SetEolV2 = { ...conversion, eol: 'cr' };
// @ts-expect-error A conversion needs an exact formatting-intent revision guard.
const unguardedEol: SetEolV2 = { kind: 'set_eol', fileId: file, expectedVersion: version, eol: 'lf' };
// @ts-expect-error Execution identities are not source formatting revisions.
const wrongRevisionKind: SetEolV2 = { ...conversion, expectedEolRevision: executionRevision };

const textFile: ManifestFileV2 = {
  id: file, path, version, blob: hash, bytes: 14, executable: false,
  encoding: 'utf8', eol: 'crlf', eolRevision, utf8Bom: true,
};
const binaryFile: ManifestFileV2 = {
  id: otherFile, path, version, blob: hash, bytes: 11,
  executable: false, encoding: 'binary',
};
// @ts-expect-error An editable manifest must retain BOM policy, including empty files.
const missingBom: ManifestFileV2 = { id: file, path, version, blob: hash, bytes: 0, executable: false, encoding: 'utf8', eol: 'lf', eolRevision };
// @ts-expect-error The format revision must survive snapshots and replay.
const missingFormatRevision: ManifestFileV2 = { id: file, path, version, blob: hash, bytes: 0, executable: false, encoding: 'utf8', eol: 'lf', utf8Bom: false };
// @ts-expect-error Opaque bytes have no editable BOM policy.
const binaryBom: ManifestFileV2 = { ...binaryFile, utf8Bom: false };
// @ts-expect-error Opaque bytes have no editable formatting revision.
const binaryFormatRevision: ManifestFileV2 = { ...binaryFile, eolRevision };

const snapshot: SourceSnapshotV2 = {
  schemaVersion: 2, scope, revision, update,
  files: [textFile, binaryFile], manifestHash: hash,
};
const commit: SourceCommitV2 = {
  schemaVersion: 2, receipt: saved, update,
  files: snapshot.files, manifestHash: hash,
};
const page: SourceCommitPageV2 = {
  schemaVersion: 2, scope, afterSequence: 0, throughSequence: 1,
  headRevision: revision, commits: [commit],
};
source.snapshot(member, scope);
source.commitsAfter(member, { schemaVersion: 2, scope, afterSequence: page.throughSequence });
const subscription: AsyncIterable<SourceResultV2<SourceCommitV2>> = source.subscribeCommits(member, scope);
// @ts-expect-error Projection progress cannot stand in for a committed source receipt.
const notCommitted: SourceCommitV2 = { ...commit, receipt: { operationId, revision, durability: 'projected' } };
// @ts-expect-error Serialized text is not decoded collaborative update bytes.
const serializedUpdate: SourceSnapshotV2 = { ...snapshot, update: 'base64-data' };
// @ts-expect-error Replay pages expose their observed head, not just a possibly truncated tail.
const ambiguousPage: SourceCommitPageV2 = { schemaVersion: 2, scope, afterSequence: 0, throughSequence: 1, commits: [commit] };
// @ts-expect-error A full source snapshot is not an individual committed operation.
const snapshotAsCommit: SourceCommitV2 = snapshot;

const wireSubmission: SourceWireSubmissionV2 = {
  ...typing, operations: [{ kind: 'edit', fileIds: [file], update: encodedUpdate }],
};
const wireSnapshot: SourceWireSnapshotV2 = { ...snapshot, update: encodedUpdate };
const wireCommit: SourceWireCommitV2 = { ...commit, update: encodedUpdate };
const wirePage: SourceWireCommitPageV2 = { ...page, commits: [wireCommit] };
// @ts-expect-error A wire update must be decoded before becoming application input.
const wireAsApplication: SourceSubmissionV2 = wireSubmission;
// @ts-expect-error Uint8Array JSON serialization is not the declared base64 protocol.
const applicationAsWire: SourceWireSubmissionV2 = typing;
// @ts-expect-error Snapshots must encode collaborative bytes before JSON transport.
const rawWireSnapshot: SourceWireSnapshotV2 = { ...wireSnapshot, update: new Uint8Array() };
// @ts-expect-error Commit notifications use the same encoded update representation.
const rawWireCommit: SourceWireCommitV2 = { ...wireCommit, update: new Uint8Array() };
// @ts-expect-error Every replay page item uses the wire commit shape.
const mixedWirePage: SourceWireCommitPageV2 = { ...wirePage, commits: [commit] };
// @ts-expect-error An arbitrary string has not passed the canonical base64 validator.
const unvalidatedBase64: SourceWireCommitV2 = { ...wireCommit, update: '%%%not-base64%%%' };

const acknowledgment: ProjectionAcknowledgmentV2 = {
  schemaVersion: 2, scope, revision, manifestHash: hash, state: 'projected',
};
const ready: ProjectionStatusV2 = {
  schemaVersion: 2, scope, sourceRevision: revision, state: 'ready', acknowledgment,
};
const pending: ProjectionStatusV2 = { ...ready, state: 'pending', acknowledgment: null };
const failed: ProjectionStatusV2 = {
  ...ready, state: 'failed', acknowledgment: null,
  error: { code: 'storage_unavailable', retryable: true, message: 'Projection storage unavailable' },
};
source.projectionStatus(member, scope);
projector.acknowledge(projectorContext, acknowledgment);
// @ts-expect-error Ready requires an actual completed projection acknowledgment.
const emptyReady: ProjectionStatusV2 = { ...ready, acknowledgment: null };
// @ts-expect-error Failure retains an explicit bounded error.
const unexplainedFailure: ProjectionStatusV2 = { ...pending, state: 'failed' };
// @ts-expect-error User membership, including owner role, is not internal projector authority.
projector.acknowledge(member, acknowledgment);
// @ts-expect-error A source saved receipt is not a projector's completion observation.
projector.acknowledge(projectorContext, saved);
// @ts-expect-error Public source consumers cannot submit projection acknowledgments.
source.acknowledge(member, acknowledgment);
// @ts-expect-error An untrusted structural object cannot construct the internal service brand.
const forgedProjector: AuthorizedProjectorContextV2 = { projectorId, scope, capability: 'acknowledge_projection' };

const unavailable: SourceResultV2<SavedAcknowledgment> = {
  ok: false, error: { code: 'storage_unavailable', retryable: true, message: 'No receipt available' },
};
const stale: SourceErrorCodeV2 = 'stale_source';
const invalid: SourceErrorCodeV2 = 'invalid_source_update';
// @ts-expect-error A failed result never exposes a successful saved receipt.
const failedWithReceipt: SourceResultV2<SavedAcknowledgment> = { ...unavailable, value: saved };
// @ts-expect-error Provider failures belong to the unchanged provider boundary.
const providerError: SourceErrorCodeV2 = 'provider_unavailable';
// @ts-expect-error Source file-version conflicts are not patch-review states.
const reviewError: SourceErrorCodeV2 = 'stale_review';

declare const legacyOperation: SourceOperation;
declare const legacyTransaction: SourceTransaction;
declare const legacyCheckpoint: Checkpoint;
declare const legacyCheckpointRequest: CheckpointRequest;
// Frozen v1 remains usable under its original API; it is not silently upgraded.
const preservedLegacy: SourceTransaction = legacyTransaction;
const checkpointRequest: CheckpointRequestV2 = { ...legacyCheckpointRequest, schemaVersion: 2 };
const checkpoint: CheckpointV2 = { ...legacyCheckpoint, schemaVersion: 2, files: snapshot.files };
source.checkpoint(member, checkpointRequest);
// @ts-expect-error V1 transaction lacks the declared v2 source schema.
source.append(member, legacyTransaction);
// @ts-expect-error V1 text creation lacks the new explicit EOL contract.
const implicitUpgrade: SourceTransactionV2 = { ...trusted, operations: [legacyOperation] };
// @ts-expect-error V2 checkpoint publication cannot omit its format metadata/schema.
const oldCheckpoint: CheckpointV2 = legacyCheckpoint;
// @ts-expect-error V1 checkpoint request is not implicitly a v2 protocol request.
source.checkpoint(member, legacyCheckpointRequest);

void [operationVariants, atomicBatch, subscription, failed, checkpoint, preservedLegacy, stale, invalid];
