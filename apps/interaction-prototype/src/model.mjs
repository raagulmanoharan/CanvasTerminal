export const STORAGE_KEY = 'canvas-terminal-interaction-v1';
export const DEMO_NOTICE = 'Interaction prototype · fixture data · no commands or agents execute';
export const PEOPLE = { alice: { name: 'Alice', initials: 'AL', role: 'owner' }, bob: { name: 'Bob', initials: 'BO', role: 'editor' }, viewer: { name: 'Viewer', initials: 'VI', role: 'viewer' } };
export const FILES = {
  api: { id: 'api', name: 'export.ts', path: 'src/api/export.ts', kind: 'file', content: "// Fixture file · read-only in this prototype\nexport async function exportOrders(filter) {\n  // Implement a filtered CSV response.\n  return { rows: [], contentType: 'text/csv' };\n}\n" },
  ui: { id: 'ui', name: 'Orders.tsx', path: 'src/views/Orders.tsx', kind: 'file', content: "// Fixture file · read-only in this prototype\nexport function Orders() {\n  return <OrdersTable filter=\"all\" />;\n}\n// Add an Export CSV action using the API sample.\n" },
  tests: { id: 'tests', name: 'orders.test.ts', path: 'test/orders.test.ts', kind: 'file', content: "// Fixture validation brief, not executed tests\n// Preserve active filters in the export.\n// Include Unicode, escaping and an empty result.\n// Confirm authorization before reading rows.\n" },
  brief: { id: 'brief', name: 'Feature brief', path: 'notes/csv-export.md', kind: 'note', content: '# Export the current view\n\nAlice + Claude: API and an immutable sample.\nBob + Codex: UI and validation using that exact sample.\n\nEach person starts their own card. Connect outputs as context; never launch a card by drawing an edge.\n' },
};
const fixtureLogs = (card) => [`${card.actor === 'terminal' ? 'Terminal' : card.actor === 'claude' ? 'Claude' : 'Codex'} · SIMULATED`, 'No shell or agent is connected.', '', `Task: ${card.task}`];
const input = (id, fileId) => ({ id, kind: 'file', sourceId: fileId, version: 1, accepted: true });
const newCard = (id, owner, actor, title, task, position) => ({ id, owner, controller: owner, controlEpoch: 1, actor, title, task, workspaceId: `fixture-workspace-${id}`, previewId: `fixture-preview-${id}`, generation: 1, tab: 'terminal', position, onCanvas: true, inputs: [], attempts: [], outputIds: [], capture: null, review: null, comments: [], scenario: 'normal', logs: [], });
export function initialState() {
  const a = newCard('api-card', 'alice', 'claude', 'Export API', 'Build the filtered CSV endpoint and publish a sample.', { x: 40, y: 70 });
  const b = newCard('ui-card', 'bob', 'codex', 'Export experience', 'Connect the API sample, then wire the UI and validation.', { x: 530, y: 70 });
  a.inputs = [input('input-api', 'api'), input('input-brief-a', 'brief')]; b.inputs = [input('input-ui', 'ui'), input('input-tests', 'tests')]; a.logs = fixtureLogs(a); b.logs = fixtureLogs(b);
  return { schemaVersion: 1, nextId: 1, perspective: 'alice', selectedId: a.id, cards: [a, b], resources: [], edges: [], artifacts: {}, fileVersions: Object.fromEntries(Object.keys(FILES).map(k => [k, 1])), teamVersion: 1, activity: [{ id: 'welcome', text: 'Starter scenario loaded. Alice and Bob are fictional demo roles.' }], view: 'canvas' };
}
const clone = value => structuredClone(value);
const cardFor = (s, id) => { const c = s.cards.find(c => c.id === id); if (!c) throw new Error('That demo card is no longer available.'); return c; };
const editable = s => { if (s.perspective === 'viewer') throw new Error('Viewer perspective is read-only. Switch to Alice or Bob to explore controls.'); };
const controlled = (s, c) => { editable(s); if (c.controller !== s.perspective) throw new Error(`${PEOPLE[c.controller].name} controls this card. Switch perspective or ask its controller to transfer control.`); };
const active = c => c.attempts.at(-1);
export const attemptState = c => active(c)?.observedOutcome ?? active(c)?.state ?? 'ready';
const busy = c => ['running', 'awaiting_approval'].includes(attemptState(c));
const logActivity = (s, text) => { s.activity.unshift({ id: `activity-${s.nextId++}`, text }); s.activity = s.activity.slice(0, 40); };
const allowedDecision = (s, c) => { editable(s); if (s.perspective !== 'alice' && active(c)?.initiatedBy !== s.perspective) throw new Error('Only the demo attempt initiator or room owner Alice can make this decision.'); };
export const latestOutput = (s, sourceId) => { const c = s.cards.find(c => c.id === sourceId); return c?.outputIds.length ? s.artifacts[c.outputIds.at(-1)] : null; };
export function inputInfo(s, i) {
  if (i.kind === 'file') { const f = FILES[i.sourceId]; return { name: f?.name ?? 'Unavailable fixture file', version: i.version, newer: (s.fileVersions[i.sourceId] ?? 0) > i.version, pending: !f, detail: `${f?.path ?? ''} · fixture v${i.version}` }; }
  const a = i.artifactId ? s.artifacts[i.artifactId] : null, latest = latestOutput(s, i.sourceId);
  return { name: a?.fileName ?? 'Producer output', version: a?.version ?? null, newer: !!latest && latest.id !== a?.id, pending: !a, detail: a ? `${a.producerTitle} · fixture v${a.version}` : latest ? 'Output available: select it explicitly.' : 'Waiting for the producer to publish output.' };
}
export function readiness(s, c) {
  if (s.perspective === 'viewer') return { canRun: false, reason: 'Viewer perspective is read-only.' };
  if (c.controller !== s.perspective) return { canRun: false, reason: `Controlled by ${PEOPLE[c.controller].name}.` };
  if (busy(c)) return { canRun: false, reason: 'An identified demo attempt is already active.' };
  if (active(c)?.state === 'unknown' && !active(c)?.observedOutcome) return { canRun: false, reason: 'Inspect the existing simulated outcome before starting another attempt.' };
  if (c.inputs.some(i => inputInfo(s, i).pending)) return { canRun: false, reason: 'Select the required published output before running this card.' };
  return { canRun: true, needsAcceptance: c.inputs.some(i => !i.accepted), reason: 'Ready for your explicit Run.' };
}
function hasPath(s, from, to, seen = new Set()) { if (from === to) return true; if (seen.has(from)) return false; seen.add(from); return s.edges.filter(e => e.source === from).some(e => hasPath(s, e.target, to, seen)); }
function makeCapture(c) {
  const a = active(c), version = c.outputIds.length + 1;
  return { id: `fixture-artifact-${c.id}-v${version}`, version, workspaceId: c.workspaceId, producerAttemptId: a.id, producerTitle: c.title, fileName: c.actor === 'codex' ? 'validation-notes.md' : 'orders-sample.csv', content: c.actor === 'codex' ? '# Fixture validation notes\nUI uses the selected API sample.\nSuggested checks: filtering, escaping, Unicode and empty output.\nNo test command was executed.\n' : `id,customer,total,status\n1001,Ada Lovelace,240,paid\n1002,Renée Chen,96,pending\n# fixture sample v${version}; no command was executed\n`, fixture: true };
}
export function reduce(state, action) {
  const s = clone(state);
  if (action.type === 'PERSPECTIVE') { if (!Object.hasOwn(PEOPLE, action.value)) throw new Error('Unknown demo perspective.'); s.perspective = action.value; return s; }
  if (action.type === 'SELECT') { s.selectedId = action.id; return s; }
  if (action.type === 'VIEW') { s.view = action.value === 'list' ? 'list' : 'canvas'; return s; }
  if (action.type === 'ADD_WORK') {
    editable(s); if (s.cards.length >= 30) throw new Error('This interaction demo is limited to 30 work cards. Reset to explore another arrangement.'); const actor = ['terminal', 'claude', 'codex'].includes(action.actor) ? action.actor : 'terminal', n = s.nextId++, id = `work-${n}`;
    const c = newCard(id, s.perspective, actor, actor === 'terminal' ? 'New terminal task' : `${actor === 'claude' ? 'Claude' : 'Codex'} task`, 'Explore a separate fixture workspace.', action.position ?? { x: 140 + n * 35, y: 460 + n * 35 });
    c.logs = fixtureLogs(c); s.cards.push(c); s.selectedId = id; logActivity(s, `${PEOPLE[s.perspective].name} created ${c.title} in its own fixture workspace.`); return s;
  }
  if (action.type === 'ADD_RESOURCE') { editable(s); if (s.resources.length >= 50) throw new Error('This demo is limited to 50 context cards.'); if (!Object.hasOwn(FILES, action.fileId)) throw new Error('Unknown fixture file.'); const id = `resource-${s.nextId++}`; s.resources.push({ id, fileId: action.fileId, position: action.position ?? { x: 70, y: 550 } }); return s; }
  if (action.type === 'MOVE') { editable(s); const c = s.cards.find(c => c.id === action.id) ?? s.resources.find(c => c.id === action.id); if (c && Number.isFinite(action.position?.x) && Number.isFinite(action.position?.y)) c.position = { x: action.position.x, y: action.position.y }; return s; }
  const c = action.cardId ? cardFor(s, action.cardId) : null;
  if (action.type === 'TAB') { if (['terminal', 'preview', 'changes'].includes(action.value)) c.tab = action.value; return s; }
  if (action.type === 'ATTACH_FILE') { controlled(s, c); if (!Object.hasOwn(FILES, action.fileId)) throw new Error('Unknown fixture file.'); if (!c.inputs.some(i => i.kind === 'file' && i.sourceId === action.fileId)) c.inputs.push({ id: `input-${s.nextId++}`, kind: 'file', sourceId: action.fileId, version: s.fileVersions[action.fileId], accepted: true }); logActivity(s, `Pinned ${FILES[action.fileId].name} to ${c.title}; no run started.`); return s; }
  if (action.type === 'CONNECT') {
    editable(s); const target = cardFor(s, action.target), resource = s.resources.find(r => r.id === action.source);
    if (resource) {
      controlled(s, target);
      if (s.edges.some(e => e.source === resource.id && e.target === target.id)) return state;
      let selected = target.inputs.find(i => i.kind === 'file' && i.sourceId === resource.fileId);
      if (!selected) { selected = { id: `input-${s.nextId++}`, kind: 'file', sourceId: resource.fileId, version: s.fileVersions[resource.fileId], accepted: true }; target.inputs.push(selected); }
      s.edges.push({ id: `edge-${s.nextId++}`, source: resource.id, target: target.id, inputId: selected.id }); logActivity(s, `Connected ${FILES[resource.fileId].name} as pinned context. No run started.`); return s;
    }
    const source = cardFor(s, action.source);
    if (source.id === target.id || hasPath(s, target.id, source.id)) throw new Error('This would create a dependency cycle. Choose a different card.');
    if (s.edges.some(e => e.source === source.id && e.target === target.id)) return state;
    const output = latestOutput(s, source.id), id = `input-${s.nextId++}`;
    target.inputs.push({ id, kind: 'artifact', sourceId: source.id, artifactId: output?.id ?? null, version: output?.version ?? null, accepted: false });
    s.edges.push({ id: `edge-${s.nextId++}`, source: source.id, target: target.id, inputId: id }); logActivity(s, `Connected ${source.title} to ${target.title} as context. ${PEOPLE[target.controller].name} must explicitly run the recipient.`); return s;
  }
  if (action.type === 'REMOVE_INPUT') { controlled(s, c); c.inputs = c.inputs.filter(i => i.id !== action.inputId); s.edges = s.edges.filter(e => e.inputId !== action.inputId); return s; }
  if (action.type === 'UPDATE_INPUT') { controlled(s, c); const i = c.inputs.find(i => i.id === action.inputId); if (!i) throw new Error('Input not found.'); if (i.kind === 'artifact') { const a = latestOutput(s, i.sourceId); if (!a) throw new Error('The producer has not published output.'); i.artifactId = a.id; i.version = a.version; i.accepted = false; } else { i.version = s.fileVersions[i.sourceId]; i.accepted = true; } logActivity(s, `Selected a newer input for ${c.title}. Existing attempt context is unchanged.`); return s; }
  if (action.type === 'ACCEPT_INPUT') { controlled(s, c); if (c.inputs.some(i => inputInfo(s, i).pending)) throw new Error('Select published output before accepting it.'); c.inputs.forEach(i => { i.accepted = true; }); logActivity(s, `Accepted ${c.title}'s selected input. No run started.`); return s; }
  if (action.type === 'RUN') {
    controlled(s, c); if (busy(c)) return state;
    const r = readiness(s, c); if (!r.canRun) throw new Error(r.reason); if (r.needsAcceptance && !action.accept) throw new Error('Accept the displayed handoff input before Run.');
    if (action.accept) c.inputs.forEach(i => { i.accepted = true; });
    if (c.attempts.length >= 100) throw new Error('This fixture card has reached its 100-attempt demo limit. Reset the demo to start over.');
    const number = c.attempts.length + 1, id = `fixture-attempt-${c.id}-${number}`, contextId = `fixture-context-${c.id}-${number}`;
    c.attempts.push({ id, contextId, number, initiatedBy: s.perspective, state: 'running', inputs: clone(c.inputs), workspaceId: c.workspaceId, generation: c.generation, scenario: c.scenario, approved: false, baseTeamVersion: s.teamVersion });
    c.capture = null; c.review = null; c.logs = [...fixtureLogs(c), '', `Fixture attempt ${number} started by ${PEOPLE[s.perspective].name}.`, `${c.inputs.length} input(s) pinned to ${contextId}.`, 'Simulating the selected task…']; logActivity(s, `${PEOPLE[s.perspective].name} explicitly started ${c.title} (${id}).`); return s;
  }
  if (action.type === 'COMPLETE') {
    if (!active(c) || active(c).id !== action.attemptId || active(c).state !== 'running') return state;
    const a = active(c);
    if (a.scenario === 'approval' && !a.approved) { a.state = 'awaiting_approval'; c.logs.push('Fixture action needs approval: inspect project files.'); return s; }
    if (a.scenario === 'failure') { a.state = 'failed'; c.logs.push('Simulated task failure. No output was published.'); logActivity(s, `${c.title} reached the simulated failure state.`); return s; }
    if (a.scenario === 'unknown') { a.state = 'unknown'; c.logs.push('Simulated connection loss. Outcome unknown; do not restart blindly.'); return s; }
    a.state = 'succeeded'; c.capture = makeCapture(c); c.logs.push('Simulation complete. A fixture output is ready to publish.', 'No code, shell command or agent was executed.'); logActivity(s, `${c.title} completed its simulated step. Its recipient was not started.`); return s;
  }
  if (action.type === 'PUBLISH') { controlled(s, c); if (!c.capture || attemptState(c) !== 'succeeded') throw new Error('Complete a simulated step before publishing output.'); const a = clone(c.capture); s.artifacts[a.id] = a; c.outputIds.push(a.id); c.capture = null; logActivity(s, `Published ${a.fileName} fixture v${a.version}. Existing consumer inputs remain pinned.`); return s; }
  if (action.type === 'APPROVE') { allowedDecision(s, c); if (active(c)?.state !== 'awaiting_approval') throw new Error('No simulated approval is pending.'); active(c).approved = true; active(c).state = 'running'; c.logs.push(`Demo approval recorded by ${PEOPLE[s.perspective].name}.`); return s; }
  if (action.type === 'CANCEL') { allowedDecision(s, c); if (!busy(c)) throw new Error('No simulated attempt is active.'); active(c).state = 'cancelled'; c.logs.push('Demo cancellation recorded; no process existed.'); return s; }
  if (action.type === 'INSPECT') { allowedDecision(s, c); if (active(c)?.state !== 'unknown') throw new Error('No unknown simulated outcome needs inspection.'); active(c).observedOutcome = 'succeeded'; c.capture = makeCapture(c); c.logs.push('Fixture inspection confirmed the existing attempt completed. The unknown observation is retained; no new run started.'); return s; }
  if (action.type === 'SCENARIO') { controlled(s, c); if (!['normal', 'approval', 'failure', 'unknown'].includes(action.value)) throw new Error('Unknown fixture scenario.'); c.scenario = action.value; return s; }
  if (action.type === 'TRANSFER') { controlled(s, c); if (!['alice', 'bob'].includes(action.to)) throw new Error('Choose a human demo controller.'); c.controller = action.to; c.controlEpoch++; logActivity(s, `Explicitly transferred ${c.title} control to ${PEOPLE[action.to].name}.`); return s; }
  if (action.type === 'COMMENT') { editable(s); const text = String(action.text ?? '').trim().slice(0, 1000); if (!text) return state; c.comments.push({ id: `comment-${s.nextId++}`, by: s.perspective, text }); logActivity(s, `${PEOPLE[s.perspective].name} added a local demo comment to ${c.title}.`); return s; }
  if (action.type === 'REMOVE_VIEW') { editable(s); c.onCanvas = false; logActivity(s, `Removed ${c.title}'s canvas view; its fixture attempts remain in the list.`); return s; }
  if (action.type === 'RESTORE_VIEW') { editable(s); c.onCanvas = true; return s; }
  if (action.type === 'PREPARE_REVIEW') { editable(s); if (attemptState(c) !== 'succeeded') throw new Error('Finish a simulated step before reviewing changes.'); c.review = { id: `fixture-review-${s.nextId++}`, teamVersion: s.teamVersion, accepted: false }; return s; }
  if (action.type === 'REVIEW_ACCEPT') { editable(s); if (!c.review || c.review.teamVersion !== s.teamVersion) throw new Error('Review is stale: a demo teammate changed the fixture. Prepare a new review; nothing was applied.'); c.review.accepted = true; logActivity(s, `${PEOPLE[s.perspective].name} accepted the local demo review for ${c.title}. No source files were written.`); return s; }
  if (action.type === 'TEAM_EDIT') { editable(s); s.teamVersion++; s.fileVersions.api++; logActivity(s, 'Simulated a teammate edit. Existing inputs and attempts remain pinned; open reviews may be stale.'); return s; }
  throw new Error('Unknown prototype action.');
}

