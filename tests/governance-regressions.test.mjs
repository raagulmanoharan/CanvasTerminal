import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBoard } from '../scripts/lib/delivery-policy.mjs';

const revisionA = 'a'.repeat(40), revisionB = 'b'.repeat(40);
function completed() {
  const card = {
    id: 'CID-T', title: 'Governance regression control', status: 'done', owner: 'F', reviewer: 'V', verifier: 'Q',
    dependsOn: [], scope: ['probe'], acceptanceCriteria: ['Observable behavior'], requiredChecks: ['acceptance'], liveRequirements: [],
    blocked: null, evidence: ['R', 'V', 'I'],
    review: { actor: 'V', commit: revisionA, decision: 'approved', evidenceId: 'R' },
    verification: { actor: 'Q', commit: revisionA, result: 'passed', evidenceId: 'V' }, integratedCommit: revisionA
  };
  const evidence = [['R', 'review', 'V'], ['V', 'verification', 'Q'], ['I', 'integration', 'L']].map(([id, kind, actor]) => ({
    id, kind, actor, cardId: 'CID-T', commit: revisionA, command: 'test command', result: 'passed', exitCode: 0, signal: null,
    boundary: 'local', environment: 'Node regression fixture', sourceDirty: false, truncated: false,
    checks: kind === 'review' ? ['code_review'] : ['acceptance'],
    artifacts: [{ path: 'report.txt', sha256: 'c'.repeat(64) }]
  }));
  return { schemaVersion: 1, revision: 1, metadata: { updatedAt: '' }, agents: ['L', 'F', 'V', 'Q'].map(id => ({ id })),
    columns: [], sprints: [], history: [], bugs: [], risks: [], cards: [card], gates: [], evidence };
}
function rejection(board, pattern) {
  const errors = validateBoard(board);
  assert.ok(errors.some(error => pattern.test(error)), `Expected ${pattern} rejection; observed ${JSON.stringify(errors)}`);
}

test('positive control: a consistent reviewed, verified, integrated increment remains valid', () => {
  assert.deepEqual(validateBoard(completed()), []);
});
test('BUG-002: passed evidence cannot contain a nonzero exit code', () => {
  const board = completed(); board.evidence.forEach(e => e.exitCode = 17);
  rejection(board, /exit.?code|non.?zero/i);
});
test('BUG-002: truncated output cannot qualify as complete passing evidence', () => {
  const board = completed(); board.evidence.forEach(e => e.truncated = true);
  rejection(board, /truncat/i);
});
test('BUG-003: an unclassified same-revision failure cannot be retried away', () => {
  const board = completed();
  const failure = { ...board.evidence[2], id: 'FAIL', result: 'failed', exitCode: 1 };
  board.evidence.push(failure); board.cards[0].evidence.push(failure.id);
  rejection(board, /unresolved|failed|retry|classif/i);
});
test('BUG-003: omitting a known failed record from attachments cannot hide it', () => {
  const board = completed();
  board.evidence.push({...board.evidence[2],id:'FAIL',result:'failed',exitCode:1});
  rejection(board, /unresolved failed/);
});
test('BUG-004: mock acceptance plus an unrelated live heartbeat does not satisfy live acceptance', () => {
  const board = completed(); board.cards[0].liveRequirements = ['e2b'];
  board.evidence.forEach(e => e.boundary = 'mock');
  const heartbeat = { ...board.evidence[2], id: 'LIVE', kind: 'check', boundary: 'live', liveBoundaries: ['e2b'], checks: ['heartbeat'] };
  board.evidence.push(heartbeat); board.cards[0].evidence.push(heartbeat.id);
  rejection(board, /live|boundar/i);
});
test('BUG-005: arbitrary unreviewed integrated source cannot reuse approvals from another revision', () => {
  const board = completed(); board.cards[0].integratedCommit = revisionB;
  board.evidence.find(e => e.id === 'I').commit = revisionB;
  rejection(board, /review.*integrat|integrat.*review|verified.*integrat|revision.*attest|review.*revision|candidate.*revision/i);
});
test('BUG-006: critical bug closure requires registered independent verification tied to fix evidence', () => {
  const board = completed();
  board.bugs.push({ id: 'BUG-X', title: 'Critical defect', owner: 'F', severity: 'S0', status: 'closed', blocks: ['CID-T'],
    fixCommit: revisionA, verification: { actor: 'unknown-person', result: 'passed' } });
  rejection(board, /BUG-X.*(verif|evidence|actor|revision|commit)|closed.*(verif|evidence)/i);
});

test('BUG-007: omitted or empty gate checks cannot pass vacuously', () => {
  for (const checks of [undefined, []]) {
    const board = completed();
    board.gates = [{ id:'G0', status:'passed', dependsOn:[], evidence:[], requiredChecks:checks, decision:{result:'pass',actor:'L',commit:revisionA} }];
    rejection(board, /G0.*required checks/);
  }
});
test('BUG-003: a failed run remains visible after independent classified verification', () => {
  const board = completed();
  const failure = { ...board.evidence[2], id:'FAIL', result:'failed', exitCode:1, resolution:{classification:'environment',reason:'Recorded host failure; independent clean rerun passed.',actor:'Q',evidenceId:'V'} };
  board.evidence.push(failure); board.cards[0].evidence.push('FAIL');
  assert.deepEqual(validateBoard(board), []);
  failure.resolution.actor = 'F';
  rejection(board, /unresolved failed/);
});
test('BUG-006: fix-matching independent bug verification is accepted, stale proof is not', () => {
  const board = completed();
  board.evidence.push({...board.evidence[1],id:'BUG-V',bugId:'BUG-X',checks:['regression:BUG-X']});
  const bug = {id:'BUG-X',title:'Fixed defect',owner:'F',severity:'S1',status:'closed',blocks:['CID-T'],regressionScenario:'regression:BUG-X',fixCommit:revisionA,verification:{actor:'Q',commit:revisionA,result:'passed',evidenceId:'BUG-V'}};
  board.bugs.push(bug);
  assert.deepEqual(validateBoard(board), []);
  bug.fixCommit = revisionB;
  rejection(board, /BUG-X.*fix-matching/);
});
test('a duplicate bug cannot discard severity or its blocked dependency', () => {
  const board = completed();
  board.bugs = [{id:'BUG-X',title:'Defect',owner:'F',severity:'S0',status:'duplicate',duplicateOf:'missing',blocks:['CID-T']}];
  rejection(board, /duplicate requires/);
});
