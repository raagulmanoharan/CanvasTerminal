import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prerequisiteText, summarizeModules } from "../apps/delivery/modules.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const escape = (value) => String(value ?? "Not recorded").replaceAll("|", "\\|").replaceAll("\n", " ");

export function generateProgress(board, mapping, { boardSha256, boardCommit, boardDirty = false }) {
  const modules = summarizeModules(board, mapping);
  const done = board.cards.filter((card) => card.status === "done").length;
  const active = modules.flatMap((module) => module.active);
  const blockers = board.bugs.filter((bug) => ["S0", "S1"].includes(bug.severity) && !["closed", "duplicate"].includes(bug.status));
  const lines = [
    "# Canvas IDE progress", "", "Generated from `delivery/board.json` and the explicit `delivery/modules.json` map. Regenerate with `npm run progress:generate` after a canonical board update.", "",
    `Saved board revision: **${board.revision}**. Board SHA-256: \`${boardSha256}\`. Last board commit: \`${boardCommit}\`${boardDirty ? "; board has uncommitted changes" : ""}.`, "",
    `**${done}/${board.cards.length} cards Done**, ${active.length} in progress, ${board.cards.filter((card) => card.blocked).length} with explicit blockers. Verified product builds: **${board.metadata.verifiedProductBuilds}**. Release state: **${board.metadata.releaseState.replaceAll("_", " ")}**.`, "",
    board.metadata.summary, "",
    "Card completion is recorded progress. Prerequisite waits, acceptance defects and explicit blockers are separate. The S0 gate G0 remains a prerequisite for dependent implementation; planning or component evidence does not pass it.", "",
    `Collaboration, UX and multiplayer review records: **${board.gates.filter((gate) => gate.valueReview).length}/${board.gates.length}**. Missing reviews remain pending. Technical checks alone do not qualify a sprint; a stop decision requires reassessment before proceeding.`, "",
    "## Current work and acceptance blockers", "",
    ...active.map((card) => `- **${card.id} — ${escape(card.title)}** (${card.status}). Next: ${escape(card.nextAction)}`),
    ...blockers.map((bug) => `- **${bug.id} · ${bug.severity} · ${bug.status.replaceAll("_", " ")}** — ${escape(bug.title)}. Blocks ${bug.blocks.join(", ")}.`),
    "", "Fixes pending verification remain unresolved in the canonical record. Live-provider credentials and acceptance remain explicitly blocked where recorded.", "",
    "## Module overview", "", "| Module | Done | Active | State | Unverified prerequisites | Explicit blockers / acceptance defects | Next step |", "| --- | ---: | ---: | --- | --- | --- | --- |",
    ...modules.map((module) => {
      const prerequisites = module.prerequisites.map(prerequisiteText).join("; ") || "None outstanding";
      const blockers = [...module.explicitBlockers.map((blocker) => `${blocker.cardId}: ${blocker.reason}`), ...module.defects.map((bug) => `${bug.id} (${bug.severity}, ${bug.status.replaceAll("_", " ")})`)].join("; ") || "None recorded";
      const next = module.nextCard ? `${module.nextCard.id}: ${module.nextCard.nextAction || "Next action not recorded."}` : "All cards Done; this does not pass a release gate.";
      return `| ${escape(module.title)} | ${module.done}/${module.total} | ${module.active.length} | ${module.status} | ${escape(prerequisites)} | ${escape(blockers)} | ${escape(next)} |`;
    }),
    "", "## Snapshot and verification boundary", "",
    "The local read-only tracker reads the canonical record. The hosted tracker serves the snapshot from its last successful checkpoint publication. The current hosting route is owner-private Sites; the supplied GitHub Pages workflow is available when repository permissions permit it. Open pages check for a saved snapshot every 60 seconds while visible and while no detail dialog is open; a backend is not streaming live events. Failed refreshes keep the last loaded record visible.", "",
    "The static artifact contains only the tracker UI, board, module map and public commit attribution. Evidence paths shown by the board are record text; evidence files, server code and test code are not published by this build. This progress summary establishes no IDE, source-runtime, provider, recovery or release gate.", "",
  ];
  return lines.join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const boardSource = await readFile(resolve(root, "delivery/board.json"), "utf8");
  const mapping = JSON.parse(await readFile(resolve(root, "delivery/modules.json"), "utf8"));
  const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const markdown = generateProgress(JSON.parse(boardSource), mapping, {
    boardSha256: createHash("sha256").update(boardSource).digest("hex"),
    boardCommit: git(["log", "-1", "--format=%H", "--", "delivery/board.json"]),
    boardDirty: Boolean(git(["status", "--porcelain", "--", "delivery/board.json"])),
  });
  await mkdir(resolve(root, "docs"), { recursive: true });
  await writeFile(resolve(root, "docs/PROGRESS.md"), markdown);
  console.log("Generated docs/PROGRESS.md from the canonical board and module map; no delivery state was changed.");
}
