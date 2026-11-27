/** v1 boundaries only. Implementations must prove the accompanying architecture contract. */
declare const identity: unique symbol;
export type Id<K extends string> = string & { readonly [identity]: K };
export type TenantId = Id<'tenant'>;
export type RoomId = Id<'room'>;
export type WorkspaceId = Id<'workspace'>;
export type FileId = Id<'file'>;
export type SourceRevisionId = Id<'source-revision'>;
export type CheckpointId = Id<'checkpoint'>;
export type ExecutionRevisionId = Id<'execution-revision'>;
export type ContextRevisionId = Id<'context-revision'>;
export type ProviderSessionId = Id<'provider-session'>;
export type AttemptId = Id<'attempt'>;
export type PatchId = Id<'patch'>;
export type OperationId = Id<'operation'>;
export type UserId = Id<'user'>;
export type Sha256 = Id<'sha256'>;
export type RelativePath = Id<'relative-path'>;
export type FileVersion = number & { readonly [identity]: 'file-version' };

export interface Scope {
  readonly tenantId: TenantId;
  readonly roomId: RoomId;
  readonly workspaceId: WorkspaceId;
}
export type Role = 'owner' | 'editor' | 'viewer';
export type Capability = 'read' | 'edit_source' | 'execute' | 'accept_patch' | 'approve_tool' | 'manage_members' | 'manage_credentials';
/** Construct on the server after membership lookup; never accept this from the request body. */
export interface AuthorizedContext {
  readonly userId: UserId;
  readonly scope: Scope;
  readonly role: Role;
  readonly membershipVersion: number;
}
export interface Mutation {
  readonly scope: Scope;
  readonly operationId: OperationId;
  /** Canonical request hash binds an idempotency key to one request body. */
  readonly requestHash: Sha256;
}
export type BoundaryErrorCode = 'forbidden' | 'revoked' | 'stale_writer' | 'stale_review' | 'path_conflict' | 'idempotency_conflict' | 'unsupported_writer' | 'capture_unstable' | 'provider_unavailable';
export interface BoundaryError { readonly code: BoundaryErrorCode; readonly retryable: boolean; readonly message: string; }
export type Result<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: BoundaryError };

export interface SourceRevision {
  readonly id: SourceRevisionId;
  readonly scope: Scope;
  readonly sequence: number;
  readonly writerEpoch: number;
}
export type SourceOperation =
  | { readonly kind: 'edit'; readonly fileIds: readonly [FileId, ...FileId[]]; readonly update: Uint8Array }
  | { readonly kind: 'create'; readonly fileId: FileId; readonly path: RelativePath; readonly blob: Sha256; readonly encoding: 'utf8' | 'binary'; readonly executable: boolean }
  | { readonly kind: 'rename'; readonly fileId: FileId; readonly expectedVersion: FileVersion; readonly path: RelativePath }
  | { readonly kind: 'delete'; readonly fileId: FileId; readonly expectedVersion: FileVersion }
  | { readonly kind: 'mode'; readonly fileId: FileId; readonly expectedVersion: FileVersion; readonly executable: boolean }
  | { readonly kind: 'replace_binary'; readonly fileId: FileId; readonly expectedVersion: FileVersion; readonly blob: Sha256 };
export interface SourceTransaction extends Mutation {
  /** Trusted writer fence; excluded from the stable logical request hash. */
  readonly writerEpoch: number;
  readonly operations: readonly [SourceOperation, ...SourceOperation[]];
}
export interface SavedAcknowledgment {
  readonly operationId: OperationId;
  readonly revision: SourceRevision;
  readonly durability: 'committed';
}
export interface ManifestFile {
  readonly id: FileId;
  readonly path: RelativePath;
  readonly version: FileVersion;
  readonly blob: Sha256;
  readonly bytes: number;
  readonly encoding: 'utf8' | 'binary';
  readonly executable: boolean;
}
export interface Checkpoint {
  readonly id: CheckpointId;
  readonly scope: Scope;
  readonly sourceRevision: SourceRevisionId;
  readonly manifestHash: Sha256;
  readonly files: readonly ManifestFile[];
  readonly state: 'published';
}
export interface CheckpointRequest extends Mutation {
  readonly sourceRevision: SourceRevisionId;
}
export interface CollaborativeSource {
  append(context: AuthorizedContext, transaction: SourceTransaction): Promise<Result<SavedAcknowledgment>>;
  checkpoint(context: AuthorizedContext, request: CheckpointRequest): Promise<Result<Checkpoint>>;
}