export function restore(raw) {
  if (!raw) return { state: initialState(), recovered: false };
  try {
    if (raw.length > 1_000_000) throw new Error('Demo record is too large.');
    const s = JSON.parse(raw);
    if (s.schemaVersion !== 1 || !Object.hasOwn(PEOPLE, s.perspective) || !Array.isArray(s.cards) || s.cards.length > 30 || !s.cards.length || !Array.isArray(s.resources) || s.resources.length > 50 || !Array.isArray(s.edges) || s.edges.length > 100 || !s.artifacts || !s.fileVersions || !Array.isArray(s.activity) || !Number.isSafeInteger(s.nextId) || s.nextId < 1) throw new Error('Invalid demo record.');
    const ids = new Set();
    for (const c of s.cards) {
      if (typeof c.id !== 'string' || ids.has(c.id) || !['alice','bob'].includes(c.owner) || !['alice', 'bob'].includes(c.controller) || !['terminal','claude','codex'].includes(c.actor) || !Array.isArray(c.inputs) || c.inputs.length > 50 || !Array.isArray(c.attempts) || c.attempts.length > 100 || !Array.isArray(c.outputIds) || !Array.isArray(c.comments) || !Array.isArray(c.logs) || typeof c.title !== 'string' || typeof c.task !== 'string' || typeof c.workspaceId !== 'string' || typeof c.previewId !== 'string' || !Number.isFinite(c.position?.x) || !Number.isFinite(c.position?.y) || !['terminal','preview','changes'].includes(c.tab) || !['normal','approval','failure','unknown'].includes(c.scenario)) throw new Error('Invalid demo card.');
      const validInput = i => i && typeof i.id === 'string' && typeof i.accepted === 'boolean' && (i.kind === 'file' ? Object.hasOwn(FILES, i.sourceId) && Number.isInteger(i.version) && i.version > 0 : i.kind === 'artifact' && typeof i.sourceId === 'string' && (i.artifactId === null || typeof i.artifactId === 'string'));
      if (c.inputs.some(i => !validInput(i)) || c.logs.some(x => typeof x !== 'string') || c.comments.some(x => !Object.hasOwn(PEOPLE, x.by) || typeof x.text !== 'string') || c.attempts.some(a => typeof a.id !== 'string' || typeof a.contextId !== 'string' || !Object.hasOwn(PEOPLE, a.initiatedBy) || !['running','awaiting_approval','succeeded','failed','cancelled','unknown'].includes(a.state) || !Array.isArray(a.inputs) || a.inputs.some(i => !validInput(i)))) throw new Error('Invalid nested demo data.');
      ids.add(c.id);
    }
    const sources = new Set([...ids, ...s.resources.map(r => r.id)]);
    if (!Number.isSafeInteger(s.teamVersion) || s.teamVersion < 1 || Object.keys(FILES).some(id => !Number.isSafeInteger(s.fileVersions[id]) || s.fileVersions[id] < 1) || s.edges.some(e => !sources.has(e.source) || !ids.has(e.target)) || s.resources.some(r => !Object.hasOwn(FILES, r.fileId) || !Number.isFinite(r.position?.x) || !Number.isFinite(r.position?.y)) || s.activity.some(x => typeof x.text !== 'string')) throw new Error('Invalid demo connection.');
    for (const a of Object.values(s.artifacts)) if (!a || typeof a.id !== 'string' || typeof a.fileName !== 'string' || typeof a.content !== 'string' || typeof a.producerTitle !== 'string' || typeof a.producerAttemptId !== 'string' || !Number.isInteger(a.version)) throw new Error('Invalid fixture output.');
    return { state: s, recovered: false };
  } catch { return { state: initialState(), recovered: true }; }
}
