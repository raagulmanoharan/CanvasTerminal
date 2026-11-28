/**
 * Source protocol v2. Type boundaries only; no persistence, wire validation or
 * authorization is implemented here. Frozen v1 remains in index.ts.
 */
import type {
  AuthorizedContext, BoundaryError, BoundaryErrorCode, Checkpoint,
  CheckpointRequest, FileId, FileVersion, Id, ManifestFile,
  OperationId, SavedAcknowledgment, Scope, Sha256, SourceOperation,
  SourceRevision, SourceRevisionId, SourceTransaction,
} from './index.js';

export type TextEolV2 = 'lf' | 'crlf';

type CreateFileBaseV2 = Omit<Extract<SourceOperation, { kind: 'create' }>, 'encoding'> & {
  /** Derived from admitted bytes; forbidden even on structurally assigned inputs. */
  readonly utf8Bom?: never;
};
export type SourceCreateV2 = CreateFileBaseV2 & (
  | { readonly encoding: 'utf8'; readonly eol: TextEolV2 }
  | { readonly encoding: 'binary'; readonly eol?: never }
);

export interface SetEolV2 {
  readonly kind: 'set_eol';
  readonly fileId: FileId;
  readonly expectedVersion: FileVersion;
  /** Guards formatting intent, including a later same-value or away-and-back change. */
  readonly expectedEolRevision: SourceRevisionId;
  readonly eol: TextEolV2;
}

export type SourceOperationV2 =
  | Exclude<SourceOperation, { kind: 'create' }>
  | SourceCreateV2
  | SetEolV2;

export interface ExactFilePreconditionV2 {
  readonly fileId: FileId;
  readonly expectedVersion: FileVersion;
}
export type ExactFilePreconditionsV2 =
  readonly [ExactFilePreconditionV2, ...ExactFilePreconditionV2[]];

/** Server-only append input: the authority supplies the fence and logical hash. */
export interface SourceTransactionV2 extends Omit<SourceTransaction, 'operations'> {
  readonly schemaVersion: 2;
  readonly operations: readonly [SourceOperationV2, ...SourceOperationV2[]];
  /** Semantic edits guard every affected existing file; ordinary typing omits this. */
  readonly preconditions?: ExactFilePreconditionsV2;
}

/** Untrusted client input; the server authenticates and reconstructs a transaction. */
export interface SourceSubmissionV2 {
  readonly schemaVersion: 2;
  readonly scope: Scope;
  readonly operationId: OperationId;
  readonly operations: readonly [SourceOperationV2, ...SourceOperationV2[]];
  readonly preconditions?: ExactFilePreconditionsV2;
  /** Reject these fields at the wire boundary as well as in typed callers. */
  readonly writerEpoch?: never;
  readonly requestHash?: never;
}

export type ManifestFileV2 = Omit<ManifestFile, 'encoding'> & (
  | {
    readonly encoding: 'utf8';
    readonly eol: TextEolV2;
    readonly eolRevision: SourceRevisionId;
    /** Derived from the admitted blob, not an independently chosen client flag. */
    readonly utf8Bom: boolean;
  }
  | {
    readonly encoding: 'binary';
    readonly eol?: never;
    readonly eolRevision?: never;
    readonly utf8Bom?: never;
  }
);

/** One consistent committed state; update includes the manifest and tombstones. */
export interface SourceSnapshotV2 {
  readonly schemaVersion: 2;
  readonly scope: Scope;
  readonly revision: SourceRevision;
  readonly update: Uint8Array;
  readonly files: readonly ManifestFileV2[];
  readonly manifestHash: Sha256;
}

/** One indivisible authoritative update and full live-file manifest for this proof. */
export interface SourceCommitV2 {
  readonly schemaVersion: 2;
  readonly receipt: SavedAcknowledgment;
  readonly update: Uint8Array;
  readonly files: readonly ManifestFileV2[];
  readonly manifestHash: Sha256;
}

export interface SourceCommitsRequestV2 {
  readonly schemaVersion: 2;
  readonly scope: Scope;
  readonly afterSequence: number;
}

export interface SourceCommitPageV2 {
  readonly schemaVersion: 2;
  readonly scope: Scope;
  readonly afterSequence: number;
  /** Last returned sequence, or afterSequence for an empty page. */
  readonly throughSequence: number;
  /** Committed head observed consistently when this bounded page was read. */
  readonly headRevision: SourceRevision;
  readonly commits: readonly SourceCommitV2[];
}

declare const encodedSourceUpdate: unique symbol;
/** Canonical RFC 4648 padded base64, constructed only by an encoder/validator. */
export type SourceUpdateBase64V2 = string & { readonly [encodedSourceUpdate]: true };
export type SourceWireOperationV2 =
  | Exclude<SourceOperationV2, { kind: 'edit' }>
  | (Omit<Extract<SourceOperationV2, { kind: 'edit' }>, 'update'> & {
    readonly update: SourceUpdateBase64V2;
  });
