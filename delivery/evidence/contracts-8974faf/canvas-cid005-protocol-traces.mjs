// Independent, hand-authored protocol reasoning. This is not a history adapter,
// a source service, or an execution of product undo/redo behavior.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [targetArg, commit, output] = process.argv.slice(2);
const target = resolve(targetArg);
const protocol = readFileSync(join(target, 'docs/source-protocol-v2.md'), 'utf8');
const packet = readFileSync(join(target, 'docs/proofs/ARCH-02-implementation-packet.md'), 'utf8');
const sha256 = value => createHash('sha256').update(value).digest('hex');
assert.ok(protocol.includes("history entry's current guarded EOL revision"));
assert.ok(protocol.includes('Advance the next eligible undo **or redo**'));
assert.ok(protocol.includes('A failed or stale action changes neither history position nor any guard.'));
assert.ok(protocol.includes('including another tab of the same user'));
assert.ok(packet.includes('proved local lineage restoration'));
const equalityAccepts = row => row.currentEolRevision === row.expectedEolRevision
  && row.currentFileVersion === row.expectedFileVersion;
const traces = [
  {
    id: 'successive-local-undo-redo',
    premise: 'One file; no foreign EOL operation; each successful inverse restores the adjacent entry lineage.',
    rows: [
      { action: 'L1 LF→CRLF', currentEolRevision: 'R0', expectedEolRevision: 'R0', commits: 'R1', resultEol: 'crlf' },
      { action: 'L2 CRLF→LF', currentEolRevision: 'R1', expectedEolRevision: 'R1', commits: 'R2', resultEol: 'lf' },
      { action: 'undo L2', currentEolRevision: 'R2', expectedEolRevision: 'R2', commits: 'R3', resultEol: 'crlf', lineageEffect: 'R3 restores the locally owned R1 state; L1 undo guard advances R1→R3.' },
      { action: 'undo L1', currentEolRevision: 'R3', expectedEolRevision: 'R3', commits: 'R4', resultEol: 'lf', lineageEffect: 'L1 active redo guard is R4.' },
      { action: 'redo L1', currentEolRevision: 'R4', expectedEolRevision: 'R4', commits: 'R5', resultEol: 'crlf', lineageEffect: 'R5 restores the locally owned state preceding L2; L2 redo guard advances R3→R5.' },
      { action: 'redo L2', currentEolRevision: 'R5', expectedEolRevision: 'R5', commits: 'R6', resultEol: 'lf' },
    ],
  },
  {
    id: 'repeat-single-local-action',
    premise: 'Each new inverse has a new operation ID; active guard follows the exact committed local inverse.',
    rows: [
      { action: 'L1', currentEolRevision: 'R0', expectedEolRevision: 'R0', commits: 'R1', resultEol: 'crlf' },
      { action: 'undo L1 #1', currentEolRevision: 'R1', expectedEolRevision: 'R1', commits: 'R2', resultEol: 'lf' },
      { action: 'redo L1 #1', currentEolRevision: 'R2', expectedEolRevision: 'R2', commits: 'R3', resultEol: 'crlf' },
      { action: 'undo L1 #2', currentEolRevision: 'R3', expectedEolRevision: 'R3', commits: 'R4', resultEol: 'lf' },
      { action: 'redo L1 #2', currentEolRevision: 'R4', expectedEolRevision: 'R4', commits: 'R5', resultEol: 'crlf' },
    ],
  },
  {
    id: 'foreign-same-value-between-local-actions',
    premise: 'Foreign operation ID F is not owned by this dispatcher, even if authored by the same user in another tab.',
    rows: [
      { action: 'L1 LF→CRLF', currentEolRevision: 'R0', expectedEolRevision: 'R0', commits: 'R1', resultEol: 'crlf' },
      { action: 'foreign F CRLF→CRLF', currentEolRevision: 'R1', expectedEolRevision: 'R1', commits: 'R2', resultEol: 'crlf', foreign: true },
      { action: 'L2 CRLF→LF', currentEolRevision: 'R2', expectedEolRevision: 'R2', commits: 'R3', resultEol: 'lf' },
      { action: 'undo L2', currentEolRevision: 'R3', expectedEolRevision: 'R3', commits: 'R4', resultEol: 'crlf', lineageEffect: 'Restores foreign R2 lineage; L1 undo guard must remain R1.' },
      { action: 'undo L1', currentEolRevision: 'R4', expectedEolRevision: 'R1', reject: true, resultEol: 'crlf' },
    ],
  },
  {
    id: 'foreign-aba-between-local-actions',
    premise: 'A foreign away-and-back sequence is a formatting-intent barrier despite equal final EOL and bytes.',
    rows: [
      { action: 'L1 LF→CRLF', currentEolRevision: 'R0', expectedEolRevision: 'R0', commits: 'R1', resultEol: 'crlf' },
      { action: 'foreign F1 CRLF→LF', currentEolRevision: 'R1', expectedEolRevision: 'R1', commits: 'R2', resultEol: 'lf', foreign: true },
      { action: 'foreign F2 LF→CRLF', currentEolRevision: 'R2', expectedEolRevision: 'R2', commits: 'R3', resultEol: 'crlf', foreign: true },
      { action: 'L2 CRLF→LF', currentEolRevision: 'R3', expectedEolRevision: 'R3', commits: 'R4', resultEol: 'lf' },
      { action: 'undo L2', currentEolRevision: 'R4', expectedEolRevision: 'R4', commits: 'R5', resultEol: 'crlf', lineageEffect: 'Restores foreign R3 lineage; L1 undo guard must remain R1.' },
      { action: 'undo L1', currentEolRevision: 'R5', expectedEolRevision: 'R1', reject: true, resultEol: 'crlf' },
    ],
  },
  {
    id: 'foreign-race-after-local-lineage-check',
    premise: 'The server still checks exact format revision after the dispatcher selects an eligible R3 guard.',
    rows: [
      { action: 'undo L1 after foreign same-value race R3→R4', currentEolRevision: 'R4', expectedEolRevision: 'R3', reject: true, resultEol: 'crlf' },
    ],
  },
  {
    id: 'peer-text-and-stale-file-version',
    premise: 'Text advances FileVersion but preserves EOL lineage; inverse uses fresh current FileVersion.',
    rows: [
      { action: 'inverse after peer text with refreshed file guard', currentEolRevision: 'R1', expectedEolRevision: 'R1', currentFileVersion: 2, expectedFileVersion: 2, commits: 'R3', resultEol: 'lf' },
      { action: 'inverse prepared before peer text', currentEolRevision: 'R1', expectedEolRevision: 'R1', currentFileVersion: 2, expectedFileVersion: 1, reject: true, resultEol: 'crlf' },
    ],
  },
];
for (const trace of traces) {
  for (const row of trace.rows) {
    row.currentFileVersion ??= 1;
    row.expectedFileVersion ??= 1;
    const accepts = equalityAccepts(row);
    assert.equal(accepts, !row.reject, `${trace.id}: ${row.action}`);
    if (row.reject) {
      assert.equal(row.commits, undefined);
      row.historyEffect = 'No committed inverse; retain position and all guards, show stale_source conflict.';
    }
    row.expectedServerOutcome = accepts ? 'guard equality admits this aspect' : 'stale_source';
  }
}
const originalLiteralGuard = { ...traces[0].rows[3], expectedEolRevision: 'R1' };
assert.equal(equalityAccepts(originalLiteralGuard), false, 'Original literal guard rejects a valid adjacent local undo chain');
const unsafeSameValueRefresh = { ...traces[2].rows.at(-1), expectedEolRevision: 'R4' };
assert.equal(equalityAccepts(unsafeSameValueRefresh), true, 'An unsafe head refresh would erase the foreign same-value barrier');
const unsafeAbaRefresh = { ...traces[3].rows.at(-1), expectedEolRevision: 'R5' };
assert.equal(equalityAccepts(unsafeAbaRefresh), true, 'An unsafe head refresh would erase the foreign ABA barrier');
const report = {
  schemaVersion: 1, commit, verifier: 'Q', regression: 'BUG-023', passed: true,
  classification: 'Normative contract clarification verified by explicit symbolic protocol traces; no runtime implementation exists in this packet.',
  boundary: 'Independent protocol reasoning only. Hand-authored traces check guard equality and document completeness, not a real dispatcher, CRDT, editor, durable receipt, or peer connection.',
  sourceHashes: [
    { path: 'docs/source-protocol-v2.md', sha256: sha256(protocol) },
    { path: 'docs/proofs/ARCH-02-implementation-packet.md', sha256: sha256(packet) },
  ],
  traces,
  negativeControls: [
    { id: 'old-original-revision-rule', observed: 'Rejects the second purely local undo; detects BUG-023 original specification failure.' },
    { id: 'unsafe-equal-value-refresh', observed: 'Would accept across a foreign same-value operation; explicitly disallowed by the amendment.' },
    { id: 'unsafe-aba-refresh', observed: 'Would accept across foreign away-and-back intent; explicitly disallowed by the amendment.' },
  ],
  runtimeAcceptanceRequired: ['Real ordered per-file history and command interception', 'Real exact local operation receipt correlation', 'Real foreign operation ID classification', 'Race with foreign EOL after guard selection', 'Failed receipt leaves history unchanged'],
};
writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
process.stdout.write(JSON.stringify({ passed: true, output, traceCount: traces.length, rowCount: traces.reduce((n, trace) => n + trace.rows.length, 0), boundary: report.boundary }) + '\n');
