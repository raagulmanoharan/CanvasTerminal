import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const target = '/workspace/canvas-ide-integration';
const commit = '8974faf771a18393bbee69cd738af6bed4ce49c2';
const output = '/tmp/canvas-cid005-verification-8974faf.json';
const sha256 = value => createHash('sha256').update(value).digest('hex');
const artifact = path => ({ path, sha256: sha256(readFileSync(path)) });
const commands = [];
function run(name, argv) {
  const result = spawnSync(argv[0], argv.slice(1), { cwd: target, encoding: 'utf8', timeout: 60000 });
  const log = `/tmp/canvas-cid005-final-${name}.log`;
  writeFileSync(log, `${result.stdout ?? ''}${result.stderr ?? ''}`);
  commands.push({ name, argv, cwd: target, exitCode: result.status, signal: result.signal, error: result.error?.message ?? null, artifact: artifact(log) });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0);
  return result.stdout;
}
assert.equal(run('revision', ['git', 'rev-parse', 'HEAD']).trim(), commit);
assert.equal(run('status', ['git', 'status', '--porcelain']), '');
const typesPath = '/tmp/canvas-cid005-independent-8974faf/report.json';
const types = JSON.parse(readFileSync(typesPath, 'utf8'));
assert.equal(types.expectedCommit, commit);
assert.equal(types.actualCommit, commit);
assert.equal(types.passed, true);
assert.equal(types.sourceDirtyBefore, false);
assert.equal(types.sourceDirtyAfter, false);
assert.equal(types.revisionUnchanged, true);
assert.deepEqual(types.counts, { positive: 1, negative: 40, passed: 41, total: 41 });
const checkPath = '/tmp/canvas-cid005-independent-8974faf-check.log';
const check = readFileSync(checkPath, 'utf8');
assert.match(check, /ℹ tests 73\n/);
assert.match(check, /ℹ pass 73\n/);
assert.match(check, /ℹ fail 0\n/);
assert.match(check, /Board valid: 52 cards, 10 gates/);
assert.match(check, /Delivery UI built in dist\/delivery/);
const tracesPath = '/tmp/canvas-cid005-protocol-traces-8974faf.json';
const traces = JSON.parse(readFileSync(tracesPath, 'utf8'));
assert.equal(traces.commit, commit);
assert.equal(traces.passed, true);
const board = JSON.parse(run('board-regression', [process.execPath, '/tmp/canvas-cid005-board-regression.mjs', target]));
assert.equal(board.passed, true);
const sourcePaths = [
  'packages/contracts/src/source-v2.ts', 'packages/contracts/type-tests/source-v2.ts',
  'docs/source-protocol-v2.md', 'docs/proofs/ARCH-02-implementation-packet.md',
  'tests/delivery-policy.test.mjs', 'delivery/board.json', 'packages/contracts/tsconfig.json',
];
const sourceHashes = sourcePaths.map(path => ({ path, sha256: sha256(readFileSync(join(target, path))) }));
for (const item of traces.sourceHashes) {
  assert.equal(sourceHashes.find(source => source.path === item.path).sha256, item.sha256);
}
const priorCandidate = '/tmp/canvas-cid005-integration-d897803-check.txt';
const staleCheckout = '/tmp/canvas-cid005-stale-main-check.txt';
for (const path of [priorCandidate, staleCheckout]) assert.match(readFileSync(path, 'utf8'), /52 !== 51/);
assert.match(readFileSync(priorCandidate, 'utf8'), /canvas-ide-integration\/tests\/delivery-policy/);
assert.match(readFileSync(staleCheckout, 'utf8'), /canvas-ide\/tests\/delivery-policy/);
const historical = '/tmp/canvas-cid005-independent-230ef49/report.json';
const initialReview = '/tmp/canvas-cid005-review-230ef49-initial.json';
const report = {
  schemaVersion: 1, cardId: 'CID-005', verifier: 'Q',
  verifiedCommit: commit, repository: target, verifiedAt: new Date().toISOString(),
  decision: 'passed_bounded_type_contract_acceptance', sourceDirty: false,
  environment: { ...types.environment, npm: run('npm-version', ['npm', '--version']).trim(), operatingSystem: process.platform,
    permissions: 'Permitted additional network capability used for child-process and local HTTP test operations; no external service or credential used.' },
  checks: [
    { id: 'acceptance:CID-005', command: `node /tmp/canvas-source-v2-independent.mjs ${target} ${commit} /tmp/canvas-cid005-independent-8974faf`,
      exitCode: 0, result: 'passed', counts: types.counts, evidence: artifact(typesPath),
      observation: 'One valid program compiled; forty independent unannotated invalid programs each exited 2 with only intended target type diagnostics. Repository typecheck also exited 0.' },
    { id: 'integration:check', command: 'npm run check > /tmp/canvas-cid005-independent-8974faf-check.log 2>&1', cwd: target,
      exitCode: 0, result: 'passed', evidence: artifact(checkPath),
      executionObservation: { tool: 'exec_command then write_stdin', sessionId: 64285, terminalExitCode: 0 },
      summary: 'Board/evidence validation, 38-definition evaluation catalog validation, contract typecheck, 73/73 Node cases, delivery dashboard build. No product runtime acceptance.' },
    { id: 'regression:BUG-022', command: `node /tmp/canvas-cid005-board-regression.mjs ${target}`, exitCode: 0, result: 'passed',
      evidence: commands.find(command => command.name === 'board-regression').artifact, observation: board },
    { id: 'regression:BUG-023', command: `node /tmp/canvas-cid005-protocol-traces.mjs ${target} ${commit} ${tracesPath}`, exitCode: 0, result: 'passed',
      evidence: artifact(tracesPath), traceCount: 6, traceRows: 25,
      observation: 'Independent symbolic reasoning of the amended normative rules, with old-literal-guard and unsafe same-value/ABA refresh negative controls. Not product runtime execution.' },
  ],
  compatibility: types.compatibility,
  sourceHashes,
  protocolReview: {
    result: 'No remaining concrete type/interface contradiction identified in the bounded packet.',
    checks: [
      'Untrusted submissions cannot choose fences or logical hashes; trusted append and wire-decoded shapes remain separate.',
      'Text creation requires EOL but forbids caller BOM through variables; manifests retain EOL revision/BOM, and binary manifests reject text metadata.',
      'Snapshots and replay pages retain source identities and complete manifests; saved receipts remain distinct from projection acknowledgments.',
      'Projection acknowledgments require the separate nominally branded internal projector capability; no member acknowledgment mutation is exposed.',
      'The normative EOL history amendment advances adjacent undo and redo guards only through exact committed local lineage; foreign same-value and ABA intent remain barriers.',
      'Existing v1 imports are preserved. Runtime validators, numeric constraints, authorization, CRDT admission, atomic publication and durability are expressly deferred.'
    ],
  },
  bugsVerified: [
    { id: 'BUG-022', owner: 'L', independentlyVerifiedBy: 'Q', qualifyingCommit: commit, result: 'fixed',
      originalCandidate: 'd89780323659e6b700fef507325190ab0b7ff95d', firstFixCommit: '230ef490919926e4cbfcbaff1f9a5f48afef1e24',
      classification: 'Integration regression: static canonical-card count expected 51 after CID-005 introduced card 52.',
      originalFailure: artifact(priorCandidate), regression: 'regression:BUG-022' },
    { id: 'BUG-023', owner: 'L', independentlyVerifiedBy: 'Q', qualifyingCommit: commit, result: 'fixed_contract_clarification',
      originalCandidate: '230ef490919926e4cbfcbaff1f9a5f48afef1e24', originalReview: artifact(initialReview),
      classification: 'Normative specification gap: literal original EOL revision blocks successive local undo and repeat cycles. Not an observed defect in an implemented runtime.',
      regression: 'regression:BUG-023' },
  ],
  retainedPriorObservations: [
    { classification: 'confirmed_integration_regression_fixed', commit: 'd89780323659e6b700fef507325190ab0b7ff95d', reportedExitCode: 1,
      observedBy: 'L (also independently observed by V)', artifact: artifact(priorCandidate), disposition: 'BUG-022; build not reached after 72/73 tests.' },
    { classification: 'wrong_checkout_diagnostic', commitPrefix: '0cae876', reportedExitCode: 1,
      observedBy: 'L; Q independently inspected stack path and assertion', artifact: artifact(staleCheckout),
      disposition: 'The stale main checkout repeated the old 51-card assertion; not a second source contract regression and not evidence about the frozen v2 candidate.' },
    { classification: 'historical_type_only_pass_not_gate_approval', commit: '230ef490919926e4cbfcbaff1f9a5f48afef1e24',
      artifact: artifact(historical), disposition: '41 compiler cases passed; superseded for acceptance because BUG-023 documentation clarification was still outstanding.' },
  ],
  commands,
  verifierArtifacts: [
    '/tmp/canvas-source-v2-independent.mjs', '/tmp/canvas-cid005-board-regression.mjs',
    '/tmp/canvas-cid005-protocol-traces.mjs', '/tmp/canvas-cid005-aggregate.mjs',
  ].map(artifact),
  limits: types.limits.concat([
    'Protocol traces are hand-authored conformance reasoning with equality assertions; they do not execute a real source history dispatcher or prove receipt correlation.',
    'The delivery dashboard browser suite was not rerun because this packet changes no UI behavior.',
    'No source or board was modified by Q. Local test artifacts/build output were generated. Status authority and release decisions remain with the lead.',
  ]),
};
assert.equal(run('final-revision', ['git', 'rev-parse', 'HEAD']).trim(), commit);
assert.equal(run('final-status', ['git', 'status', '--porcelain']), '');
writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
process.stdout.write(JSON.stringify({ passed: true, output, sha256: sha256(readFileSync(output)), commit }) + '\n');