/** Validated JSON shapes; application services receive the decoded types above. */
export interface SourceWireSubmissionV2 extends Omit<SourceSubmissionV2, 'operations'> {
  readonly operations: readonly [SourceWireOperationV2, ...SourceWireOperationV2[]];
}
export interface SourceWireSnapshotV2 extends Omit<SourceSnapshotV2, 'update'> {
  readonly update: SourceUpdateBase64V2;
}
export interface SourceWireCommitV2 extends Omit<SourceCommitV2, 'update'> {
  readonly update: SourceUpdateBase64V2;
}
export interface SourceWireCommitPageV2 extends Omit<SourceCommitPageV2, 'commits'> {
  readonly commits: readonly SourceWireCommitV2[];
}

export type CheckpointV2 = Omit<Checkpoint, 'files'> & {
  readonly schemaVersion: 2;
  readonly files: readonly ManifestFileV2[];
};
/** Trusted internal request; an HTTP adapter recomputes its hash after authorization. */
export interface CheckpointRequestV2 extends CheckpointRequest {
  readonly schemaVersion: 2;
}

export type SourceErrorCodeV2 = Extract<BoundaryErrorCode,
  'forbidden' | 'revoked' | 'stale_writer' | 'path_conflict' |
  'idempotency_conflict' | 'unsupported_writer'
> | 'stale_source' | 'invalid_source_update' | 'storage_unavailable';

export interface SourceErrorV2 extends Omit<BoundaryError, 'code'> {
  readonly code: SourceErrorCodeV2;
}
export type SourceResultV2<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: SourceErrorV2 };

export interface ProjectionAcknowledgmentV2 {
  readonly schemaVersion: 2;
  readonly scope: Scope;
  readonly revision: SourceRevision;
  readonly manifestHash: Sha256;
  readonly state: 'projected';
}

interface ProjectionStatusBaseV2 {
  readonly schemaVersion: 2;
  readonly scope: Scope;
  readonly sourceRevision: SourceRevision;
}
export type ProjectionStatusV2 = ProjectionStatusBaseV2 & (
  | {
    readonly state: 'ready';
    /** Ready additionally requires exact revision/hash equality to the current head. */
    readonly acknowledgment: ProjectionAcknowledgmentV2;
  }
  | {
    readonly state: 'pending';
    /** Historical last-completed projection; it need not describe current partial writes. */
    readonly acknowledgment: ProjectionAcknowledgmentV2 | null;
  }
  | {
    readonly state: 'failed';
    readonly acknowledgment: ProjectionAcknowledgmentV2 | null;
    readonly error: SourceErrorV2;
  }
);

declare const projectorAuthority: unique symbol;
/**
 * Construct only inside the service authentication boundary. The brand prevents
 * accidental user/service interchange; it is not a runtime credential or proof.
 */
export interface AuthorizedProjectorContextV2 {
  readonly [projectorAuthority]: true;
  readonly projectorId: Id<'source-projector'>;
  readonly scope: Scope;
  readonly capability: 'acknowledge_projection';
}

/** Separate internal capability; no member-facing acknowledgment mutation exists. */
export interface ProjectionAcknowledgerV2 {
  acknowledge(
    context: AuthorizedProjectorContextV2,
    acknowledgment: ProjectionAcknowledgmentV2,
  ): Promise<SourceResultV2<ProjectionAcknowledgmentV2>>;
}

export interface CollaborativeSourceV2 {
  snapshot(context: AuthorizedContext, scope: Scope): Promise<SourceResultV2<SourceSnapshotV2>>;
  append(context: AuthorizedContext, transaction: SourceTransactionV2): Promise<SourceResultV2<SavedAcknowledgment>>;
  commitsAfter(context: AuthorizedContext, request: SourceCommitsRequestV2): Promise<SourceResultV2<SourceCommitPageV2>>;
  /**
   * Best-effort committed notifications, repaired via commitsAfter. A failure is
   * yielded once and closes the iterator; iterator.return() detaches only.
   */
  subscribeCommits(context: AuthorizedContext, scope: Scope): AsyncIterable<SourceResultV2<SourceCommitV2>>;
  projectionStatus(context: AuthorizedContext, scope: Scope): Promise<SourceResultV2<ProjectionStatusV2>>;
  /** Publication/crash recovery remains an ARCH-03 runtime obligation. */
  checkpoint(context: AuthorizedContext, request: CheckpointRequestV2): Promise<SourceResultV2<CheckpointV2>>;
}
