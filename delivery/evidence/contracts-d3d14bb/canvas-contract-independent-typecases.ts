import type { SourceTransaction, ProviderAdapter, AgentRunRequest, ProviderLaunchOutcome, Scope, OperationId, Sha256, RelativePath, FileId, FileVersion, AttemptId, AuthorizedContext, CollaborativeSource } from '/workspace/canvas-ide/packages/contracts/src/index.ts';
declare const scope: Scope;
declare const operationId: OperationId;
declare const hash: Sha256;
declare const path: RelativePath;
declare const first: FileId;
declare const second: FileId;
declare const created: FileId;
declare const modeFile: FileId;
declare const binaryFile: FileId;
declare const version: FileVersion;
declare const attemptId: AttemptId;
declare const context: AuthorizedContext;
declare const source: CollaborativeSource;
declare const provider: ProviderAdapter;
declare const run: AgentRunRequest;
const batch: SourceTransaction = {scope,operationId,requestHash:hash,writerEpoch:1,operations:[
  {kind:'edit',fileIds:[first,second],update:new Uint8Array()},
  {kind:'rename',fileId:first,expectedVersion:version,path},
  {kind:'delete',fileId:second,expectedVersion:version},
  {kind:'create',fileId:created,path,blob:hash,encoding:'utf8',executable:false},
  {kind:'mode',fileId:modeFile,expectedVersion:version,executable:true},
  {kind:'replace_binary',fileId:binaryFile,expectedVersion:version,blob:hash},
]};
source.append(context,batch);
const ambiguous: ProviderLaunchOutcome = {kind:'unknown',attemptId,session:null,reason:'Acknowledgment lost'};
provider.start(context,{...run,attemptId});
// @ts-expect-error No source commit can be represented by an empty operation list.
const empty: SourceTransaction = {...batch,operations:[]};
// @ts-expect-error An edit must declare at least one affected file identity.
const emptyEdit: SourceTransaction = {...batch,operations:[{kind:'edit',fileIds:[],update:new Uint8Array()}]};
// @ts-expect-error An ambiguous native result must retain its platform attempt identity.
const unidentified: ProviderLaunchOutcome = {kind:'unknown',session:null,reason:'Acknowledgment lost'};
// @ts-expect-error Native launch cannot allocate its platform identity after starting.
provider.start(context,run);
