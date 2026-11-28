import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { transition, validateBoard, verifyArtifacts } from '../scripts/lib/delivery-policy.mjs';

// These synthetic records test workflow policy. They are not usability evidence,
// product acceptance, a customer study, or judgments about the actual Canvas IDE.
const commit = 'a'.repeat(40), staleCommit = 'b'.repeat(40);
const questions = ['collaboration', 'ux', 'multiplayer'];
function sprintBoard() {
  const gate = {
    id: 'G0', sprint: 'S0', status: 'passed', dependsOn: [], requiredChecks: ['sprint:S0'],
    liveRequirements: [], evidence: ['TECH'], decision: { result: 'pass', actor: 'L', commit },
    valueReview: { decision: 'proceed', actor: 'L', commit, answers: {} },
  };
  const record = (id, kind, checks) => ({
    id, kind, actor: 'V', cardId: gate.id, commit, command: 'synthetic policy fixture',
    environment: 'Synthetic fixture; no usability observation', result: 'passed',
    sourceDirty: false, exitCode: 0, signal: null, truncated: false, boundary: 'inspection', checks,
    artifacts: [{ path: `${id}.txt`, sha256: 'c'.repeat(64) }],
  });
  const board = {
    schemaVersion: 1, revision: 1, metadata: { updatedAt: '' },
    agents: ['L', 'F', 'V', 'Q'].map(id => ({ id })), columns: [], sprints: [], history: [], bugs: [], risks: [],
    gates: [gate], evidence: [record('TECH', 'verification', ['sprint:S0'])],
    cards: [{
      id: 'CID-S1', status: 'ready', owner: 'F', reviewer: 'V', verifier: 'Q', dependsOn: ['G0'],
      scope: ['bounded synthetic increment'], acceptanceCriteria: ['Observed behavior'],
      requiredChecks: ['acceptance'], evidence: [], blocked: null,
    }],
  };
  for (const question of questions) {
    const id = `REVIEW-${question}`;
    board.evidence.push(record(id, 'review', ['value_review:S0']));
    gate.evidence.push(id);
    gate.valueReview.answers[question] = {
      verdict: 'convincing', reason: `Synthetic ${question} conclusion; not an actual product judgment.`, evidenceIds: [id],
    };
  }
  return board;
}
const start = (board, id = 'CID-S1') => transition(board, { id, to: 'building', actor: 'L', expectedRevision: 1, reason: 'Synthetic policy progression check' });
function rejected(board, pattern = /value review/) {
  const errors = validateBoard(board);
  assert.ok(errors.some(error => pattern.test(error)), `Expected ${pattern}; observed ${JSON.stringify(errors)}`);
  assert.throws(() => start(board), pattern);
}

test('sprint value policy: technical checks alone cannot advance the next sprint', () => {
  const board = sprintBoard();
  delete board.gates[0].valueReview;
  board.gates[0].evidence = ['TECH'];
  board.evidence = board.evidence.filter(record => record.id === 'TECH');
  rejected(board);
});

test('sprint value policy: three recorded convincing reports permit normal progression', () => {
  const board = sprintBoard();
  assert.deepEqual(validateBoard(board), []);
  assert.equal(start(board).cards[0].status, 'building');
  assert.equal(board.cards[0].status, 'ready');
});

for (const boundary of ['local', 'live', 'inspection']) {
  test(`sprint value policy: a usable ${boundary} review is permitted`, () => {
    const board = sprintBoard();
    board.evidence.filter(record => record.kind === 'review').forEach(record => { record.boundary = boundary; });
    assert.deepEqual(validateBoard(board), []);
  });
}

for (const [name, change] of [
  ['stop decision', gate => { gate.valueReview.decision = 'stop'; }],
  ['missing review', gate => { gate.valueReview = null; }],
  ['unproven collaboration', gate => { gate.valueReview.answers.collaboration.verdict = 'unproven'; }],
  ['unconvincing UX', gate => { gate.valueReview.answers.ux.verdict = 'unconvincing'; }],
  ['missing multiplayer answer', gate => { delete gate.valueReview.answers.multiplayer; }],
  ['empty reason', gate => { gate.valueReview.answers.ux.reason = '  '; }],
  ['missing evidence references', gate => { gate.valueReview.answers.ux.evidenceIds = []; }],
  ['malformed evidence references', gate => { gate.valueReview.answers.ux.evidenceIds = 'REVIEW-ux'; }],
  ['different registered decision actor', gate => { gate.valueReview.actor = 'V'; }],
  ['unregistered decision actor', gate => { gate.valueReview.actor = 'unregistered'; }],
  ['stale review decision commit', gate => { gate.valueReview.commit = staleCommit; }],
  ['missing review decision commit', gate => { delete gate.valueReview.commit; }],
  ['missing sprint identity', gate => { delete gate.sprint; }],
]) {
  test(`sprint value policy rejects ${name}`, () => {
    const board = sprintBoard();
    change(board.gates[0]);
    rejected(board);
  });
}

