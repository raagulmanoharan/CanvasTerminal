/**
 * Patch protocol v2. Type boundaries only; no validation, review, source
 * mutation or persistence is implemented here. Frozen v1/source-v2 are unchanged.
 */
import type {
  AuthorizedContext, BoundaryError, BoundaryErrorCode, FileChange, FileId,
  PatchAcceptance, PatchId, PatchProposal, PatchReview, SavedAcknowledgment,
  Scope, Sha256,
} from './index.js';
import type {
  SourceCreateV2, SourceErrorCodeV2, TextEolV2,
} from './source-v2.js';

type ExistingPatchChangeV2 = Exclude<FileChange, { kind: 'create' }> & {
  /** Existing-file format intent is separate, never smuggled into byte updates. */
  readonly encoding?: never;
  readonly eol?: never;
  readonly utf8Bom?: never;
  readonly beforeEol?: never;
  readonly afterEol?: never;
};

/** Distribute over the source union so text-required/binary-forbidden EOL survives. */
type WithoutFileId<T> = T extends { readonly fileId: FileId }
  ? Omit<T, 'fileId'> & { readonly fileId?: never }
  : never;
export type PatchCreateV2 = WithoutFileId<SourceCreateV2>;

export interface PatchEolChangeV2 {
  readonly kind: 'set_eol';
  readonly fileId: FileId;
  readonly beforeBlob: Sha256;
  readonly beforeEol: TextEolV2;
  readonly afterEol: TextEolV2;
  /** BOM/encoding changes are outside the existing-file source envelope. */
  readonly encoding?: never;
  readonly utf8Bom?: never;
}

export type PatchFileChangeV2 =
  | ExistingPatchChangeV2
  | PatchCreateV2
  | PatchEolChangeV2;

/** Immutable, server-validated proposal; not an authorization credential. */
export interface PatchProposalV2 extends Omit<PatchProposal, 'changes'> {
  readonly schemaVersion: 2;
  readonly changes: readonly [PatchFileChangeV2, ...PatchFileChangeV2[]];
}

export interface PatchReviewRequestV2 {
  readonly schemaVersion: 2;
  readonly scope: Scope;
  readonly patchId: PatchId;
}

export interface PatchReviewV2 extends PatchReview {
  readonly schemaVersion: 2;
}

/** Trusted service input. The HTTP boundary derives requestHash after authorization. */
export interface PatchAcceptanceV2 extends PatchAcceptance {
  readonly schemaVersion: 2;
}

/** Client input cannot supply service hash, writer fence, or review evidence. */
export interface PatchAcceptanceSubmissionV2
  extends Omit<PatchAcceptanceV2, 'requestHash'> {
  readonly requestHash?: never;
  readonly writerEpoch?: never;
  readonly proposalHash?: never;
  readonly reviewedVersions?: never;
  readonly destinationPaths?: never;
  readonly expiresAt?: never;
}

export type PatchErrorCodeV2 =
  | SourceErrorCodeV2
  | Extract<BoundaryErrorCode, 'stale_review'>;

export interface PatchErrorV2 extends Omit<BoundaryError, 'code'> {
  readonly code: PatchErrorCodeV2;
}
export type PatchResultV2<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: PatchErrorV2 };

export interface PatchServiceV2 {
  review(
    context: AuthorizedContext,
    request: PatchReviewRequestV2,
  ): Promise<PatchResultV2<PatchReviewV2>>;
  accept(
    context: AuthorizedContext,
    request: PatchAcceptanceV2,
  ): Promise<PatchResultV2<SavedAcknowledgment>>;
}
