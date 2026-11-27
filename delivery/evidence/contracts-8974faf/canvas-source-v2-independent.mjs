import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const [targetArg, expectedCommit, outputArg] = process.argv.slice(2);
if (!targetArg || !/^[a-f0-9]{40}$/.test(expectedCommit ?? '') || !outputArg) {
  throw new Error('Usage: node canvas-source-v2-independent.mjs TARGET EXPECTED_COMMIT OUTPUT_DIR');
}
const target = resolve(targetArg), output = resolve(outputArg);
mkdirSync(output, { recursive: true });
const sha256 = value => createHash('sha256').update(value).digest('hex');
const records = [];
function command(name, argv, cwd = target) {
  const result = spawnSync(argv[0], argv.slice(1), { cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
  const record = { name, argv, cwd, exitCode: result.status, signal: result.signal, error: result.error?.message ?? null };
  const log = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const artifact = join(output, `${name}.log`);
  writeFileSync(artifact, log);
  Object.assign(record, { artifact, sha256: sha256(log) });
  records.push(record);
  return { ...record, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}
const baseline = {
  'packages/contracts/src/index.ts': '4c53d8b598c343dbcad9f36658bbcb3b7c367a3e21717534e3ec5426d335b55c',
  'packages/contracts/type-tests/identities.ts': '3b078e579b971e04d3b8996d0a9c8e4e1bbf877bad2b89aa3db89bbfb133a5c5',
  'packages/contracts/type-tests/transactions.ts': '04a914fc9d502cc4cb13f3baa6fc649ac16ecf1934f8f809bfb0db61a21764b4',
  'docs/architecture-contracts.md': '99015d3d8b1c8e8ecd9744cb376bd6b09441177a4d9929d8eb6c28733604d1bd',
};
const report = {
  schemaVersion: 1, task: 'CID-005', kind: 'independent-type-contract-verification', verifier: 'Q',
  createdAt: new Date().toISOString(), target, expectedCommit,
  baselineCommit: '3cc2548b354a5caf9be3b4c109881ffbc1f87f30',
  runner: { path: process.argv[1], sha256: sha256(readFileSync(process.argv[1])) },
  commands: records, compatibility: [], cases: [], passed: false,
  limits: [
    'Types and compiler assignability only; no source service, Yjs update, storage, transport, editor or projector was run.',
    'Nominal brands prevent accidental typed interchange; they do not authenticate JSON or defeat explicit assertions/any.',
    'Numeric bounds, scope equality, sequence continuity, receipt durability and byte-preserving rendering remain runtime proof obligations.',
    'Optional-never properties use the repository compiler settings; undefined-property and unknown-field rejection is a future wire validator obligation.',
    'No ARCH-02, ARCH-03, live-provider, isolation or release gate is passed by this report.',
  ],
};
let failure;
try {
  const revision = command('revision-before', ['git', 'rev-parse', 'HEAD']);
  const status = command('status-before', ['git', 'status', '--porcelain']);
  if (revision.exitCode !== 0 || status.exitCode !== 0 || revision.error || status.error) throw new Error('Repository inspection command failed');
  report.actualCommit = revision.stdout.trim();
  report.sourceDirtyBefore = status.stdout.length !== 0;
  if (report.actualCommit !== expectedCommit || report.sourceDirtyBefore) throw new Error('Candidate is not the exact clean frozen revision');
  report.environment = {
    node: process.version,
    typescript: JSON.parse(readFileSync(join(target, 'node_modules/typescript/package.json'), 'utf8')).version,
    compilerOptions: JSON.parse(readFileSync(join(target, 'packages/contracts/tsconfig.json'), 'utf8')).compilerOptions,
  };
  for (const [path, expectedSha256] of Object.entries(baseline)) {
    const actualSha256 = sha256(readFileSync(join(target, path)));
    report.compatibility.push({ path, expectedSha256, actualSha256, unchanged: expectedSha256 === actualSha256 });
  }
  if (report.compatibility.some(item => !item.unchanged)) throw new Error('Frozen v1 byte compatibility failed');

  const fixtures = join(output, 'fixtures');
  mkdirSync(fixtures, { recursive: true });
  writeFileSync(join(fixtures, 'package.json'), '{"type":"module","private":true}\n');
  const imports = `import type * as V1 from ${JSON.stringify(join(target, 'packages/contracts/src/index.ts'))};\nimport type * as V2 from ${JSON.stringify(join(target, 'packages/contracts/src/source-v2.ts'))};\n`;
  const common = imports + `
export declare const scope: V1.Scope;
export declare const fileA: V1.FileId;
export declare const fileB: V1.FileId;
export declare const version: V1.FileVersion;
export declare const hash: V1.Sha256;
export declare const path: V1.RelativePath;
export declare const operationId: V1.OperationId;
export declare const sourceId: V1.SourceRevisionId;
export declare const executionId: V1.ExecutionRevisionId;
export declare const checkpointId: V1.CheckpointId;
export declare const member: V1.AuthorizedContext;
export declare const projector: V2.AuthorizedProjectorContextV2;
export declare const projectorId: V1.Id<'source-projector'>;
export declare const source: V2.CollaborativeSourceV2;
export declare const legacySource: V1.CollaborativeSource;
export declare const acknowledger: V2.ProjectionAcknowledgerV2;
export declare const encoded: V2.SourceUpdateBase64V2;
export const revision: V1.SourceRevision = { id: sourceId, scope, sequence: 2, writerEpoch: 1 };
export const bytes = new Uint8Array([1, 2, 3]);
export const edit: Extract<V2.SourceOperationV2, { kind: 'edit' }> = { kind: 'edit', fileIds: [fileA, fileB], update: bytes };
export const client: V2.SourceSubmissionV2 = { schemaVersion: 2, scope, operationId, operations: [edit] };
export const trusted: V2.SourceTransactionV2 = { schemaVersion: 2, scope, operationId, operations: [edit], requestHash: hash, writerEpoch: 1 };
export const createText: V2.SourceCreateV2 = { kind: 'create', fileId: fileA, path, blob: hash, encoding: 'utf8', eol: 'crlf', executable: false };
export const createBinary: V2.SourceCreateV2 = { kind: 'create', fileId: fileB, path, blob: hash, encoding: 'binary', executable: false };
export const setEol: V2.SetEolV2 = { kind: 'set_eol', fileId: fileA, expectedVersion: version, expectedEolRevision: sourceId, eol: 'lf' };
export const textManifest: Extract<V2.ManifestFileV2, { encoding: 'utf8' }> = { id: fileA, path, version, blob: hash, bytes: 3, encoding: 'utf8', executable: false, eol: 'crlf', eolRevision: sourceId, utf8Bom: true };
export const binaryManifest: Extract<V2.ManifestFileV2, { encoding: 'binary' }> = { id: fileB, path, version, blob: hash, bytes: 3, encoding: 'binary', executable: false };
export const receipt: V1.SavedAcknowledgment = { operationId, revision, durability: 'committed' };
export const snapshot: V2.SourceSnapshotV2 = { schemaVersion: 2, scope, revision, update: bytes, files: [textManifest, binaryManifest], manifestHash: hash };
export const commit: V2.SourceCommitV2 = { schemaVersion: 2, receipt, update: bytes, files: [textManifest, binaryManifest], manifestHash: hash };
export const page: V2.SourceCommitPageV2 = { schemaVersion: 2, scope, afterSequence: 1, throughSequence: 2, headRevision: revision, commits: [commit] };
export const wireCommit: V2.SourceWireCommitV2 = { ...commit, update: encoded };
export const projection: V2.ProjectionAcknowledgmentV2 = { schemaVersion: 2, scope, revision, manifestHash: hash, state: 'projected' };
export const error: V2.SourceErrorV2 = { code: 'stale_source', retryable: false, message: 'Version changed' };
export const checkpoint: V2.CheckpointV2 = { schemaVersion: 2, id: checkpointId, scope, sourceRevision: sourceId, manifestHash: hash, files: [textManifest, binaryManifest], state: 'published' };
export const legacyTransaction: V1.SourceTransaction = { scope, operationId, requestHash: hash, writerEpoch: 1, operations: [{ kind: 'create', fileId: fileA, path, blob: hash, encoding: 'utf8', executable: false }] };
export const legacyCheckpoint: V1.Checkpoint = { id: checkpointId, scope, sourceRevision: sourceId, manifestHash: hash, files: [{ id: fileA, path, version, blob: hash, bytes: 3, encoding: 'utf8', executable: false }], state: 'published' };
`;
  writeFileSync(join(fixtures, 'common.ts'), common);
  const preamble = imports + `import * as f from './common.js';\n`;
  const positive = preamble + `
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
`;
  const negativeCases = [
    ['client-fence-variable', "const forged = { ...f.client, writerEpoch: 1 }; const rejected: V2.SourceSubmissionV2 = forged;"],
    ['client-hash-variable', "const forged = { ...f.client, requestHash: f.hash }; const rejected: V2.SourceSubmissionV2 = forged;"],
    ['trusted-is-not-client', "const rejected: V2.SourceSubmissionV2 = f.trusted;"],
    ['client-cannot-append', "f.source.append(f.member, f.client);"],
    ['schema-one', "const rejected: V2.SourceSubmissionV2 = { ...f.client, schemaVersion: 1 };"],
    ['missing-schema', "const rejected: V2.SourceSubmissionV2 = { scope: f.scope, operationId: f.operationId, operations: [f.edit] };"],
    ['empty-operation-batch', "const rejected: V2.SourceSubmissionV2 = { ...f.client, operations: [] };"],
    ['empty-preconditions', "const rejected: V2.SourceTransactionV2 = { ...f.trusted, preconditions: [] };"],
    ['unbranded-file-version', "const rejected: V2.ExactFilePreconditionV2 = { fileId: f.fileA, expectedVersion: 1 };"],
    ['text-create-needs-eol', "const rejected: V2.SourceCreateV2 = { kind: 'create', fileId: f.fileA, path: f.path, blob: f.hash, encoding: 'utf8', executable: false };"],
    ['binary-create-eol-variable', "const forged = { ...f.createBinary, encoding: 'binary' as const, eol: 'lf' as const }; const rejected: V2.SourceCreateV2 = forged;"],
    ['text-create-bom-variable', "const forged = { ...f.createText, encoding: 'utf8' as const, eol: 'lf' as const, utf8Bom: true }; const rejected: V2.SourceCreateV2 = forged;"],
    ['binary-create-bom-variable', "const forged = { ...f.createBinary, encoding: 'binary' as const, utf8Bom: false }; const rejected: V2.SourceCreateV2 = forged;"],
    ['unsupported-eol', "const rejected: V2.SetEolV2 = { ...f.setEol, eol: 'cr' };"],
    ['eol-missing-format-guard', "const rejected: V2.SetEolV2 = { kind: 'set_eol', fileId: f.fileA, expectedVersion: f.version, eol: 'lf' };"],
    ['eol-wrong-revision-domain', "const rejected: V2.SetEolV2 = { ...f.setEol, expectedEolRevision: f.executionId };"],
    ['text-manifest-needs-bom', "const { utf8Bom, ...incomplete } = f.textManifest; const rejected: V2.ManifestFileV2 = incomplete;"],
    ['text-manifest-needs-format-revision', "const { eolRevision, ...incomplete } = f.textManifest; const rejected: V2.ManifestFileV2 = incomplete;"],
    ['binary-manifest-bom-variable', "const forged = { ...f.binaryManifest, utf8Bom: false }; const rejected: V2.ManifestFileV2 = forged;"],
    ['binary-manifest-format-variable', "const forged = { ...f.binaryManifest, eolRevision: f.sourceId }; const rejected: V2.ManifestFileV2 = forged;"],
    ['wire-is-not-decoded', "const rejected: V2.SourceOperationV2 = { ...f.edit, update: f.encoded };"],
    ['bytes-are-not-wire', "const rejected: V2.SourceWireOperationV2 = f.edit;"],
    ['plain-base64-unvalidated', "const rejected: V2.SourceUpdateBase64V2 = 'AQID';"],
    ['decoded-snapshot-not-wire', "const rejected: V2.SourceWireSnapshotV2 = f.snapshot;"],
    ['wire-commit-not-decoded', "const rejected: V2.SourceCommitV2 = f.wireCommit;"],
    ['wire-page-cannot-mix-commits', "const rejected: V2.SourceWireCommitPageV2 = { ...f.page, commits: [f.wireCommit, f.commit] };"],
    ['projection-is-not-saved', "const rejected: V2.SourceCommitV2 = { ...f.commit, receipt: f.projection };"],
    ['saved-is-committed-only', "const rejected: V1.SavedAcknowledgment = { ...f.receipt, durability: 'projected' };"],
    ['snapshot-is-not-commit', "const rejected: V2.SourceCommitV2 = f.snapshot;"],
    ['page-needs-observed-head', "const { headRevision, ...incomplete } = f.page; const rejected: V2.SourceCommitPageV2 = incomplete;"],
    ['ready-needs-acknowledgment', "const rejected: V2.ProjectionStatusV2 = { schemaVersion: 2, scope: f.scope, sourceRevision: f.revision, state: 'ready', acknowledgment: null };"],
    ['failed-needs-error', "const rejected: V2.ProjectionStatusV2 = { schemaVersion: 2, scope: f.scope, sourceRevision: f.revision, state: 'failed', acknowledgment: null };"],
    ['member-is-not-projector', "f.acknowledger.acknowledge(f.member, f.projection);"],
    ['projector-needs-private-authority', "const rejected: V2.AuthorizedProjectorContextV2 = { projectorId: f.projectorId, scope: f.scope, capability: 'acknowledge_projection' };"],
    ['member-service-no-ack-method', "f.source.acknowledge(f.projector, f.projection);"],
    ['source-error-domain', "const rejected: V2.SourceErrorV2 = { code: 'provider_unavailable', retryable: false, message: 'Wrong domain' };"],
    ['v1-transaction-no-silent-upgrade', "const rejected: V2.SourceTransactionV2 = f.legacyTransaction;"],
    ['v1-checkpoint-no-silent-upgrade', "const rejected: V2.CheckpointV2 = f.legacyCheckpoint;"],
    ['checkpoint-retains-format', "const rejected: V2.CheckpointV2 = { ...f.checkpoint, files: f.legacyCheckpoint.files };"],
    ['replay-cursor-numeric', "const rejected: V2.SourceCommitsRequestV2 = { schemaVersion: 2, scope: f.scope, afterSequence: '2' };"],
  ];
  const compiler = join(target, 'node_modules/typescript/bin/tsc');
  function compile(name, source, expectation) {
    const path = join(fixtures, `${name}.ts`);
    const config = join(fixtures, `${name}.json`);
    writeFileSync(path, source);
    writeFileSync(config, JSON.stringify({ compilerOptions: report.environment.compilerOptions, files: [path] }, null, 2) + '\n');
    const result = command(name, [process.execPath, compiler, '--project', config, '--pretty', 'false']);
    const diagnostics = [...(result.stdout + result.stderr).matchAll(/([^\n]+)\((\d+),(\d+)\): error TS(\d+): ([^\n]+)/g)]
      .map(match => ({ file: match[1], line: Number(match[2]), column: Number(match[3]), code: Number(match[4]), message: match[5] }));
    const typeCodes = new Set([2322, 2345, 2353, 2741, 2739, 2339, 2740]);
    const expectedRejection = result.exitCode === 2 && !result.error && diagnostics.length > 0
      && diagnostics.every(item => item.file.endsWith(`${name}.ts`) && typeCodes.has(item.code));
    const passed = expectation === 'accept' ? result.exitCode === 0 && !result.error : expectedRejection;
    const record = { name, expectation, observedExitCode: result.exitCode, diagnostics, passed, fixture: path, fixtureSha256: sha256(source), log: result.artifact };
    report.cases.push(record);
    return passed;
  }
  if (!compile('positive-contract-and-v1-compatibility', positive, 'accept')) throw new Error('Positive compiler fixture failed; negative tests cannot qualify');
  for (const [name, code] of negativeCases) compile(`negative-${name}`, preamble + code + '\n', 'reject');
  report.fixtureCommon = { path: join(fixtures, 'common.ts'), sha256: sha256(common) };
  report.counts = { positive: 1, negative: negativeCases.length, passed: report.cases.filter(item => item.passed).length, total: report.cases.length };
  if (report.cases.some(item => !item.passed)) throw new Error('Independent compiler case failed its stated expectation');
  const repositoryTypecheck = command('repository-typecheck', ['npm', 'run', 'typecheck:contracts']);
  if (repositoryTypecheck.exitCode !== 0 || repositoryTypecheck.error) throw new Error('Repository contract typecheck failed');
  report.passed = true;
} catch (error) {
  failure = { name: error.name, message: error.message, stack: error.stack };
  report.failure = failure;
} finally {
  const revision = command('revision-after', ['git', 'rev-parse', 'HEAD']);
  const status = command('status-after', ['git', 'status', '--porcelain']);
  report.sourceDirtyAfter = status.stdout.length !== 0;
  report.revisionUnchanged = revision.exitCode === 0 && revision.stdout.trim() === expectedCommit;
  if (status.exitCode !== 0 || status.error || !report.revisionUnchanged || report.sourceDirtyAfter) {
    report.passed = false;
    report.finalStateFailure = 'Candidate state changed or could not be inspected';
  }
  report.completedAt = new Date().toISOString();
  const path = join(output, 'report.json');
  writeFileSync(path, JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ passed: report.passed, report: path, counts: report.counts, failure: report.failure?.message ?? null }) + '\n');
  process.exitCode = report.passed ? 0 : 1;
}