for (const [name, change] of [
  ['missing report', (board, report) => { board.evidence = board.evidence.filter(record => record !== report); }],
  ['report attached to another gate', (board, report) => { report.cardId = 'G1'; }],
  ['report omitted from gate attachments', board => { board.gates[0].evidence = board.gates[0].evidence.filter(id => id !== 'REVIEW-ux'); }],
  ['non-review report', (board, report) => { report.kind = 'verification'; }],
  ['mock report', (board, report) => { report.boundary = 'mock'; }],
  ['stale report', (board, report) => { report.commit = staleCommit; }],
  ['report for another sprint', (board, report) => { report.checks = ['value_review:S1']; }],
  ['technical report without value review check', (board, report) => { report.checks = ['sprint:S0']; }],
  ['failed report', (board, report) => { report.result = 'failed'; report.exitCode = 1; }],
  ['blocked report', (board, report) => { report.result = 'blocked'; }],
  ['unrun report', (board, report) => { report.result = 'not_run'; }],
  ['dirty report', (board, report) => { report.sourceDirty = true; }],
  ['nonzero exit', (board, report) => { report.exitCode = 1; }],
  ['signalled report', (board, report) => { report.signal = 'SIGTERM'; }],
  ['truncated report', (board, report) => { report.truncated = true; }],
]) {
  test(`sprint value policy rejects ${name}`, () => {
    const board = sprintBoard();
    change(board, board.evidence.find(record => record.id === 'REVIEW-ux'));
    rejected(board);
  });
}

test('sprint value policy: a valid report cannot hide another referenced mock report', () => {
  const board = sprintBoard();
  board.evidence.push({ ...board.evidence.find(record => record.id === 'REVIEW-ux'), id: 'MOCK', boundary: 'mock' });
  board.gates[0].evidence.push('MOCK');
  board.gates[0].valueReview.answers.ux.evidenceIds.push('MOCK');
  rejected(board);
});

test('sprint value policy: one unproven answer leaves the prerequisite chain closed for every later sprint', () => {
  const board = sprintBoard(), nextCard = board.cards[0];
  board.gates[0].status = 'blocked';
  board.gates[0].decision = null;
  board.gates[0].valueReview.decision = 'stop';
  board.gates[0].valueReview.answers.ux.verdict = 'unproven';
  board.cards = [];
  for (let sprint = 1; sprint <= 9; sprint++) {
    board.cards.push({ ...nextCard, id: `CID-S${sprint}`, status: 'backlog', dependsOn: [`G${sprint - 1}`] });
    board.gates.push({ id: `G${sprint}`, sprint: `S${sprint}`, status: 'not_run', dependsOn: [`CID-S${sprint}`], requiredChecks: [`sprint:S${sprint}`], evidence: [], decision: null });
  }
  assert.deepEqual(validateBoard(board), []);
  for (const card of board.cards) {
    const candidate = structuredClone(board);
    candidate.cards.find(item => item.id === card.id).status = 'ready';
    assert.throws(() => start(candidate, card.id), new RegExp(`${card.id}: prerequisite ${card.dependsOn[0]} is not verified`));
  }
});

test('sprint value policy: a pending future review permits necessary work within the current sprint', () => {
  const board = sprintBoard();
  board.gates.push({ id: 'G1', sprint: 'S1', status: 'not_run', dependsOn: ['CID-S1'], requiredChecks: ['sprint:S1'], evidence: [], decision: null, valueReview: null });
  assert.deepEqual(validateBoard(board), []);
  assert.equal(start(board).cards[0].status, 'building');
});

test('sprint value policy: pending S0 review permits necessary architecture repair', () => {
  const board = sprintBoard();
  board.gates[0].status = 'blocked';
  board.gates[0].decision = null;
  board.gates[0].valueReview = null;
  board.cards[0].id = 'CID-S0-repair';
  board.cards[0].dependsOn = [];
  assert.deepEqual(validateBoard(board), []);
  assert.equal(start(board, 'CID-S0-repair').cards[0].status, 'building');
});

test('sprint value policy: referenced report files use the existing artifact verifier', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'canvas-value-policy-'));
  try {
    const board = sprintBoard();
    for (const record of board.evidence) {
      const content = `Synthetic policy fixture ${record.id}; not usability evidence.\n`;
      await writeFile(path.join(root, record.artifacts[0].path), content);
      record.artifacts[0].sha256 = createHash('sha256').update(content).digest('hex');
    }
    assert.deepEqual(validateBoard(board), []);
    assert.deepEqual(await verifyArtifacts(board, root), []);
    await writeFile(path.join(root, 'REVIEW-ux.txt'), 'Altered report');
    assert.match((await verifyArtifacts(board, root)).join('\n'), /REVIEW-ux.*digest mismatch/);
    await rm(path.join(root, 'REVIEW-multiplayer.txt'));
    assert.match((await verifyArtifacts(board, root)).join('\n'), /REVIEW-multiplayer.*ENOENT/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
