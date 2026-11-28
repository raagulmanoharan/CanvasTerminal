import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';

export const STATES = ['backlog', 'ready', 'building', 'review', 'verification', 'ready_to_merge', 'done'];
export const TRANSITIONS = {
  backlog: ['ready'], ready: ['building', 'backlog'], building: ['review', 'backlog'],
  review: ['building', 'verification'], verification: ['building', 'ready_to_merge'],
  ready_to_merge: ['building', 'done'], done: ['building'],
};
const sha = value => typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
const list = value => Array.isArray(value) ? value : [];
const text = value => typeof value === 'string' && value.trim().length > 0;
const passed = record => record?.status === 'done' || record?.status === 'passed';
const usable = record => record?.result === 'passed' && record.sourceDirty === false && record.exitCode === 0 && record.signal === null && record.truncated === false;

export function validateBoard(board) {
  const errors = [];
  if (!board || typeof board !== 'object' || Array.isArray(board)) return ['Board must be an object.'];
  if (board.schemaVersion !== 1) errors.push('Unsupported schemaVersion.');
  if (!Number.isSafeInteger(board.revision) || board.revision < 1) errors.push('revision must be a positive integer.');
  for (const key of ['cards', 'gates', 'agents', 'evidence', 'bugs', 'risks', 'columns', 'sprints', 'history']) {
    if (!Array.isArray(board[key])) errors.push(`${key} must be an array.`);
  }
  if (errors.length) return errors;
  const agents = new Set(board.agents.map(a => a.id));
  const nodes = new Map();
  const evidence = new Map();
  for (const item of [...board.cards, ...board.gates]) {
    if (!item || !text(item.id)) { errors.push('Every card and gate needs an id.'); continue; }
    if (nodes.has(item.id)) errors.push(`Duplicate id: ${item.id}.`);
    nodes.set(item.id, item);
    if (!Array.isArray(item.dependsOn)) errors.push(`${item.id}: dependsOn must be an array.`);
  }
  for (const item of board.evidence) {
    if (!item || !text(item.id)) { errors.push('Evidence needs an id.'); continue; }
    if (evidence.has(item.id)) errors.push(`Duplicate evidence id: ${item.id}.`);
    evidence.set(item.id, item);
    if (!sha(item.commit)) errors.push(`${item.id}: evidence requires a full commit hash.`);
    if (!agents.has(item.actor)) errors.push(`${item.id}: unknown evidence actor.`);
    if (!['passed', 'failed', 'blocked', 'not_run'].includes(item.result)) errors.push(`${item.id}: invalid evidence result.`);
    if (!['local', 'live', 'mock', 'inspection'].includes(item.boundary)) errors.push(`${item.id}: invalid boundary.`);
    if (typeof item.sourceDirty !== 'boolean') errors.push(`${item.id}: sourceDirty must explicitly identify uncommitted source.`);
    if (!text(item.command) || !text(item.environment)) errors.push(`${item.id}: command and environment are required.`);
    if (!Array.isArray(item.checks) || !item.checks.length) errors.push(`${item.id}: check identifiers are required.`);
    if (item.result === 'passed') {
      if (item.exitCode !== 0 || item.signal !== null) errors.push(`${item.id}: passing evidence requires exit code zero and no signal.`);
      if (item.truncated !== false) errors.push(`${item.id}: passing evidence requires explicitly untruncated output.`);
    }
    if (!Array.isArray(item.artifacts) || !item.artifacts.length) errors.push(`${item.id}: artifacts are required.`);
    for (const artifact of list(item.artifacts)) {
      if (!text(artifact.path) || path.isAbsolute(artifact.path) || artifact.path.split(/[\\/]/).includes('..') || /^[a-z]+:/i.test(artifact.path)) errors.push(`${item.id}: artifact must be repository-relative.`);
      if (!/^[a-f0-9]{64}$/.test(artifact.sha256 ?? '')) errors.push(`${item.id}: artifact requires a SHA-256 digest.`);
    }
  }
  for (const [id, item] of nodes) {
    for (const dep of list(item.dependsOn)) if (!nodes.has(dep)) errors.push(`${id}: missing dependency ${dep}.`);
  }
  const visiting = new Set(), visited = new Set();
  function visit(id) {
    if (visiting.has(id)) { errors.push(`Dependency cycle at ${id}.`); return; }
    if (visited.has(id) || !nodes.has(id)) return;
    visiting.add(id);
    for (const dep of list(nodes.get(id).dependsOn)) visit(dep);
    visiting.delete(id); visited.add(id);
  }
  for (const id of nodes.keys()) visit(id);

  function evidenceFor(item) {
    const result = [];
    for (const id of list(item.evidence)) {
      const record = evidence.get(id);
      if (!record) errors.push(`${item.id}: missing evidence ${id}.`);
      else if (record.cardId !== item.id) errors.push(`${item.id}: evidence ${id} belongs to ${record.cardId}.`);
      else result.push(record);
    }
    return result;
  }
  function completion(item, records, commit) {
    const qualifying = records.filter(e => usable(e) && e.commit === commit);
    for (const check of list(item.requiredChecks)) {
      if (!qualifying.some(e => list(e.checks).includes(check))) errors.push(`${item.id}: missing passing ${check} evidence for exact integrated commit.`);
      for (const boundary of list(item.liveRequirements)) {
        if (!qualifying.some(e => list(e.checks).includes(check) && e.boundary === 'live' && list(e.liveBoundaries).includes(boundary))) errors.push(`${item.id}: live boundary ${boundary} is unverified for ${check}.`);
      }
    }
    for (const failure of board.evidence.filter(e => e.cardId === item.id && e.result === 'failed' && list(e.checks).some(check => list(item.requiredChecks).includes(check)))) {
      const resolution = failure.resolution, proof = evidence.get(resolution?.evidenceId);
      const failedChecks = list(failure.checks).filter(check => list(item.requiredChecks).includes(check));
      if (!resolution || !['fixed','environment','expected_failure'].includes(resolution.classification) || !text(resolution.reason) || !agents.has(resolution.actor) || resolution.actor === item.owner || !usable(proof) || proof.kind !== 'verification' || proof.actor !== resolution.actor || proof.cardId !== item.id || proof.commit !== commit || !records.includes(proof) || !failedChecks.every(check => list(proof.checks).includes(check))) errors.push(`${item.id}: unresolved failed evidence ${failure.id}; independent classification and matching verification are required.`);
    }
    for (const bug of board.bugs) {
      if (['S0','S1'].includes(bug.severity) && !['closed','duplicate'].includes(bug.status) && list(bug.blocks).includes(item.id)) errors.push(`${item.id}: blocked by ${bug.id}.`);
    }
  }
  function sprintValueReview(gate, records) {
    const review = gate.valueReview;
    if (!review || review.decision !== 'proceed' || !agents.has(review.actor) || review.actor !== gate.decision?.actor || review.commit !== gate.decision?.commit) errors.push(`${gate.id}: value review requires a proceed decision by the gate decision actor at the exact gate commit.`);
    if (!text(gate.sprint)) errors.push(`${gate.id}: value review requires a sprint identifier.`);
    for (const question of ['collaboration', 'ux', 'multiplayer']) {
      const answer = review?.answers?.[question];
      if (!answer || answer.verdict !== 'convincing' || !text(answer.reason) || !list(answer.evidenceIds).length) {
        errors.push(`${gate.id}: value review ${question} requires a convincing answer, reason and review evidence.`);
        continue;
      }
      for (const id of answer.evidenceIds) {
        const report = records.find(record => record.id === id);
        if (!report || !usable(report) || report.kind !== 'review' || report.commit !== gate.decision?.commit || !['local', 'live', 'inspection'].includes(report.boundary) || !text(gate.sprint) || !list(report.checks).includes(`value_review:${gate.sprint}`)) errors.push(`${gate.id}: value review ${question} evidence ${id} must be an attached usable non-mock review for this sprint and exact gate commit.`);
      }
    }
  }
  for (const card of board.cards) {
    if (!card || !text(card.id)) continue;
    if (!STATES.includes(card.status)) errors.push(`${card.id}: invalid status.`);
    for (const role of ['owner','reviewer','verifier']) if (!agents.has(card[role])) errors.push(`${card.id}: unknown ${role}.`);
    if (card.owner === card.reviewer || card.owner === card.verifier) errors.push(`${card.id}: builder cannot review or verify own card.`);
    if (!list(card.acceptanceCriteria).length || !list(card.requiredChecks).length) errors.push(`${card.id}: acceptance criteria and required checks are mandatory.`);
    if (card.status !== 'backlog') {
      if (!list(card.scope).length) errors.push(`${card.id}: active work requires an explicit change scope.`);
      for (const dep of list(card.dependsOn)) if (!passed(nodes.get(dep))) errors.push(`${card.id}: prerequisite ${dep} is not verified.`);
    }
    if (card.blocked && !['reason','owner','nextAction','since'].every(k => text(card.blocked[k]))) errors.push(`${card.id}: blocker requires reason, owner, nextAction and since.`);
    if (card.blocked && card.status === 'done') errors.push(`${card.id}: a blocked card cannot be done.`);
    const records = evidenceFor(card);
    if (['verification','ready_to_merge','done'].includes(card.status)) {
      const r = card.review, record = evidence.get(r?.evidenceId);
      if (!r || r.actor !== card.reviewer || r.decision !== 'approved' || !sha(r.commit) || !record || record.kind !== 'review' || record.actor !== r.actor || record.commit !== r.commit || record.result !== 'passed' || record.cardId !== card.id || record.sourceDirty !== false || !list(card.evidence).includes(r.evidenceId)) errors.push(`${card.id}: valid independent review evidence required.`);
    }
    if (['ready_to_merge','done'].includes(card.status)) {
      const v = card.verification, record = evidence.get(v?.evidenceId);
      if (!v || v.actor !== card.verifier || v.result !== 'passed' || !sha(v.commit) || !record || record.kind !== 'verification' || record.actor !== v.actor || record.commit !== v.commit || record.result !== 'passed' || record.cardId !== card.id || record.sourceDirty !== false || !list(card.evidence).includes(v.evidenceId)) errors.push(`${card.id}: valid independent verification evidence required.`);
      if (card.review?.commit !== v?.commit) errors.push(`${card.id}: review and verification refer to different revisions.`);
    }
    if (card.status === 'done') {
      if (!sha(card.integratedCommit)) errors.push(`${card.id}: integrated commit required.`);
      if (card.review?.commit !== card.integratedCommit || card.verification?.commit !== card.integratedCommit) errors.push(`${card.id}: review and verification must attest the exact integrated revision.`);
      completion(card, records, card.integratedCommit);
      if (!records.some(e => e.kind === 'integration' && e.result === 'passed' && e.commit === card.integratedCommit && !e.sourceDirty)) errors.push(`${card.id}: integrated result has not been tested.`);
    }
  }
  for (const column of board.columns) {
    if (Number.isInteger(column.wipLimit) && board.cards.filter(c => c.status === column.id && !c.blocked).length > column.wipLimit) errors.push(`${column.id}: work-in-progress limit exceeded.`);
  }
  for (const gate of board.gates) {
    if (!['not_run','passed','failed','blocked'].includes(gate.status)) errors.push(`${gate.id}: invalid gate status.`);
    if (!list(gate.requiredChecks).length) errors.push(`${gate.id}: gate requires nonempty required checks.`);
    const records = evidenceFor(gate);
    if (gate.status === 'passed') {
      if (['G7','G8','G9'].includes(gate.id) && board.bugs.some(b => ['S0','S1'].includes(b.severity) && !['closed','duplicate'].includes(b.status))) errors.push(`${gate.id}: open critical/high defects block release.`);
      for (const dep of list(gate.dependsOn)) if (!passed(nodes.get(dep))) errors.push(`${gate.id}: prerequisite ${dep} is not verified.`);
      if (!gate.decision || gate.decision.result !== 'pass' || !sha(gate.decision.commit) || !agents.has(gate.decision.actor)) errors.push(`${gate.id}: explicit versioned gate decision required.`);
      completion(gate, records, gate.decision?.commit);
      sprintValueReview(gate, records);
    }
  }
  for (const bug of board.bugs) {
    if (!text(bug.id) || !text(bug.title) || !agents.has(bug.owner)) errors.push('Bug needs id, title, and owner.');
    if (!['S0','S1','S2','S3'].includes(bug.severity)) errors.push(`${bug.id}: invalid severity.`);
    if (bug.status === 'closed') {
      const v = bug.verification, record = evidence.get(v?.evidenceId);
      if (!sha(bug.fixCommit) || !v || !agents.has(v.actor) || v.actor === bug.owner || v.result !== 'passed' || v.commit !== bug.fixCommit || !usable(record) || record.kind !== 'verification' || record.actor !== v.actor || record.commit !== bug.fixCommit || record.bugId !== bug.id || !list(record.checks).includes(bug.regressionScenario)) errors.push(`${bug.id}: closure needs fix-matching evidence from a registered independent verifier.`);
    }
    if (bug.status === 'duplicate') {
      const original = board.bugs.find(b => b.id === bug.duplicateOf);
      if (!original || original.id === bug.id || original.status === 'duplicate' || original.severity > bug.severity || !list(bug.blocks).every(id => list(original.blocks).includes(id))) errors.push(`${bug.id}: duplicate requires a canonical bug preserving severity and blocked dependencies.`);
    }
  }
  return [...new Set(errors)];
}

