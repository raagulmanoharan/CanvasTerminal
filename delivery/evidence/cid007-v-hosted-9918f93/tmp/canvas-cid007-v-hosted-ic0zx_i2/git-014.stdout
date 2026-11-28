const ACTIVE = new Set(["building", "review", "verification", "ready_to_merge"]);
const list = (value) => Array.isArray(value) ? value : [];
const passed = (record) => record?.status === "done" || record?.status === "passed";

export function validateModuleMap(board, mapping) {
  if (mapping?.schemaVersion !== 1 || !Array.isArray(mapping.modules) || !mapping.modules.length) throw new Error("The module map has an unsupported schema.");
  const cards = new Set(board.cards.map((card) => card.id));
  if (cards.size !== board.cards.length) throw new Error("The delivery record has duplicate card IDs.");
  const modules = new Set();
  const assigned = new Set();
  for (const module of mapping.modules) {
    if (!module || !/^[a-z][a-z0-9-]*$/.test(module.id) || typeof module.title !== "string" || !module.title.trim() || !Array.isArray(module.cardIds) || !module.cardIds.length) throw new Error("The module map contains an invalid module.");
    if (modules.has(module.id)) throw new Error(`Duplicate module ID: ${module.id}.`);
    modules.add(module.id);
    for (const id of module.cardIds) {
      if (!cards.has(id)) throw new Error(`Module ${module.id} refers to unknown card ${id}.`);
      if (assigned.has(id)) throw new Error(`Card ${id} is assigned to more than one module.`);
      assigned.add(id);
    }
  }
  const missing = [...cards].filter((id) => !assigned.has(id));
  if (missing.length) throw new Error(`Cards missing from the module map: ${missing.join(", ")}.`);
  return mapping;
}

export function summarizeModules(board, mapping) {
  validateModuleMap(board, mapping);
  const records = new Map([...board.cards, ...board.gates].map((record) => [record.id, record]));
  return mapping.modules.map((module) => {
    const cards = module.cardIds.map((id) => records.get(id));
    const unfinished = cards.filter((card) => card.status !== "done");
    const active = cards.filter((card) => ACTIVE.has(card.status));
    const prerequisites = [...new Set(unfinished.flatMap((card) => list(card.dependsOn)))].filter((id) => !passed(records.get(id))).map((id) => {
      const record = records.get(id);
      const sprint = board.sprints.find((item) => item.gateId === id);
      return { id, status: record?.status ?? "missing", sprint: sprint?.id };
    });
    const explicitBlockers = unfinished.filter((card) => card.blocked).map((card) => ({ cardId: card.id, ...card.blocked }));
    const defects = board.bugs.filter((bug) => !["closed", "duplicate"].includes(bug.status) && list(bug.blocks).some((id) => module.cardIds.includes(id))).sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || a.severity.localeCompare(b.severity) || a.id.localeCompare(b.id));
    const nextCard = active[0] ?? unfinished.find((card) => !card.blocked && list(card.dependsOn).every((id) => passed(records.get(id)))) ?? unfinished[0];
    const status = !unfinished.length ? "Done" : active.length ? "In progress" : prerequisites.length ? "Awaiting prerequisites" : explicitBlockers.length ? "Explicitly blocked" : cards.some((card) => card.status === "ready") ? "Ready" : "Not started";
    return { id: module.id, title: module.title, cardIds: module.cardIds, total: cards.length, done: cards.length - unfinished.length, active, status, prerequisites, explicitBlockers, defects, nextCard };
  });
}

export function prerequisiteText(prerequisite) {
  return `${prerequisite.id}${prerequisite.sprint ? ` / ${prerequisite.sprint}` : ""}: ${prerequisite.status.replaceAll("_", " ")}`;
}
