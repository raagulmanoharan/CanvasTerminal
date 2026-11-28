import type { AuthorizedContext, Scope, FileId, FileVersion, OperationId, Sha256, RelativePath, SourceTransaction, CollaborativeSource, ProviderLaunchOutcome, AttemptId, ProviderAdapter, AgentRunRequest } from '../src/index.ts';
declare const context: AuthorizedContext;
declare const scope: Scope;
declare const fileId: FileId;
declare const version: FileVersion;
declare const operationId: OperationId;
declare const hash: Sha256;
declare const path: RelativePath;
declare const source: CollaborativeSource;
declare const attemptId: AttemptId;
declare const provider: ProviderAdapter;
declare const run: AgentRunRequest;

// One transaction can carry an edit and structural change under a single durable receipt.
const transaction: SourceTransaction = {
  scope,operationId,requestHash:hash,writerEpoch:1,
  operations:[{kind:'edit',fileIds:[fileId],update:new Uint8Array()}, {kind:'rename',fileId,expectedVersion:version,path}],
};
source.append(context,transaction);
// A lost native launch acknowledgment must preserve the already durable attempt identity.
const ambiguous: ProviderLaunchOutcome = {kind:'unknown',attemptId,session:null,reason:'Native launch acknowledgment unavailable'};
provider.start(context,{...run,attemptId});
// @ts-expect-error Empty transactions cannot create meaningless durable revisions.
const empty: SourceTransaction = {scope,operationId,requestHash:hash,writerEpoch:1,operations:[]};
// @ts-expect-error A native launch must have a preallocated durable attempt identity.
provider.start(context,run);
