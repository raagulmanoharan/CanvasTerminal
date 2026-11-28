import type { SourceRevisionId, ExecutionRevisionId, ContextRevisionId, ProviderSessionId, AttemptId, RuntimeAdapter, ProviderAdapter } from '../src/index.ts';
declare const source: SourceRevisionId;
declare const execution: ExecutionRevisionId;
declare const context: ContextRevisionId;
declare const session: ProviderSessionId;
declare const attempt: AttemptId;
// @ts-expect-error Execution snapshots cannot stand in for authoritative source revisions.
const wrongSource: SourceRevisionId = execution;
// @ts-expect-error Context bundles do not identify execution filesystem contents.
const wrongExecution: ExecutionRevisionId = context;
// @ts-expect-error Provider sessions are not attempts or reusable operation identities.
const wrongAttempt: AttemptId = session;
// @ts-expect-error Attempt identity is not source identity.
const wrongSession: ProviderSessionId = attempt;
// @ts-expect-error Source and context provenance remain distinct.
const wrongContext: ContextRevisionId = source;
declare const runtime: RuntimeAdapter;
declare const provider: ProviderAdapter;
// @ts-expect-error Runtime entrypoints require authenticated server context and explicit target.
runtime.start({ argv:['echo','hello'], cwd:'.' });
// @ts-expect-error Provider starts require scope, checkpoint, context and attempt idempotency.
provider.start({ prompt:'Build it' });
