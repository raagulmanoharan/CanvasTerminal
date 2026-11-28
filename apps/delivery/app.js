import { prerequisiteText, summarizeModules, validateModuleMap } from "./modules.js";

const $ = (id) => document.getElementById(id);
const STAGES = ["backlog", "ready", "building", "review", "verification", "ready_to_merge", "done"];
const ACTIVE = new Set(["building", "review", "verification", "ready_to_merge"]);
const VIEWS = new Set(["board", "gates", "register"]);
const state = { board: null, modules: null, boardSource: null, modulesSource: null, view: "board", loading: false, opener: null };
const configuredUrl = (name, fallback = "") => document.querySelector(`meta[name="delivery-${name}-url"]`)?.content || fallback;
const boardUrl = configuredUrl("board", "api/board");
const modulesUrl = configuredUrl("modules", "api/modules");
const attributionUrl = configuredUrl("attribution");

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined && text !== null) result.textContent = String(text);
  return result;
}

function label(value) {
  return String(value ?? "Not recorded").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function valueText(value) {
  if (value === undefined || value === null || value === "") return "Not recorded";
  return typeof value === "object" ? JSON.stringify(value, null, 2) : String(value);
}

function list(value) { return Array.isArray(value) ? value : []; }
function agentName(id) { return state.board.agents.find((agent) => agent.id === id)?.name ?? id ?? "Unassigned"; }
function sprintFor(id) { return state.board.sprints.find((sprint) => sprint.id === id); }
function stageName(id) { return state.board.columns.find((column) => column.id === id)?.label ?? label(id); }

function badge(status) {
  const known = ["passed", "failed", "blocked", "done", "building", "running", "review", "verification"].includes(status) ? status : "default";
  return node("span", `status-badge status-${known}`, label(status));
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Update time not recorded";
  return `Updated ${new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(date)} UTC`;
}

function validateBoard(board) {
  if (!board || board.schemaVersion !== 1 || !board.metadata || typeof board.metadata !== "object") throw new Error("The delivery record has an unsupported schema.");
  for (const key of ["columns", "cards", "agents", "sprints", "gates", "bugs", "risks", "evidence"]) {
    if (!Array.isArray(board[key])) throw new Error(`The delivery record is missing its ${key} list.`);
  }
  if (STAGES.some((id) => !board.columns.some((column) => column.id === id))) throw new Error("The delivery record does not define all seven workflow stages.");
  if (board.cards.some((card) => !card.id || typeof card.title !== "string" || !STAGES.includes(card.status))) throw new Error("The delivery record contains a card with an invalid identity or stage.");
  return board;
}

async function sha256(source) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function validateSnapshot(snapshot, board, boardSha256, modulesSha256) {
  if (snapshot?.schemaVersion !== 1 || !/^[a-f0-9]{40}$/.test(snapshot.sourceCommit) || typeof snapshot.sourceDirty !== "boolean" || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(snapshot.repository)) throw new Error("The published snapshot attribution is invalid.");
  if (snapshot.boardRevision !== board.revision || snapshot.boardSha256 !== boardSha256 || snapshot.modulesSha256 !== modulesSha256) throw new Error("The published snapshot files do not match their saved attribution. A deployment may be updating; try Refresh again.");
  return snapshot;
}

async function loadBoard() {
  if (state.loading) return;
  state.loading = true;
  $("refresh").disabled = true;
  $("refresh").setAttribute("aria-busy", "true");
  $("load-error").hidden = true;
  if (!state.board) $("loading").hidden = false;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const read = async (url, name) => {
      const response = await fetch(url, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error(`The ${name} endpoint returned HTTP ${response.status}.`);
      return response.text();
    };
    const [boardSource, modulesSource, snapshotSource] = await Promise.all([read(boardUrl, "board"), read(modulesUrl, "modules"), attributionUrl ? read(attributionUrl, "snapshot") : null]);
    const board = validateBoard(JSON.parse(boardSource));
    const modules = validateModuleMap(board, JSON.parse(modulesSource));
    const canHash = typeof globalThis.crypto?.subtle?.digest === "function";
    if (attributionUrl && !canHash) throw new Error("Published snapshot verification needs SHA-256 in a secure browser context (HTTPS or a loopback preview).");
    const [boardSha256, modulesSha256] = canHash ? await Promise.all([sha256(boardSource), sha256(modulesSource)]) : [null, null];
    const snapshot = attributionUrl ? validateSnapshot(JSON.parse(snapshotSource), board, boardSha256, modulesSha256) : null;
    if (boardSource !== state.boardSource || modulesSource !== state.modulesSource) {
      Object.assign(state, { board, modules, boardSource, modulesSource });
      populateFilters();
      renderOverview();
      renderModules();
      renderBoard();
      renderGates();
      renderRegister();
    }
    renderAttribution(board, boardSha256, snapshot);
    $("loaded-content").hidden = false;
    document.title = `${board.metadata.title || "Canvas IDE"} — Delivery`;
    $("updated-at").textContent = formatDate(board.metadata.updatedAt);
  } catch (error) {
    const reason = error.name === "AbortError" ? "The board request timed out." : error.message;
    $("load-error").textContent = `${state.board ? "Refresh failed. The last loaded record remains visible." : "The canonical delivery board is unavailable. No progress has been inferred."} ${reason} Use Refresh to try again.`;
    $("load-error").hidden = false;
  } finally {
    clearTimeout(timeout);
    $("loading").hidden = true;
    $("refresh").disabled = false;
    $("refresh").removeAttribute("aria-busy");
    state.loading = false;
  }
}

function renderAttribution(board, hash, snapshot) {
  const attribution = $("snapshot-attribution");
  attribution.replaceChildren(document.createTextNode(`Saved board revision ${board.revision} · ${hash ? `SHA-256 ${hash.slice(0, 12)}` : "SHA-256 unavailable in this browser context"} · `));
  attribution.title = hash ? `Board SHA-256: ${hash}` : "This local record has no cryptographic hash attribution in this browser context.";
  if (snapshot) {
    const link = node("a", null, `source commit ${snapshot.sourceCommit.slice(0, 12)}`);
    link.href = `https://github.com/${snapshot.repository}/commit/${snapshot.sourceCommit}`;
    attribution.append(link);
    if (snapshot.sourceDirty) attribution.append(document.createTextNode(" · includes uncommitted changes"));
  } else attribution.append(document.createTextNode("local canonical file"));
  $("refresh-policy").textContent = snapshot ? "Published snapshot: updates after a successful main-branch deployment. Checks every 60 seconds while visible and no details are open." : "Local canonical board: checks every 60 seconds while visible and no details are open.";
}

function populateSelect(select, items, placeholder) {
  const previous = select.value;
  select.replaceChildren(new Option(placeholder, ""), ...items.map(({ value, text }) => new Option(text, value)));
  if (items.some((item) => item.value === previous)) select.value = previous;
}

function populateFilters() {
  populateSelect($("sprint-filter"), state.board.sprints.map((sprint) => ({ value: sprint.id, text: `${sprint.id} · ${sprint.title}` })), "All sprints");
  populateSelect($("owner-filter"), state.board.agents.map((agent) => ({ value: agent.id, text: `${agent.id} · ${agent.name}` })), "All agents");
  populateSelect($("module-filter"), state.modules.modules.map((module) => ({ value: module.id, text: module.title })), "All modules");
}

function renderModules() {
  const summaries = summarizeModules(state.board, state.modules);
  $("module-summary").textContent = `${summaries.length} modules · ${summaries.reduce((sum, module) => sum + module.done, 0)}/${state.board.cards.length} cards Done`;
  const foundationGate = state.board.gates.find((gate) => gate.id === "G0");
  $("module-policy").textContent = `S0 gate G0: ${label(foundationGate?.status)}. Prerequisite waits and recorded acceptance defects are separate from explicit blockers. Select a module to inspect its cards.`;
  $("module-list").replaceChildren(...summaries.map((module) => {
    const row = node("tr");
    row.dataset.moduleId = module.id;
    const title = node("th");
    title.scope = "row";
    const show = node("button", "text-button module-link", module.title);
    show.type = "button";
    show.setAttribute("aria-label", `Show ${module.total} cards for ${module.title}`);
    show.addEventListener("click", () => { resetFilters(); $("module-filter").value = module.id; renderBoard(); $("board-title").scrollIntoView({ block: "start" }); $("module-filter").focus(); });
    title.append(show);
    const progress = node("td");
    progress.append(node("strong", "module-progress", `${module.done}/${module.total} Done`), node("p", "module-note", `${module.active.length} in progress · ${module.explicitBlockers.length} explicit blockers`));
    const status = node("td");
    status.append(node("strong", null, module.status));
    status.append(node("p", "module-note", module.prerequisites.length ? `Waiting for ${module.prerequisites.map(prerequisiteText).join("; ")}.` : "No outstanding card prerequisites."));
    if (module.explicitBlockers.length) status.append(node("p", "module-blocker", `Explicit blocker: ${module.explicitBlockers[0].reason}`));
    const work = node("td");
    if (module.nextCard) {
      const button = node("button", "entity-link", `${module.nextCard.id} · ${module.nextCard.title}`);
      button.type = "button";
      button.addEventListener("click", () => openEntity(module.nextCard.id, button));
      work.append(button, node("p", "module-note", module.nextCard.nextAction || "Next action not recorded."));
    } else work.append(node("p", "module-note", "All module cards are Done. Release gates remain independent."));
    if (module.defects.length) {
      const defect = module.defects[0];
      const button = node("button", "text-button module-blocker", `Acceptance: ${defect.id} · ${defect.severity} · ${label(defect.status)} — ${defect.title}`);
      button.type = "button";
      button.addEventListener("click", () => openEntity(defect.id, button));
      work.append(button);
      if (module.defects.length > 1) work.append(node("p", "module-note", `${module.defects.length - 1} other acceptance defects remain unresolved; see Bugs & risks.`));
    }
    row.append(title, progress, status, work);
    return row;
  }));
}

function renderOverview() {
  const { cards, gates, metadata, bugs, risks } = state.board;
  const done = cards.filter((card) => card.status === "done").length;
  $("metric-total").textContent = cards.length;
  $("metric-completed").textContent = `${done} completed`;
  $("metric-active").textContent = cards.filter((card) => ACTIVE.has(card.status)).length;
  $("metric-blocked").textContent = `${cards.filter((card) => card.blocked).length} blocked`;
  $("metric-gates").textContent = gates.filter((gate) => gate.status === "passed").length;
  $("metric-gate-total").textContent = `of ${gates.length} gates`;
  $("metric-builds").textContent = Number.isInteger(metadata.verifiedProductBuilds) ? metadata.verifiedProductBuilds : "—";
  $("nav-card-count").textContent = cards.length;
  $("nav-gate-count").textContent = gates.length;
  $("nav-risk-count").textContent = bugs.length + risks.length;
  if (metadata.goal) $("project-goal").textContent = metadata.goal;
  const readiness = metadata.releaseState === "not_ready" ? "Not release-ready" : label(metadata.releaseState);
  $("release-state").replaceChildren(node("i"), document.createTextNode(readiness));
  $("release-state").classList.toggle("ready", metadata.releaseState === "ready");
  $("release-summary").textContent = metadata.summary || "Readiness follows the recorded quality gates and verified builds.";
}

function filteredCards() {
  const query = $("search").value.trim().toLocaleLowerCase();
  const sprint = $("sprint-filter").value;
  const owner = $("owner-filter").value;
  const type = $("type-filter").value;
  const module = state.modules.modules.find((module) => module.id === $("module-filter").value);
  const blockedOnly = $("blocked-filter").checked;
  return state.board.cards.filter((card) => {
    if (sprint && card.sprint !== sprint) return false;
    if (owner && card.owner !== owner) return false;
    if (type && card.type !== type) return false;
    if (module && !module.cardIds.includes(card.id)) return false;
    if (blockedOnly && !card.blocked) return false;
    if (!query) return true;
    const searchable = [card.id, card.title, card.description, card.sprint, agentName(card.owner), card.nextAction, ...list(card.acceptanceCriteria), ...list(card.requiredChecks), ...list(card.scope)].join(" ").toLocaleLowerCase();
    return searchable.includes(query);
  });
}

function makeCard(card) {
  const button = node("button", `delivery-card${card.blocked ? " is-blocked" : ""}`);
  button.type = "button";
  button.dataset.cardId = card.id;
  button.setAttribute("aria-label", `${card.id}: ${card.title}. ${stageName(card.status)}${card.blocked ? ", blocked" : ""}. Open details.`);
  const top = node("div", "card-top");
  top.append(node("span", "card-id", card.id), node("span", `priority${card.priority === "P0" ? " priority-p0" : ""}`, card.priority || "—"));
  const tags = node("div", "card-tags");
  const typeClass = ["proof", "evaluation"].includes(card.type) ? ` tag-${card.type}` : "";
  tags.append(node("span", `tag${typeClass}`, label(card.type)), node("span", "tag", card.sprint));
  if (card.blocked) tags.append(node("span", "tag tag-blocked", "Blocked"));
  const footer = node("div", "card-footer");
  const owner = node("span", "owner");
  owner.title = agentName(card.owner);
  owner.append(node("span", "avatar", card.owner || "?"), node("span", null, agentName(card.owner).split(/[ /&]/)[0]));
  const meta = node("span", "card-meta");
  meta.append(node("span", null, `${list(card.dependsOn).length} deps`), node("span", null, `${list(card.evidence).length} evidence`));
  footer.append(owner, meta);
  button.append(top, node("div", "card-title", card.title), tags, footer);
  button.addEventListener("click", () => openEntity(card.id, button));
  return button;
}

function renderBoard() {
  if (!state.board) return;
  const cards = filteredCards();
  const columns = STAGES.map((id) => state.board.columns.find((column) => column.id === id));
  $("filter-summary").textContent = `${cards.length} of ${state.board.cards.length} cards shown`;
  $("kanban").replaceChildren(...columns.map((column) => {
    const columnCards = cards.filter((card) => card.status === column.id);
    const activeCount = state.board.cards.filter((card) => card.status === column.id && !card.blocked).length;
    const section = node("section", "kanban-column");
    section.setAttribute("aria-labelledby", `column-${column.id}`);
    const heading = node("div", "column-heading");
    const title = node("h3", null, column.label);
    title.id = `column-${column.id}`;
    const stage = node("span", `stage-dot stage-${column.id}`);
    stage.setAttribute("aria-hidden", "true");
    heading.append(stage, title, node("span", "column-count", columnCards.length));
    if (Number.isFinite(column.wipLimit) && column.wipLimit > 0) {
      const wip = node("span", `wip${activeCount > column.wipLimit ? " over-limit" : ""}`, `WIP ${activeCount}/${column.wipLimit}`);
      wip.title = "Work-in-progress limit includes filtered-out work and excludes blocked cards, matching the delivery policy.";
      heading.append(wip);
    }
    const body = node("div", "column-body");
    body.append(...columnCards.map(makeCard));
    if (!columnCards.length) body.append(node("p", "column-empty", column.id === "done" ? "Verified work will land here." : "No matching cards in this stage."));
    section.append(heading, body);
    return section;
  }));
  $("no-results").hidden = cards.length !== 0;
}

function renderGates() {
  $("gate-list").replaceChildren(...state.board.gates.map((gate) => {
    const sprint = state.board.sprints.find((item) => item.gateId === gate.id || item.id === gate.sprint);
    const dependencies = list(gate.dependsOn);
    const done = dependencies.filter((id) => state.board.cards.find((card) => card.id === id)?.status === "done").length;
    const card = node("button", "gate-card");
    card.type = "button";
    card.dataset.gateId = gate.id;
    card.setAttribute("aria-label", `${gate.id}: ${gate.title}. ${label(gate.status)}. Open gate details.`);
    const top = node("div", "gate-card-top");
    top.append(node("span", "card-id", gate.id), badge(gate.status));
    const progress = node("div", "gate-progress");
    progress.setAttribute("aria-hidden", "true");
    const progressBar = node("span");
    progressBar.style.width = `${dependencies.length ? Math.round(done / dependencies.length * 100) : 0}%`;
    progress.append(progressBar);
    const bottom = node("div", "gate-bottom");
    bottom.append(node("span", null, `${done}/${dependencies.length} prerequisites done`), node("span", null, `${list(gate.evidence).length} evidence`));
    card.append(top, node("span", "gate-sprint", sprint ? `${sprint.id} · ${valueText(sprint.weeks)}` : gate.sprint), node("h3", null, gate.title), progress, bottom);
    card.addEventListener("click", () => openEntity(gate.id, card));
    return card;
  }));
  if (!state.board.gates.length) $("gate-list").append(emptyState("No gates recorded", "No release-readiness conclusion can be drawn until gates are defined."));
}

function emptyState(title, description) {
  const element = node("div", "empty-state");
  element.append(node("span", "empty-icon", "○"), node("h3", null, title), node("p", null, description));
  return element;
}

function registerCard(item, kind) {
  const button = node("button", "register-card");
  button.type = "button";
  const top = node("div", "card-top");
  top.append(node("span", "card-id", item.id), badge(item.status));
  const detail = kind === "risk" ? `Proof ${item.proofId || "not assigned"} · ${agentName(item.owner)}` : `${item.severity || "Severity not recorded"} · ${agentName(item.owner)}`;
  button.append(top, node("h3", null, item.title), node("p", null, detail));
  button.addEventListener("click", () => openEntity(item.id, button));
  return button;
}

function renderRegister() {
  $("bug-count").textContent = state.board.bugs.length;
  $("risk-count").textContent = state.board.risks.length;
  $("bug-list").replaceChildren(...state.board.bugs.map((bug) => registerCard(bug, "bug")));
  $("risk-list").replaceChildren(...state.board.risks.map((risk) => registerCard(risk, "risk")));
  if (!state.board.bugs.length) $("bug-list").append(emptyState("No observed bugs logged", "None have been recorded yet. An empty register is not a product-quality verdict."));
  if (!state.board.risks.length) $("risk-list").append(emptyState("No risks recorded", "Architectural assumptions should remain visible until their proof is verified."));
}

function addFacts(parent, pairs) {
  const facts = node("dl", "detail-facts");
  for (const [key, value] of pairs) {
    const pair = node("div");
    pair.append(node("dt", null, key), node("dd", null, valueText(value)));
    facts.append(pair);
  }
  parent.append(facts);
}

function addSection(parent, title, values, { empty = "Not recorded.", checks = false, ordered = false } = {}) {
  const section = node("section", "detail-section");
  section.append(node("h3", null, title));
  if (Array.isArray(values) && values.length) {
    const items = node(ordered ? "ol" : "ul", checks ? "detail-checks" : "");
    items.append(...values.map((value) => node("li", null, valueText(value))));
    section.append(items);
  } else if (typeof values === "string" && values.trim()) {
    section.append(node("p", null, values));
  } else {
    section.append(node("p", "empty-detail", empty));
  }
  parent.append(section);
  return section;
}

function entityById(id) {
  for (const [kind, records] of [["card", state.board.cards], ["gate", state.board.gates], ["risk", state.board.risks], ["bug", state.board.bugs]]) {
    const record = records.find((item) => item.id === id);
    if (record) return { kind, record };
  }
  return null;
}

function addDependencies(parent, title, ids) {
  const section = node("section", "detail-section");
  section.append(node("h3", null, title));
  const container = node("div", "dependency-list");
  if (!list(ids).length) section.append(node("p", "empty-detail", "None recorded."));
  for (const id of list(ids)) {
    const entity = entityById(id);
    if (!entity) {
      container.append(node("span", "status-badge status-blocked", `${id} · not found in record`));
      continue;
    }
    const button = node("button", "entity-link", `${id} · ${entity.kind === "card" ? stageName(entity.record.status) : label(entity.record.status)}`);
    button.type = "button";
    button.title = entity.record.title;
    button.addEventListener("click", () => openEntity(id));
    container.append(button);
  }
  section.append(container);
  parent.append(section);
}

function addEvidence(parent, ids) {
  const section = node("section", "detail-section");
  section.append(node("h3", null, "Recorded evidence"));
  if (!list(ids).length) section.append(node("p", "empty-detail", "No evidence recorded. Required checks are not passing results."));
  for (const id of list(ids)) {
    const evidence = state.board.evidence.find((item) => item.id === id);
    if (!evidence) {
      section.append(node("p", null, `${id} — evidence record is missing.`));
      continue;
    }
    const card = node("article", "evidence-record");
    card.append(node("h4", null, `${evidence.id} · ${label(evidence.kind)}`));
    const facts = node("dl");
    for (const [title, value] of [["Result", evidence.result], ["Actor", evidence.actor], ["Exact commit", evidence.commit], ["Command", evidence.command], ["Live / mock boundary", evidence.boundary], ["Environment", evidence.environment]]) {
      facts.append(node("dt", null, title), node("dd", null, valueText(value)));
    }
    for (const artifact of list(evidence.artifacts)) facts.append(node("dt", null, "Artifact"), node("dd", null, `${artifact.path || "Path not recorded"}\nSHA-256: ${artifact.sha256 || "not recorded"}`));
    card.append(facts);
    section.append(card);
  }
  parent.append(section);
}

function addDecision(parent, title, value) {
  const section = node("section", "detail-section");
  section.append(node("h3", null, title));
  if (!value) section.append(node("p", "empty-detail", "Not recorded."));
  else section.append(node("p", null, valueText(value)));
  parent.append(section);
}

function renderCardDetails(card, parent) {
  addFacts(parent, [["Owner", agentName(card.owner)], ["Sprint", `${card.sprint} · ${sprintFor(card.sprint)?.title || ""}`], ["Independent reviewer", agentName(card.reviewer)], ["Verifier", agentName(card.verifier)], ["Priority", card.priority], ["Integrated commit", card.integratedCommit || "Not integrated"]]);
  if (card.blocked) {
    const blocked = node("section", "detail-callout");
    blocked.append(node("h3", null, "Blocked"), node("p", null, card.blocked.reason), node("p", null, `Owner: ${agentName(card.blocked.owner)}\nNext action: ${card.blocked.nextAction || "Not recorded"}`));
    parent.append(blocked);
  }
  addSection(parent, "Next action", card.nextAction);
  addDependencies(parent, "Prerequisites", card.dependsOn);
  addSection(parent, "Acceptance criteria", card.acceptanceCriteria);
  addSection(parent, "Required checks", card.requiredChecks, { checks: true, empty: "No required checks recorded." });
  addSection(parent, "Live verification requirements", card.liveRequirements, { empty: "No additional live requirements recorded." });
  addSection(parent, "Owned scope", card.scope);
  addEvidence(parent, card.evidence);
  addDecision(parent, "Independent review", card.review);
  addDecision(parent, "Verification decision", card.verification);
}

function renderGateDetails(gate, parent) {
  const sprint = state.board.sprints.find((item) => item.gateId === gate.id || item.id === gate.sprint);
  addFacts(parent, [["Sprint", sprint ? `${sprint.id} · ${sprint.title}` : gate.sprint], ["Planning window", sprint?.weeks]]);
  if (sprint) {
    const button = node("button", "button button-secondary", "Show this sprint’s work →");
    button.type = "button";
    button.addEventListener("click", () => { resetFilters(); $("sprint-filter").value = sprint.id; renderBoard(); setView("board"); state.opener = null; $("detail-dialog").close(); $("search").focus(); });
    parent.append(button);
  }
  addDependencies(parent, "Required cards", gate.dependsOn);
  addSection(parent, "Required checks", gate.requiredChecks, { checks: true });
  addEvidence(parent, gate.evidence);
  addDecision(parent, "Gate decision", gate.decision);
  renderValueReview(parent, gate.valueReview);
}

function renderValueReview(parent, review) {
  const section = node("section", "detail-section");
  section.append(node("h3", null, "Collaboration and UX review"));
  if (!review) section.append(node("p", "empty-detail", "Not reviewed; technical checks alone do not qualify this sprint."));
  else addFacts(section, [["Decision", label(review.decision)], ["Reviewer", agentName(review.actor)], ["Exact commit", review.commit]]);
  for (const [key, question] of [["collaboration", "Is this going to be a truly helpful tool for collaboration?"], ["ux", "Is UX easy enough for people to use over Cursor or VSCode?"], ["multiplayer", "Is it truly enabling multiplayer development?"]]) {
    const answer = review?.answers?.[key];
    const item = node("div", "value-review-answer");
    item.append(node("h4", null, question), node("p", null, `Verdict: ${answer ? label(answer.verdict) : "Not reviewed"}`), node("p", "module-note", answer?.reason || "No reason recorded."));
    if (list(answer?.evidenceIds).length) item.append(node("p", "module-note", `Review evidence: ${answer.evidenceIds.join(", ")}`));
    section.append(item);
  }
  parent.append(section);
  const evidenceIds = [...new Set(Object.values(review?.answers ?? {}).flatMap((answer) => list(answer?.evidenceIds)))];
  if (evidenceIds.length) addEvidence(parent, evidenceIds);
}

function renderRiskDetails(risk, parent) {
  addFacts(parent, [["Owner", agentName(risk.owner)], ["Status", label(risk.status)]]);
  addDependencies(parent, "Required proof", risk.proofId ? [risk.proofId] : []);
  addDependencies(parent, "Blocks", risk.blocks);
  addSection(parent, "Risk interpretation", "This is an architectural assumption requiring proof, not a reproduced bug. Only the canonical delivery record can resolve it.");
}

function renderBugDetails(bug, parent) {
  addFacts(parent, [["Severity", bug.severity], ["Owner", agentName(bug.owner)], ["Affected commit", bug.affectedCommit], ["Environment", bug.environment], ["Reproduction rate", bug.reproductionRate], ["Fix commit", bug.fixCommit]]);
  addSection(parent, "Reproduction steps", bug.reproductionSteps, { ordered: true });
  addSection(parent, "Original failure artifacts", bug.failureArtifacts);
  addSection(parent, "Expected behavior", bug.expected);
  addSection(parent, "Observed behavior", bug.observed);
  addDependencies(parent, "Blocks", bug.blocks);
  addSection(parent, "Regression scenario", bug.regressionScenario);
  addEvidence(parent, bug.evidence);
  addDecision(parent, "Independent verification", bug.verification);
}

function openEntity(id, opener) {
  const entity = entityById(id);
  if (!entity) return;
  const { kind, record } = entity;
  if (opener) state.opener = opener;
  $("detail-eyebrow").textContent = `${label(kind === "card" ? record.type : kind)} · ${id}`;
  const content = $("detail-content");
  const badges = node("div", "detail-badges");
  badges.append(badge(record.status));
  if (record.blocked) badges.append(badge("blocked"));
  const title = node("h2", null, record.title);
  title.id = "detail-title";
  content.replaceChildren(badges, title);
  if (record.description) content.append(node("p", "detail-description", record.description));
  ({ card: renderCardDetails, gate: renderGateDetails, risk: renderRiskDetails, bug: renderBugDetails })[kind](record, content);
  if (!$("detail-dialog").open) $("detail-dialog").showModal();
  $("detail-dialog").scrollTop = 0;
  $("close-detail").focus();
}

function setView(view) {
  if (!VIEWS.has(view)) view = "board";
  state.view = view;
  for (const candidate of VIEWS) $("view-" + candidate).hidden = candidate !== view;
  document.querySelectorAll("[data-view]").forEach((button) => {
    const selected = button.dataset.view === view;
    button.classList.toggle("is-active", selected);
    if (selected) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
}

function resetFilters() {
  $("filters").reset();
  renderBoard();
}

$("filters").addEventListener("submit", (event) => event.preventDefault());
for (const id of ["search", "sprint-filter", "owner-filter", "type-filter", "module-filter", "blocked-filter"]) $(id).addEventListener(id === "search" ? "input" : "change", renderBoard);
$("refresh").addEventListener("click", loadBoard);
$("reset-filters").addEventListener("click", resetFilters);
$("clear-empty-filters").addEventListener("click", () => { resetFilters(); $("search").focus(); });
document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
$("close-detail").addEventListener("click", () => $("detail-dialog").close());
$("detail-dialog").addEventListener("click", (event) => { if (event.target === $("detail-dialog")) $("detail-dialog").close(); });
$("detail-dialog").addEventListener("keydown", (event) => {
  if (event.key !== "Tab") return;
  const focusable = [...$("detail-dialog").querySelectorAll("button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])")].filter((element) => element.getClientRects().length);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first) return;
  if (event.shiftKey && (document.activeElement === first || !$("detail-dialog").contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !$("detail-dialog").contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
});
$("detail-dialog").addEventListener("close", () => { if (state.opener?.isConnected) state.opener.focus(); state.opener = null; });
window.addEventListener("hashchange", () => setView(location.hash.slice(1)));
window.addEventListener("keydown", (event) => {
  const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  if (event.key === "/" && !typing && !$("detail-dialog").open && state.board) {
    event.preventDefault();
    setView("board");
    $("search").focus();
  }
});

setView(location.hash.slice(1));
loadBoard();
setInterval(() => {
  if (document.visibilityState === "visible" && !$("detail-dialog").open) loadBoard();
}, 60000);
