import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { validateBoard } from './source/scripts/lib/delivery-policy.mjs';
import { summarizeModules, validateModuleMap } from './source/apps/delivery/modules.js';
import { generateProgress } from './source/scripts/progress.mjs';

const boardSource = await readFile(new URL('./source/delivery/board.json', import.meta.url), 'utf8');
const modulesSource = await readFile(new URL('./source/delivery/modules.json', import.meta.url), 'utf8');
const board = JSON.parse(boardSource), mapping = JSON.parse(modulesSource);
globalThis.progressText = await readFile(new URL('./source/docs/PROGRESS.md', import.meta.url), 'utf8');
const boardSha256 = createHash('sha256').update(boardSource).digest('hex');
const modulesSha256 = createHash('sha256').update(modulesSource).digest('hex');
const checks = [];
function check(name, operation) { operation(); checks.push({ name, result: 'passed' }); }
check('canonical exact board policy is valid without advancing any state', () => assert.deepEqual(validateBoard(board), []));
check('54 cards have 54 unique explicit assignments across 11 named modules', () => {
  const assigned = mapping.modules.flatMap(module => module.cardIds);
  assert.equal(mapping.modules.length, 11);
  assert.equal(assigned.length, 54);
  assert.equal(new Set(assigned).size, 54);
  assert.deepEqual([...assigned].sort(), board.cards.map(card => card.id).sort());
  validateModuleMap(board, mapping);
});
const modules = summarizeModules(board, mapping);
check('module totals derive from actual canonical states and preserve open native corruption', () => {
  assert.equal(board.revision, 92);
  assert.equal(modules.reduce((n, module) => n + module.total, 0), board.cards.length);
  assert.equal(modules.reduce((n, module) => n + module.done, 0), board.cards.filter(card => card.status === 'done').length);
  assert.equal(board.cards.filter(card => card.status === 'done').length, 7);
  assert.equal(modules.find(module => module.id === 'foundation').done, 7);
  assert.equal(modules.find(module => module.id === 'foundation').total, 8);
  assert.equal(board.cards.find(card => card.id === 'CID-007').status, 'building');
  const defect = board.bugs.find(bug => bug.id === 'BUG-061');
  assert.equal(defect.severity, 'S1');
  assert.equal(defect.status, 'open');
  assert.ok(modules.find(module => module.id === 'editor').defects.some(bug => bug.id === defect.id));
  assert.equal(board.gates.find(gate => gate.id === 'G0').status, 'blocked');
  assert.equal(board.gates.filter(gate => gate.status === 'passed').length, 0);
  assert.equal(board.gates.filter(gate => gate.valueReview != null).length, 0);
});
check('committed PROGRESS exactly matches generation from canonical board and explicit map', () => {
  const actual = generateProgress(board, mapping, { boardSha256, boardCommit: '5896182d9268d12e7a8f7ede744f59725e958168', boardDirty: false });
  assert.equal(actual, globalThis.progressText);
});

// Pure synthetic delivery-policy controls; no usability observation or product acceptance.
const fixture = structuredClone(board), gate = fixture.gates.find(item => item.id === 'G0');
const commit = 'a'.repeat(40);
Object.assign(gate, { status: 'passed', dependsOn: [], blocked: null, decision: { result: 'pass', actor: 'L', commit }, valueReview: null, evidence: ['SYNTHETIC-TECH'] });
const report = (id, kind, checks) => ({ id, cardId: gate.id, actor: 'V', kind, commit, result: 'passed', sourceDirty: false, exitCode: 0, signal: null, truncated: false, boundary: 'inspection', command: 'V pure synthetic policy probe', environment: 'Synthetic records only; no product/user study', checks, artifacts: [{ path: 'SYNTHETIC-NOT-AN-ACTUAL-REVIEW.txt', sha256: 'c'.repeat(64) }] });
fixture.evidence.push(report('SYNTHETIC-TECH', 'verification', ['sprint:S0']));
check('technical evidence alone cannot pass the sprint value boundary', () => assert.ok(validateBoard(fixture).some(error => error.includes('value review'))));
fixture.evidence.push(report('SYNTHETIC-REVIEW', 'review', ['value_review:S0']));
gate.evidence.push('SYNTHETIC-REVIEW');
gate.valueReview = { decision: 'proceed', actor: 'L', commit, answers: Object.fromEntries(['collaboration', 'ux', 'multiplayer'].map(question => [question, { verdict: 'convincing', reason: 'Synthetic recorded judgment solely for policy verification; not an actual product conclusion.', evidenceIds: ['SYNTHETIC-REVIEW'] }])) };
check('three accountable synthetic answers with exact attached usable inspection review pass only the policy boundary', () => assert.deepEqual(validateBoard(fixture), []));
check('unproven UX is rejected despite passing technical and other review answers', () => {
  const copy = structuredClone(fixture); copy.gates.find(item => item.id === 'G0').valueReview.answers.ux.verdict = 'unproven';
  assert.ok(validateBoard(copy).some(error => error.includes('value review ux')));
});
check('a valid report cannot hide any referenced mock report', () => {
  const copy = structuredClone(fixture), item = copy.gates.find(item => item.id === 'G0');
  copy.evidence.push({ ...report('SYNTHETIC-MOCK', 'review', ['value_review:S0']), boundary: 'mock' });
  item.evidence.push('SYNTHETIC-MOCK'); item.valueReview.answers.ux.evidenceIds.push('SYNTHETIC-MOCK');
  assert.ok(validateBoard(copy).some(error => error.includes('value review ux evidence SYNTHETIC-MOCK')));
});
check('a report belonging to another gate cannot qualify the review', () => {
  const copy = structuredClone(fixture); copy.evidence.find(item => item.id === 'SYNTHETIC-REVIEW').cardId = 'G1';
  assert.ok(validateBoard(copy).some(error => error.includes('value review')));
});
console.log(JSON.stringify({ role: 'V source review for CID-007; not sprint value approval', candidate: '2033203f9c2f3cd2dc6112cae855683b12da014c', nodeVersion: process.version, boardRevision: board.revision, boardSha256, modulesSha256, checks, moduleCounts: modules.map(({ id, total, done, active, status, defects }) => ({ id, total, done, active: active.length, status, unresolvedDefects: defects.map(item => item.id) })), boundary: 'Exact git source bytes in an isolated /tmp snapshot. Pure module/progress/policy inspection only. Policy controls are explicitly synthetic. No browser/server/provider/network/Docker/database or product acceptance fixture run. Artifact verifier and runtime/hosted tests remain Q-owned.' }, null, 2));