export interface ExecutionTarget {
  readonly scope: Scope;
  readonly executionWorkspaceId: Id<'execution-workspace'>;
  readonly runtimeId: Id<'runtime'>;
  readonly generation: number;
}
export interface ExecutionRevision {
  readonly id: ExecutionRevisionId;
  readonly target: ExecutionTarget;
  readonly baseCheckpoint: CheckpointId;
  readonly manifestHash: Sha256;
  readonly capturedBy: 'quiesced-process-tree' | 'provider-atomic-snapshot';
}
export interface ContextFile {
  readonly kind: 'file';
  readonly scope: Scope;
  readonly checkpointId: CheckpointId;
  readonly fileId: FileId;
  readonly path: RelativePath;
  readonly blob: Sha256;
}
export interface ContextArtifact {
  readonly kind: 'artifact';
  readonly scope: Scope;
  readonly artifactId: Id<'artifact'>;
  readonly producerAttemptId: AttemptId;
  readonly executionRevision: ExecutionRevisionId;
  readonly blob: Sha256;
}
export interface ContextRevision {
  readonly id: ContextRevisionId;
  readonly scope: Scope;
  readonly manifestHash: Sha256;
  readonly entries: readonly (ContextFile | ContextArtifact)[];
}
export interface ContextService {
  /** Each entry retains its source workspace; authorize reads there before pinning into target scope. */
  pin(context: AuthorizedContext, request: Mutation & { entries: readonly (ContextFile | ContextArtifact)[] }): Promise<Result<ContextRevision>>;
}
export interface TerminalLease {
  readonly target: ExecutionTarget;
  readonly terminalId: Id<'terminal'>;
  readonly holder: UserId;
  readonly leaseEpoch: number;
  readonly expiresAt: string;
}
export interface TerminalInput extends Mutation {
  readonly target: ExecutionTarget;
  readonly terminalId: Id<'terminal'>;
  readonly leaseEpoch: number;
  readonly data: Uint8Array;
}
export interface CommandRequest extends Mutation {
  readonly target: ExecutionTarget;
  readonly argv: readonly [string, ...string[]];
  readonly cwd: RelativePath | '.';
  readonly contextRevision: ContextRevisionId;
}
export interface RuntimeAdapter {
  start(context: AuthorizedContext, request: CommandRequest): Promise<Result<{ attemptId: AttemptId }>>;
  capture(context: AuthorizedContext, request: Mutation & { target: ExecutionTarget }): Promise<Result<ExecutionRevision>>;
  writeTerminal(context: AuthorizedContext, request: TerminalInput): Promise<Result<void>>;
  cancel(context: AuthorizedContext, request: Mutation & { attemptId: AttemptId }): Promise<Result<void>>;
}

export type Provider = 'claude' | 'codex';
export interface ProviderSession {
  readonly id: ProviderSessionId;
  readonly provider: Provider;
  /** Opaque native SDK/app-server session identifier. Never an access token. */
  readonly nativeSessionId: string;
  readonly target: ExecutionTarget;
}
export interface AgentRunRequest extends Mutation {
  readonly provider: Provider;
  readonly target: ExecutionTarget;
  readonly checkpointId: CheckpointId;
  readonly contextRevision: ContextRevisionId;
  readonly prompt: string;
  readonly resumeSession?: ProviderSessionId;
  readonly limits: { readonly maxDurationSeconds: number; readonly maxCostUsd: number };
}
export type AttemptState = 'queued' | 'provisioning' | 'running' | 'awaiting_approval' | 'cancelling' | 'succeeded' | 'failed' | 'cancelled' | 'unknown';
export interface Attempt {
  readonly id: AttemptId;
  readonly initiatedBy: UserId;
  readonly scope: Scope;
  readonly target: ExecutionTarget;
  readonly sourceCheckpoint: CheckpointId;
  readonly contextRevision: ContextRevisionId;
  readonly providerSession: ProviderSessionId | null;
  readonly state: AttemptState;
  readonly version: number;
}
export interface ProviderEvent {
  readonly attemptId: AttemptId;
  readonly sequence: number;
  readonly eventId: Id<'event'>;
  readonly kind: 'output' | 'approval_required' | 'state' | 'usage';
  readonly payload: unknown;
}
export interface ApprovalDecision extends Mutation {
  readonly attemptId: AttemptId;
  readonly approvalId: Id<'approval'>;
  readonly expectedAttemptVersion: number;
  readonly decision: 'approve' | 'deny';
}
export type ProviderLaunchOutcome =
  | { readonly kind: 'started'; readonly attemptId: AttemptId; readonly session: ProviderSession }
  | { readonly kind: 'unknown'; readonly attemptId: AttemptId; readonly session: ProviderSession | null; readonly reason: string };
export interface ProviderCapabilities {
  readonly inspect: boolean;
  readonly cancel: boolean;
  readonly approvals: boolean;
  readonly resume: boolean;
}
export interface RunService {
  /** Persist identity and launch intent before the adapter can perform a native launch. */
  start(context: AuthorizedContext, request: AgentRunRequest): Promise<Result<Attempt>>;
}
export interface ProviderAdapter {
  readonly provider: Provider;
  readonly capabilities: ProviderCapabilities;
  start(context: AuthorizedContext, request: AgentRunRequest & { attemptId: AttemptId }): Promise<Result<ProviderLaunchOutcome>>;
  events(context: AuthorizedContext, attemptId: AttemptId, afterSequence: number): AsyncIterable<ProviderEvent>;
  decide(context: AuthorizedContext, request: ApprovalDecision): Promise<Result<void>>;
  cancel(context: AuthorizedContext, request: Mutation & { attemptId: AttemptId }): Promise<Result<void>>;
  inspect(context: AuthorizedContext, attemptId: AttemptId): Promise<Result<Attempt>>;
  /** Query existing native state only. This must not start/resume execution as a probe. */
  reconcile(context: AuthorizedContext, request: Mutation & { attemptId: AttemptId; expectedAttemptVersion: number }): Promise<Result<{
    attemptId: AttemptId;
    observedOutcome: 'succeeded' | 'failed' | 'cancelled' | 'unknown';
    evidence: string | null;
  }>>;
}

