import type {
  AttemptId, AuthorizedContext, Checkpoint, CheckpointId, ExecutionRevisionId,
  FileChange, FileId, FileVersion, Id, OperationId, PatchAcceptance, PatchId,
  PatchProposal, PatchReview, PatchService, RelativePath, Result,
  SavedAcknowledgment, Scope, Sha256, SourceRevisionId,
} from '../../../../../packages/contracts/src/index.js';
import type { CheckpointV2, SourceErrorCodeV2, SourceResultV2 } from '../../../../../packages/contracts/src/source-v2.js';
import type {
  PatchAcceptanceSubmissionV2, PatchAcceptanceV2, PatchCreateV2, PatchEolChangeV2,
  PatchErrorCodeV2, PatchFileChangeV2, PatchProposalV2, PatchResultV2,
  PatchReviewRequestV2, PatchReviewV2, PatchServiceV2,
} from '../../../../../packages/contracts/src/patch-v2.js';

declare const context: AuthorizedContext;
declare const scope: Scope;
declare const fileId: FileId;
declare const fileVersion: FileVersion;
declare const path: RelativePath;
declare const destination: RelativePath;
declare const blob: Sha256;
declare const afterBlob: Sha256;
declare const patchId: PatchId;
declare const checkpointId: CheckpointId;
declare const attemptId: AttemptId;
declare const executionRevision: ExecutionRevisionId;
declare const sourceRevisionId: SourceRevisionId;
declare const operationId: OperationId;
declare const reviewId: Id<'patch-review'>;
declare const saved: SavedAcknowledgment;
declare const service: PatchServiceV2;
declare const legacyService: PatchService;
declare const legacyCheckpoint: Checkpoint;
declare const checkpoint: CheckpointV2;

// Frozen v1 still accepts all its original variants, without v2 format fields.
// Keep each exported fixture's discriminant narrow across module boundaries.
const legacyCreate: Extract<FileChange, { kind: 'create' }> = { kind: 'create', path, blob, executable: false };
const legacyUpdate: Extract<FileChange, { kind: 'update' }> = { kind: 'update', fileId, beforeBlob: blob, afterBlob };
const legacyDelete: Extract<FileChange, { kind: 'delete' }> = { kind: 'delete', fileId, beforeBlob: blob };
const legacyMode: Extract<FileChange, { kind: 'mode' }> = { kind: 'mode', fileId, beforeBlob: blob, beforeExecutable: false, afterExecutable: true };
const legacyRename: Extract<FileChange, { kind: 'rename' }> = { kind: 'rename', fileId, beforePath: path, afterPath: destination, beforeBlob: blob };
const legacyProposal: PatchProposal = {
  id: patchId, scope, producerAttemptId: attemptId, baseCheckpoint: checkpointId,
  executionRevision, proposalHash: blob,
  changes: [legacyCreate, legacyUpdate, legacyDelete, legacyMode, legacyRename],
};
const legacyReview: PatchReview = {
  patchId, proposalHash: blob, reviewId, scope, reviewedVersions: { [fileId]: fileVersion },
  destinationPaths: [{ path: destination, expectedOccupant: null }], expiresAt: '2030-01-01T00:10:00Z',
};
const legacyAcceptance: PatchAcceptance = { scope, operationId, requestHash: blob, patchId, reviewId };
const legacyReviewed: Promise<Result<PatchReview>> = legacyService.review(context, { scope, patchId });
const legacyAccepted: Promise<Result<SavedAcknowledgment>> = legacyService.accept(context, legacyAcceptance);

// These are shape examples, not one valid runtime batch of creates at one path.
const textLf: PatchCreateV2 = { kind: 'create', path, blob, executable: false, encoding: 'utf8', eol: 'lf' };
const textCrlf: PatchCreateV2 = { ...textLf, eol: 'crlf' };
const binary: PatchCreateV2 = { kind: 'create', path, blob, executable: true, encoding: 'binary' };
// Explicit EOL metadata remains available for empty/no-newline/BOM-only bytes.
const eol: PatchEolChangeV2 = { kind: 'set_eol', fileId, beforeBlob: blob, beforeEol: 'lf', afterEol: 'crlf' };
const sameValueEol: PatchEolChangeV2 = { ...eol, afterEol: 'lf' };
const variants: readonly PatchFileChangeV2[] = [textLf, textCrlf, binary, legacyUpdate, legacyDelete, legacyMode, legacyRename, eol, sameValueEol];
const proposal: PatchProposalV2 = {
  ...legacyProposal, schemaVersion: 2,
  changes: [legacyUpdate, legacyMode, eol, legacyRename],
};
const review: PatchReviewV2 = { ...legacyReview, schemaVersion: 2 };
const reviewRequest: PatchReviewRequestV2 = { schemaVersion: 2, scope, patchId };
const submission: PatchAcceptanceSubmissionV2 = { schemaVersion: 2, scope, operationId, patchId, reviewId };
const trusted: PatchAcceptanceV2 = { ...submission, requestHash: blob };
const reviewed: Promise<PatchResultV2<PatchReviewV2>> = service.review(context, reviewRequest);
const accepted: Promise<PatchResultV2<SavedAcknowledgment>> = service.accept(context, trusted);
const success: PatchResultV2<SavedAcknowledgment> = { ok: true, value: saved };
const conflict: PatchResultV2<PatchReviewV2> = { ok: false, error: { code: 'stale_review', retryable: false, message: 'Review changed' } };
const unavailable: PatchResultV2<SavedAcknowledgment> = { ok: false, error: { code: 'storage_unavailable', retryable: true, message: 'Reconcile unchanged request' } };
const codes: readonly PatchErrorCodeV2[] = ['stale_review', 'storage_unavailable', 'forbidden', 'revoked', 'invalid_source_update', 'stale_writer', 'idempotency_conflict'];
const verifiedBase: CheckpointV2 = checkpoint;
// Base IDs alone are shared across versions; runtime still validates CheckpointV2.
const sameCheckpointBrand: CheckpointId = legacyCheckpoint.id;

function resultNarrowing(result: PatchResultV2<SavedAcknowledgment>): void {
  if (result.ok) { const receipt: SavedAcknowledgment = result.value; void receipt; }
  else { const code: PatchErrorCodeV2 = result.error.code; void code; }
}
void [legacyReviewed, legacyAccepted, variants, proposal, review, reviewed, accepted, success, conflict, unavailable, codes, verifiedBase, sameCheckpointBrand, resultNarrowing];


export type { AttemptId, AuthorizedContext, Checkpoint, CheckpointId, ExecutionRevisionId, FileChange, FileId, FileVersion, Id, OperationId, PatchAcceptance, PatchId, PatchProposal, PatchReview, PatchService, RelativePath, Result, SavedAcknowledgment, Scope, Sha256, SourceRevisionId, CheckpointV2, SourceErrorCodeV2, SourceResultV2, PatchAcceptanceSubmissionV2, PatchAcceptanceV2, PatchCreateV2, PatchEolChangeV2, PatchErrorCodeV2, PatchFileChangeV2, PatchProposalV2, PatchResultV2, PatchReviewRequestV2, PatchReviewV2, PatchServiceV2 };
export { context, scope, fileId, fileVersion, path, destination, blob, afterBlob, patchId, checkpointId, attemptId, executionRevision, sourceRevisionId, operationId, reviewId, saved, service, legacyService, legacyCheckpoint, checkpoint, legacyCreate, legacyUpdate, legacyDelete, legacyMode, legacyRename, legacyProposal, legacyReview, legacyAcceptance, textLf, textCrlf, binary, eol, sameValueEol, proposal, review, reviewRequest, submission, trusted };
