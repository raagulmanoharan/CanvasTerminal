import type {
  AttemptId, AuthorizedContext, Checkpoint, CheckpointId, ExecutionRevisionId,
  FileChange, FileId, FileVersion, Id, OperationId, PatchAcceptance, PatchId,
  PatchProposal, PatchReview, PatchService, RelativePath, Result,
  SavedAcknowledgment, Scope, Sha256, SourceRevisionId,
} from '../src/index.js';
import type { CheckpointV2, SourceErrorCodeV2, SourceResultV2 } from '../src/source-v2.js';
import type {
  PatchAcceptanceSubmissionV2, PatchAcceptanceV2, PatchCreateV2, PatchEolChangeV2,
  PatchErrorCodeV2, PatchFileChangeV2, PatchProposalV2, PatchResultV2,
  PatchReviewRequestV2, PatchReviewV2, PatchServiceV2,
} from '../src/patch-v2.js';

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

// Each CASE is also compiled alone without its expected-error directive by the
// bounded evidence runner. This makes unexpected acceptance a real failure.

// CASE: missing_proposal_version
{
  // @ts-expect-error A v1 proposal is not silently upgraded to v2.
  const invalid: PatchProposalV2 = legacyProposal;
}
// CASE: wrong_proposal_version
{
  // @ts-expect-error Version 1 cannot select v2 semantics.
  const invalid: PatchProposalV2 = { ...proposal, schemaVersion: 1 };
}
// CASE: empty_proposal
{
  // @ts-expect-error A proposal has at least one complete-file change.
  const invalid: PatchProposalV2 = { ...proposal, changes: [] };
}
// CASE: text_create_missing_eol
{
  // @ts-expect-error Text creation requires explicit LF/CRLF metadata.
  const invalid: PatchCreateV2 = { kind: 'create', path, blob, executable: false, encoding: 'utf8' };
}
// CASE: text_create_missing_eol_variable
{
  const input = { kind: 'create' as const, path, blob, executable: false, encoding: 'utf8' as const };
  // @ts-expect-error Distributive derivation preserves mandatory EOL on variables too.
  const invalid: PatchCreateV2 = input;
}
// CASE: binary_create_has_eol_variable
{
  const input = { ...binary, eol: 'lf' as const };
  // @ts-expect-error Binary creation excludes text-format fields.
  const invalid: PatchCreateV2 = input;
}
// CASE: unsupported_eol_value
{
  // @ts-expect-error Lone CR is outside the editable format envelope.
  const invalid: PatchCreateV2 = { ...textLf, eol: 'cr' };
}
// CASE: create_missing_encoding
{
  // @ts-expect-error A legacy byte-only create cannot infer v2 encoding/format.
  const invalid: PatchCreateV2 = legacyCreate;
}
// CASE: create_caller_bom_variable
{
  const input = { ...textCrlf, utf8Bom: true };
  // @ts-expect-error BOM is derived from admitted bytes, including for variables.
  const invalid: PatchCreateV2 = input;
}
// CASE: create_caller_file_id_variable
{
  const input = { ...textLf, fileId };
  // @ts-expect-error A new source FileId is allocated inside acceptance.
  const invalid: PatchCreateV2 = input;
}
// CASE: update_encoding_literal
{
  // @ts-expect-error Existing-file encoding conversion is not a byte update option.
  const invalid: PatchFileChangeV2 = { ...legacyUpdate, encoding: 'binary' };
}
// CASE: update_encoding_variable
{
  const input = { ...legacyUpdate, encoding: 'binary' as const };
  // @ts-expect-error Encoding cannot be smuggled through a preexisting variable.
  const invalid: PatchFileChangeV2 = input;
}
// CASE: update_bom_variable
{
  const input = { ...legacyUpdate, utf8Bom: false };
  // @ts-expect-error Existing BOM conversion is unsupported.
  const invalid: PatchFileChangeV2 = input;
}
// CASE: update_eol_variable
{
  const input = { ...legacyUpdate, eol: 'crlf' as const };
  // @ts-expect-error EOL is a separate explicit metadata intent.
  const invalid: PatchFileChangeV2 = input;
}
// CASE: update_eol_pair_variable
{
  const input = { ...legacyUpdate, beforeEol: 'lf' as const, afterEol: 'crlf' as const };
  // @ts-expect-error Even before/after EOL fields cannot hide in an update variant.
  const invalid: PatchFileChangeV2 = input;
}
// CASE: eol_missing_before_blob
{
  // @ts-expect-error EOL intent must bind the base bytes.
  const invalid: PatchEolChangeV2 = { kind: 'set_eol', fileId, beforeEol: 'lf', afterEol: 'crlf' };
}
// CASE: eol_missing_before_eol
{
  // @ts-expect-error EOL intent must describe the base format.
  const invalid: PatchEolChangeV2 = { kind: 'set_eol', fileId, beforeBlob: blob, afterEol: 'crlf' };
}
// CASE: eol_encoding_variable
{
  const input = { ...eol, encoding: 'binary' as const };
  // @ts-expect-error An EOL command cannot change encoding.
  const invalid: PatchEolChangeV2 = input;
}
// CASE: eol_bom_variable
{
  const input = { ...eol, utf8Bom: true };
  // @ts-expect-error An EOL command cannot change BOM.
  const invalid: PatchEolChangeV2 = input;
}
// CASE: eol_nonexistent_after_blob
{
  // @ts-expect-error Standalone EOL derives rendered bytes; it has no afterBlob field.
  const invalid: PatchEolChangeV2 = { ...eol, afterBlob };
}
// CASE: missing_review_version
{
  // @ts-expect-error V1 review is not a v2 review.
  const invalid: PatchReviewV2 = legacyReview;
}
// CASE: missing_review_request_version
{
  // @ts-expect-error Review requests explicitly select v2.
  const invalid: PatchReviewRequestV2 = { scope, patchId };
}
// CASE: missing_acceptance_version
{
  // @ts-expect-error A legacy trusted acceptance is not a v2 request.
  const invalid: PatchAcceptanceV2 = legacyAcceptance;
}
// CASE: client_as_trusted_acceptance
{
  // @ts-expect-error The service accepts a server-reconstructed trusted request.
  service.accept(context, submission);
}
// CASE: trusted_as_client_submission
{
  // @ts-expect-error A trusted request's hash cannot cross into the client DTO.
  const invalid: PatchAcceptanceSubmissionV2 = trusted;
}
// CASE: client_hash_variable
{
  const input = { ...submission, requestHash: blob };
  // @ts-expect-error A client cannot supply the logical hash even via a variable.
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
// CASE: client_fence_variable
{
  const input = { ...submission, writerEpoch: 3 };
  // @ts-expect-error Source fencing is private service state.
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
// CASE: client_proposal_hash_variable
{
  const input = { ...submission, proposalHash: blob };
  // @ts-expect-error Acceptance resolves the immutable proposal hash on the server.
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
// CASE: client_review_versions_variable
{
  const input = { ...submission, reviewedVersions: { [fileId]: fileVersion } };
  // @ts-expect-error File guards are stored review evidence.
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
// CASE: client_destinations_variable
{
  const input = { ...submission, destinationPaths: [{ path, expectedOccupant: null }] };
  // @ts-expect-error Namespace guards are stored review evidence.
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
// CASE: client_expiry_variable
{
  const input = { ...submission, expiresAt: '2030-01-01T00:10:00Z' };
  // @ts-expect-error A client cannot extend review expiry.
  const invalid: PatchAcceptanceSubmissionV2 = input;
}
// CASE: source_revision_as_checkpoint
{
  // @ts-expect-error A source revision ID is not a checkpoint ID.
  const invalid: PatchProposalV2 = { ...proposal, baseCheckpoint: sourceRevisionId };
}
// CASE: checkpoint_as_execution_revision
{
  // @ts-expect-error A checkpoint is not an execution revision.
  const invalid: PatchProposalV2 = { ...proposal, executionRevision: checkpointId };
}
// CASE: execution_revision_as_patch
{
  // @ts-expect-error An execution revision is not a patch identity.
  const invalid: PatchAcceptanceSubmissionV2 = { ...submission, patchId: executionRevision };
}
// CASE: patch_as_review_identity
{
  // @ts-expect-error A patch ID cannot stand in for its reviewed state.
  const invalid: PatchAcceptanceSubmissionV2 = { ...submission, reviewId: patchId };
}
// CASE: operation_as_attempt
{
  // @ts-expect-error Acceptance identity is not producer identity.
  const invalid: PatchProposalV2 = { ...proposal, producerAttemptId: operationId };
}
// CASE: unbranded_review_file_version
{
  // @ts-expect-error Stored review versions use the shared FileVersion brand.
  const invalid: PatchReviewV2 = { ...review, reviewedVersions: { [fileId]: 3 } };
}
// CASE: provider_error_excluded
{
  // @ts-expect-error Provider failure is outside patch acceptance.
  const invalid: PatchErrorCodeV2 = 'provider_unavailable';
}
// CASE: capture_error_excluded
{
  // @ts-expect-error Execution capture failure is a different boundary.
  const invalid: PatchErrorCodeV2 = 'capture_unstable';
}
// CASE: source_error_domain_unchanged
{
  // @ts-expect-error Patch stale_review does not widen frozen source errors.
  const invalid: SourceErrorCodeV2 = 'stale_review';
}
// CASE: v1_error_domain_unchanged
{
  // @ts-expect-error Frozen v1 Result is not silently widened for storage errors.
  const invalid: Result<SavedAcknowledgment> = { ok: false, error: { code: 'storage_unavailable', retryable: true, message: 'Storage failed' } };
}
// CASE: success_needs_value
{
  // @ts-expect-error Success requires its typed receipt.
  const invalid: PatchResultV2<SavedAcknowledgment> = { ok: true };
}
// CASE: failure_needs_error
{
  // @ts-expect-error A failure cannot carry only a success value.
  const invalid: PatchResultV2<SavedAcknowledgment> = { ok: false, value: saved };
}
// CASE: receipt_is_not_review
{
  // @ts-expect-error A saved receipt cannot substitute for a guarded review.
  const invalid: PatchResultV2<PatchReviewV2> = { ok: true, value: saved };
}
// CASE: patch_error_not_source_result
{
  // @ts-expect-error The source result intentionally excludes patch stale_review.
  const invalid: SourceResultV2<SavedAcknowledgment> = { ok: false, error: { code: 'stale_review', retryable: false, message: 'Review stale' } };
}
// CASE: v1_checkpoint_no_format_upgrade
{
  // @ts-expect-error Resolving an ID must yield validated CheckpointV2 metadata.
  const invalid: CheckpointV2 = legacyCheckpoint;
}
// CASE: v1_service_no_silent_upgrade
{
  // @ts-expect-error V1 service has a different review/result boundary from v2.
  const invalid: PatchServiceV2 = legacyService;
}