export type FileChange =
  | { readonly kind: 'create'; readonly path: RelativePath; readonly blob: Sha256; readonly executable: boolean }
  | { readonly kind: 'update'; readonly fileId: FileId; readonly beforeBlob: Sha256; readonly afterBlob: Sha256 }
  | { readonly kind: 'delete'; readonly fileId: FileId; readonly beforeBlob: Sha256 }
  | { readonly kind: 'mode'; readonly fileId: FileId; readonly beforeBlob: Sha256; readonly beforeExecutable: boolean; readonly afterExecutable: boolean }
  | { readonly kind: 'rename'; readonly fileId: FileId; readonly beforePath: RelativePath; readonly afterPath: RelativePath; readonly beforeBlob: Sha256 };
export interface PatchProposal {
  readonly id: PatchId;
  readonly scope: Scope;
  readonly producerAttemptId: AttemptId;
  readonly baseCheckpoint: CheckpointId;
  readonly executionRevision: ExecutionRevisionId;
  readonly proposalHash: Sha256;
  readonly changes: readonly FileChange[];
}
export interface PatchReview {
  readonly patchId: PatchId;
  readonly proposalHash: Sha256;
  readonly reviewId: Id<'patch-review'>;
  readonly scope: Scope;
  /** Server-stored versions of every affected existing file, including tombstones. */
  readonly reviewedVersions: Readonly<Record<string, FileVersion>>;
  readonly destinationPaths: readonly { readonly path: RelativePath; readonly expectedOccupant: FileId | null }[];
  readonly expiresAt: string;
}
export interface PatchAcceptance extends Mutation {
  readonly patchId: PatchId;
  readonly reviewId: Id<'patch-review'>;
}
export interface PatchService {
  review(context: AuthorizedContext, request: { scope: Scope; patchId: PatchId }): Promise<Result<PatchReview>>;
  accept(context: AuthorizedContext, request: PatchAcceptance): Promise<Result<SavedAcknowledgment>>;
}

export type Edge =
  | { readonly kind: 'context'; readonly from: Id<'canvas-node'>; readonly to: Id<'canvas-node'>; readonly contextRevision: ContextRevisionId }
  | { readonly kind: 'artifact'; readonly from: Id<'canvas-node'>; readonly to: Id<'canvas-node'>; readonly artifactId: Id<'artifact'> }
  | { readonly kind: 'depends_on'; readonly from: Id<'canvas-node'>; readonly to: Id<'canvas-node'> };
export interface WorkspaceRoute { readonly scope: Scope; readonly backendOrigin: string; readonly generation: number; }

export function sameScope(left: Scope, right: Scope): boolean {
  return left.tenantId === right.tenantId && left.roomId === right.roomId && left.workspaceId === right.workspaceId;
}
export function sameRoom(left: Scope, right: Scope): boolean {
  return left.tenantId === right.tenantId && left.roomId === right.roomId;
}
export function requireScope(context: AuthorizedContext, scope: Scope): void {
  if (!sameScope(context.scope, scope)) throw new Error('forbidden: cross-workspace request');
}
const capabilities: Readonly<Record<Role, readonly Capability[]>> = {
  owner: ['read','edit_source','execute','accept_patch','approve_tool','manage_members','manage_credentials'],
  editor: ['read','edit_source','execute','accept_patch','approve_tool'],
  viewer: ['read'],
};
export function permits(role: Role, capability: Capability): boolean {
  return capabilities[role]?.includes(capability) ?? false;
}
/** This validates logical paths, not host filesystem resolution or symlink containment. */
export function relativePath(value: string): RelativePath {
  if (!value || value !== value.normalize('NFC') || value.startsWith('/') || /[\\\p{Cc}:]/u.test(value) || value.split('/').some(segment => !segment || segment === '.' || segment === '..' || segment.toLowerCase() === '.git')) {
    throw new Error('Invalid workspace-relative path');
  }
  return value as RelativePath;
}
const transitions: Readonly<Record<AttemptState, readonly AttemptState[]>> = {
  queued:['provisioning','cancelled','failed'],
  provisioning:['running','cancelling','failed','unknown'],
  running:['awaiting_approval','cancelling','succeeded','failed','unknown'],
  awaiting_approval:['running','cancelling','failed','unknown'],
  cancelling:['cancelled','succeeded','failed','unknown'],
  succeeded:[], failed:[], cancelled:[], unknown:[],
};
/** Same-state delivery is idempotent. Unknown outcome needs explicit reconciliation, never blind restart. */
export function canTransitionAttempt(from: AttemptState, to: AttemptState): boolean {
  return from === to || transitions[from]?.includes(to) === true;
}
