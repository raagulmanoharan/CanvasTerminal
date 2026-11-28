import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prerequisiteText, summarizeModules, validateModuleMap } from "../apps/delivery/modules.js";
import { buildDeliverySite, SITE_FILES } from "../scripts/build-delivery-site.mjs";
import { generateProgress } from "../scripts/progress.mjs";

const boardSource = await readFile(new URL("../delivery/board.json", import.meta.url), "utf8");
const modulesSource = await readFile(new URL("../delivery/modules.json", import.meta.url), "utf8");
const board = JSON.parse(boardSource);
const mapping = JSON.parse(modulesSource);
const hash = (source) => createHash("sha256").update(source).digest("hex");

test("eleven explicit modules cover every canonical card exactly once", () => {
  validateModuleMap(board, mapping);
  assert.equal(mapping.modules.length, 11);
  assert.deepEqual(mapping.modules.map((module) => module.cardIds.length), [8, 4, 6, 2, 5, 6, 7, 2, 4, 5, 5]);
  const ids = mapping.modules.flatMap((module) => module.cardIds);
  assert.equal(ids.length, board.cards.length);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.toSorted(), board.cards.map((card) => card.id).toSorted());
});

test("missing, duplicate and unknown card IDs cannot produce a module summary", () => {
  const missing = structuredClone(mapping);
  missing.modules[0].cardIds.pop();
  assert.throws(() => summarizeModules(board, missing), /Cards missing/);
  const duplicate = structuredClone(mapping);
  duplicate.modules[1].cardIds.push(duplicate.modules[0].cardIds[0]);
  assert.throws(() => validateModuleMap(board, duplicate), /more than one module/);
  const unknown = structuredClone(mapping);
  unknown.modules[0].cardIds[0] = "CID-UNKNOWN-FIXTURE";
  assert.throws(() => validateModuleMap(board, unknown), /unknown card/);
  const duplicateModule = structuredClone(mapping);
  duplicateModule.modules[1].id = duplicateModule.modules[0].id;
  assert.throws(() => validateModuleMap(board, duplicateModule), /Duplicate module ID/);
});

test("module state separates backlog, prerequisites, explicit blockers and acceptance defects", () => {
  const fixture = structuredClone(board);
  const roomIds = mapping.modules.find((module) => module.id === "rooms").cardIds;
  const roomCards = fixture.cards.filter((card) => roomIds.includes(card.id));
  roomCards.forEach((card) => { card.status = "backlog"; card.dependsOn = []; card.blocked = null; });
  const rooms = () => summarizeModules(fixture, mapping).find((module) => module.id === "rooms");
  assert.equal(rooms().status, "Not started");
  assert.equal(rooms().explicitBlockers.length, 0);
  roomCards[0].dependsOn = ["G0"];
  fixture.gates.find((gate) => gate.id === "G0").status = "blocked";
  assert.equal(rooms().status, "Awaiting prerequisites");
  assert.equal(rooms().explicitBlockers.length, 0);
  assert.equal(prerequisiteText(rooms().prerequisites[0]), "G0 / S0: blocked");
  roomCards[0].dependsOn = [];
  roomCards[0].blocked = { reason: "Explicit live fixture", owner: "L", nextAction: "Fixture only" };
  assert.equal(rooms().status, "Explicitly blocked");
  roomCards[0].status = "building";
  assert.equal(rooms().status, "In progress");
  assert.equal(rooms().explicitBlockers.length, 1);
  const editorFixture = structuredClone(board);
  editorFixture.cards.find((card) => card.id === "ARCH-02").status = "building";
  editorFixture.cards.find((card) => card.id === "ARCH-02").blocked = null;
  editorFixture.bugs = [{ id: "BUG-MODULE-FIXTURE", severity: "S1", status: "open", blocks: ["ARCH-02"] }];
  const editor = summarizeModules(editorFixture, mapping).find((module) => module.id === "editor");
  assert.equal(editor.defects[0].id, "BUG-MODULE-FIXTURE");
  assert.equal(editor.defects[0].severity, "S1");
  assert.equal(editor.status, "In progress");
  assert.equal(editor.explicitBlockers.length, 0);
});

test("progress report derives counts, current blocker and next action from its inputs", () => {
  const fixture = structuredClone(board);
  const nextAction = "Changed only in the report test fixture; not a product result.";
  fixture.cards.find((card) => card.id === "ARCH-02").nextAction = nextAction;
  fixture.cards.find((card) => card.id === "ARCH-02").status = "building";
  fixture.gates.find((gate) => gate.id === "G0").status = "blocked";
  fixture.cards.find((card) => card.id === "CID-101").status = "backlog";
  fixture.bugs = [{ id: "BUG-REPORT-FIXTURE", severity: "S1", status: "open", title: "Synthetic acceptance blocker", blocks: ["ARCH-02"] }];
  const markdown = generateProgress(fixture, mapping, { boardSha256: hash(boardSource), boardCommit: "a".repeat(40) });
  assert.ok(markdown.includes(`**${fixture.cards.filter((card) => card.status === "done").length}/${fixture.cards.length} cards Done**`));
  assert.ok(markdown.includes(nextAction));
  assert.match(markdown, /BUG-REPORT-FIXTURE · S1 · open/);
  assert.match(markdown, /G0 \/ S0: blocked/);
  assert.match(markdown, /after a canonical board update/);
});

test("static publication has a strict file allowlist and byte-bound commit attribution", async () => {
  const directory = await mkdtemp(join(tmpdir(), "canvas-delivery-site-test-"));
  const outputDirectory = join(directory, "site");
  try {
    await mkdir(outputDirectory);
    await writeFile(join(outputDirectory, "stale-evidence-fixture.txt"), "Must not be published.");
    const { snapshot } = await buildDeliverySite({ outputDirectory });
    assert.deepEqual((await readdir(outputDirectory)).toSorted(), SITE_FILES.toSorted());
    assert.equal(await readFile(join(outputDirectory, "board.json"), "utf8"), boardSource);
    assert.equal(await readFile(join(outputDirectory, "modules.json"), "utf8"), modulesSource);
    assert.equal(snapshot.boardSha256, hash(boardSource));
    assert.equal(snapshot.modulesSha256, hash(modulesSource));
    assert.equal(snapshot.boardRevision, board.revision);
    assert.match(snapshot.sourceCommit, /^[a-f0-9]{40}$/);
    assert.equal(typeof snapshot.sourceDirty, "boolean");
    const html = await readFile(join(outputDirectory, "index.html"), "utf8");
    for (const file of ["board.json", "modules.json", "snapshot.json", "app.js", "styles.css"]) assert.ok(html.includes(`"./${file}"`), file);
    assert.doesNotMatch(html, /(?:src|href)="\//);
    assert.doesNotMatch((await readdir(outputDirectory)).join("\n"), /browser-check|test|server|evidence/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("invalid module coverage fails before replacing an existing publication", async () => {
  const directory = await mkdtemp(join(tmpdir(), "canvas-delivery-site-invalid-"));
  try {
    const outputDirectory = join(directory, "site");
    await mkdir(outputDirectory);
    await writeFile(join(outputDirectory, "previous.txt"), "Existing artifact fixture.");
    const invalid = structuredClone(mapping);
    invalid.modules[0].cardIds.pop();
    const modulesPath = join(directory, "modules.json");
    await writeFile(modulesPath, JSON.stringify(invalid));
    await assert.rejects(buildDeliverySite({ outputDirectory, modulesPath }), /Cards missing/);
    assert.deepEqual(await readdir(outputDirectory), ["previous.txt"]);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