export async function verifyArtifacts(board, repositoryRoot) {
  const errors = [], root = await realpath(repositoryRoot);
  for (const e of list(board.evidence)) for (const artifact of list(e.artifacts)) {
    try {
      const file = await realpath(path.resolve(root, artifact.path));
      if (!file.startsWith(root + path.sep)) throw new Error('outside repository');
      const digest = createHash('sha256').update(await readFile(file)).digest('hex');
      if (digest !== artifact.sha256) throw new Error('digest mismatch');
    } catch (error) { errors.push(`${e.id}: ${artifact.path}: ${error.message}`); }
  }
  return errors;
}

export function transition(board, { id, to, actor, expectedRevision, reason, now = new Date().toISOString() }) {
  if (actor !== 'L') throw new Error('Only the lead can update canonical status.');
  if (expectedRevision !== board.revision) throw new Error('Stale board revision. Refresh before updating.');
  if (!text(reason)) throw new Error('A transition reason is required.');
  const next = structuredClone(board), card = next.cards.find(c => c.id === id);
  if (!card) throw new Error(`Unknown card ${id}.`);
  if (!TRANSITIONS[card.status]?.includes(to)) throw new Error(`Invalid transition ${card.status} → ${to}.`);
  if (card.blocked) throw new Error('Resolve the blocker before transitioning.');
  if (['building','ready_to_merge','done'].includes(to) && board.bugs.some(b => b.severity === 'S0' && !['closed','duplicate'].includes(b.status))) throw new Error('Critical defect: new implementation and merges are halted.');
  const from = card.status;
  card.status = to; next.revision++; next.metadata.updatedAt = now;
  next.history.push({ at: now, actor, id, from, to, reason });
  const errors = validateBoard(next);
  if (errors.length) throw new Error(errors.join('\n'));
  return next;
}

export function summarize(board) {
  return {
    revision: board.revision,
    cards: board.cards.length,
    statuses: Object.fromEntries(STATES.map(s => [s, board.cards.filter(c => c.status === s).length])),
    blocked: board.cards.filter(c => c.blocked).length,
    gates: Object.fromEntries(['not_run','passed','failed','blocked'].map(s => [s, board.gates.filter(g => g.status === s).length])),
    openBugs: board.bugs.filter(b => !['closed','duplicate'].includes(b.status)).length,
    openRisks: board.risks.filter(r => r.status === 'open').length,
  };
}
