import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDeliverySite, SITE_FILES } from "../../scripts/build-delivery-site.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = fileURLToPath(new URL("../../", import.meta.url));
const hash = (source) => createHash("sha256").update(source).digest("hex");
const mount = "/CanvasTerminal/";
let activeServer;

async function main() {
  const directory = await mkdtemp(join(process.env.DELIVERY_EVIDENCE_PARENT || tmpdir(), "canvas-delivery-static-browser-"));
  const outputDirectory = join(directory, "site");
  const { snapshot } = await buildDeliverySite({ outputDirectory });
  const boardSource = await readFile(join(outputDirectory, "board.json"), "utf8");
  const modulesSource = await readFile(join(outputDirectory, "modules.json"), "utf8");
  const data = JSON.parse(boardSource);
  const mapping = JSON.parse(modulesSource);
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://static.fixture").pathname;
    const name = pathname === mount ? "index.html" : pathname.startsWith(mount) ? pathname.slice(mount.length) : null;
    if (request.method !== "GET" || !SITE_FILES.includes(name)) { response.writeHead(404); response.end("Not found in the static test artifact."); return; }
    const type = name.endsWith(".html") ? "text/html" : name.endsWith(".js") ? "text/javascript" : name.endsWith(".css") ? "text/css" : "application/json";
    try { response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" }); response.end(await readFile(join(outputDirectory, name))); }
    catch { response.end(); }
  });
  activeServer = server;
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const report = {
    sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
    sourceUncommitted: snapshot.sourceDirty,
    boardRevision: data.revision, boardSha256: snapshot.boardSha256, modulesSha256: snapshot.modulesSha256,
    playwrightVersion: require("playwright/package.json").version,
    boundary: "Delivery tracker only. Actual allowlisted static build, nested /CanvasTerminal/ HTTP server and Chromium; actual canonical board/module snapshot. Actual insecure tracker.test HTTP origin is mapped to loopback for the SHA-256 refusal control. Explicit fixtures: virtual refresh clock, document visibility override, HTTP outage, attribution mismatch, empty attribution, and a subsequent published snapshot. No TLS, GitHub Pages deployment, GitHub CI run or IDE/runtime/provider/recovery gate is established.",
    checks: [], pageErrors: [],
  };
  const browser = await chromium.launch({ executablePath: process.env.DELIVERY_BROWSER_EXECUTABLE || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined), headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--no-proxy-server", "--host-resolver-rules=MAP tracker.test 127.0.0.1"] });
  report.chromiumVersion = browser.version();
  const check = (name) => { report.checks.push({ name, result: "passed" }); console.log("PASS " + name); };
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    const requests = [];
    page.on("request", (request) => requests.push(new URL(request.url()).pathname));
    page.on("pageerror", (error) => report.pageErrors.push(error.message));
    await page.clock.install({ time: new Date("2026-11-28T04:00:00Z") });
    await page.clock.pauseAt(new Date("2026-11-28T04:00:01Z"));
    await page.goto(base + mount, { waitUntil: "networkidle" });
    await page.locator("#loaded-content").waitFor({ state: "visible" });
    assert.equal(await page.locator(".delivery-card").count(), data.cards.length);
    assert.equal(await page.locator("#module-list tr").count(), mapping.modules.length);
    for (const name of ["app.js", "styles.css", "modules.js", "board.json", "modules.json", "snapshot.json"]) assert.ok(requests.includes(mount + name), name);
    assert.equal(requests.some((path) => path.startsWith("/api/") || path === "/app.js" || path === "/styles.css"), false);
    assert.ok((await page.locator("#snapshot-attribution").innerText()).includes(`revision ${data.revision}`));
    assert.equal(await page.locator("#snapshot-attribution a").getAttribute("href"), `https://github.com/${snapshot.repository}/commit/${snapshot.sourceCommit}`);
    for (const path of ["/app.js", mount + "server.test.mjs", mount + "browser-check.mjs", mount + "delivery/evidence/private.json", "/package.json"]) assert.equal((await fetch(base + path)).status, 404, path);
    check("Real nested-path static artifact loads all assets, data and saved commit attribution");

    const foundation = page.locator('[data-module-id="foundation"]');
    const foundationCards = mapping.modules.find((module) => module.id === "foundation").cardIds;
    const foundationDone = data.cards.filter((card) => foundationCards.includes(card.id) && card.status === "done").length;
    assert.equal(await foundation.locator(".module-progress").innerText(), `${foundationDone}/${foundationCards.length} Done`);
    if (data.gates.find((gate) => gate.id === "G0").status === "blocked" && data.cards.find((card) => card.id === "CID-101").status !== "done") assert.ok((await page.locator('[data-module-id="rooms"]').innerText()).includes("G0 / S0: blocked"));
    const editorRow = page.locator('[data-module-id="editor"]');
    if (data.bugs.find((bug) => bug.id === "BUG-061")?.status === "open") assert.ok((await editorRow.innerText()).includes("BUG-061 · S1 · Open"));
    const executionBlocker = data.cards.find((card) => card.id === "ARCH-05").blocked;
    if (executionBlocker) assert.ok((await page.locator('[data-module-id="execution"]').innerText()).includes(`Explicit blocker: ${executionBlocker.reason}`));
    await editorRow.locator(".module-link").click();
    assert.equal(await page.locator("#module-filter").inputValue(), "editor");
    const editorIds = mapping.modules.find((module) => module.id === "editor").cardIds;
    assert.deepEqual((await page.locator(".delivery-card").evaluateAll((cards) => cards.map((card) => card.dataset.cardId))).toSorted(), editorIds.toSorted());
    const nextCardId = (await editorRow.locator(".entity-link").innerText()).split(" · ")[0];
    await editorRow.locator(".entity-link").click();
    await page.locator("#detail-dialog[open]").waitFor();
    assert.equal(await page.locator("#detail-title").innerText(), data.cards.find((card) => card.id === nextCardId).title);
    await page.keyboard.press("Escape");
    assert.equal(await editorRow.locator(".entity-link").evaluate((element) => document.activeElement === element), true);
    await page.click("#reset-filters");
    await page.screenshot({ path: join(directory, "nested-modules-desktop.png"), fullPage: true });
    check("All modules expose truthful counts, prerequisite/live/defect distinctions and card navigation");

    await page.evaluate(() => { window.__originalCard = document.querySelector(".delivery-card"); window.__originalModule = document.querySelector("#module-list tr"); });
    const refresh = async () => { await page.click("#refresh"); await page.locator("#refresh:not([disabled])").waitFor(); };
    await refresh();
    assert.equal(await page.evaluate(() => window.__originalCard === document.querySelector(".delivery-card") && window.__originalModule === document.querySelector("#module-list tr")), true);
    const newerAttribution = { ...snapshot, sourceCommit: "a".repeat(40), sourceDirty: false };
    await page.route("**/snapshot.json", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(newerAttribution) }));
    await refresh();
    assert.ok((await page.locator("#snapshot-attribution a").innerText()).includes("a".repeat(12)));
    assert.equal(await page.evaluate(() => window.__originalCard === document.querySelector(".delivery-card")), true);
    await page.unroute("**/snapshot.json");
    check("Unchanged saved data preserves DOM and focus targets while commit attribution can refresh");

    let boardRequests = requests.filter((path) => path === mount + "board.json").length;
    await page.locator('[data-card-id="ARCH-02"]').click();
    await page.clock.runFor(60000);
    assert.equal(requests.filter((path) => path === mount + "board.json").length, boardRequests);
    assert.equal(await page.locator("#close-detail").evaluate((element) => document.activeElement === element), true);
    await page.keyboard.press("Escape");
    await page.evaluate(() => Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }));
    await page.clock.runFor(60000);
    assert.equal(requests.filter((path) => path === mount + "board.json").length, boardRequests);
    await page.evaluate(() => { delete document.visibilityState; });
    await page.clock.runFor(60000);
    await page.locator("#refresh:not([disabled])").waitFor();
    assert.equal(requests.filter((path) => path === mount + "board.json").length, boardRequests + 1);
    assert.equal(await page.evaluate(() => window.__originalCard === document.querySelector(".delivery-card")), true);
    check("Virtual 60-second refresh runs only while visible with no dialog and skips unchanged rendering");

    await page.route("**/board.json", (route) => route.fulfill({ status: 503, body: "Explicit static outage fixture" }));
    await refresh();
    assert.ok((await page.locator("#load-error").innerText()).includes("last loaded record remains visible"));
    assert.equal(await page.locator(".delivery-card").count(), data.cards.length);
    await page.unroute("**/board.json");
    await refresh();
    assert.equal(await page.locator("#load-error").isVisible(), false);
    await page.route("**/snapshot.json", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ...snapshot, boardSha256: "0".repeat(64) }) }));
    await refresh();
    assert.ok((await page.locator("#load-error").innerText()).includes("do not match their saved attribution"));
    assert.equal(await page.evaluate(() => window.__originalCard === document.querySelector(".delivery-card")), true);
    await page.unroute("**/snapshot.json");
    await refresh();
    check("Static outage and mismatched deployment preserve the last record; manual recovery clears errors");

    const savedAttribution = await page.locator("#snapshot-attribution").innerText();
    await page.route("**/snapshot.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "" }));
    await refresh();
    assert.ok((await page.locator("#load-error").innerText()).includes("Refresh failed. The last loaded record remains visible."));
    assert.equal(await page.locator("#loaded-content").isVisible(), true);
    assert.equal(await page.locator("#snapshot-attribution").innerText(), savedAttribution);
    assert.equal(await page.evaluate(() => window.__originalCard === document.querySelector(".delivery-card")), true);
    const emptyInitialPage = await context.newPage();
    emptyInitialPage.on("pageerror", (error) => report.pageErrors.push(error.message));
    await emptyInitialPage.route("**/snapshot.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "" }));
    await emptyInitialPage.goto(base + mount, { waitUntil: "networkidle" });
    await emptyInitialPage.locator("#load-error").waitFor({ state: "visible" });
    assert.ok((await emptyInitialPage.locator("#load-error").innerText()).includes("No progress has been inferred."));
    assert.equal(await emptyInitialPage.locator("#loaded-content").isVisible(), false);
    assert.equal(await emptyInitialPage.locator("#snapshot-attribution").innerText(), "");
    await emptyInitialPage.close();
    await page.unroute("**/snapshot.json");
    await refresh();
    assert.equal(await page.locator("#load-error").isVisible(), false);
    check("BUG-065 empty configured attribution fails closed on initial load and preserves verified refresh data");

    const nextBoard = structuredClone(data);
    nextBoard.revision += 1;
    nextBoard.cards.find((card) => card.id === "ARCH-02").title = "Next published snapshot fixture";
    const nextSource = JSON.stringify(nextBoard);
    const nextSnapshot = { ...snapshot, sourceCommit: "b".repeat(40), sourceDirty: false, boardRevision: nextBoard.revision, boardSha256: hash(nextSource) };
    await page.selectOption("#module-filter", "editor");
    await page.route("**/board.json", (route) => route.fulfill({ contentType: "application/json", body: nextSource }));
    await page.route("**/snapshot.json", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(nextSnapshot) }));
    await page.clock.runFor(60000);
    await page.locator("#refresh:not([disabled])").waitFor();
    assert.equal(await page.locator("#module-filter").inputValue(), "editor");
    assert.equal(await page.locator('[data-card-id="ARCH-02"] .card-title').innerText(), "Next published snapshot fixture");
    assert.ok((await page.locator("#snapshot-attribution").innerText()).includes(`revision ${nextBoard.revision}`));
    assert.ok((await page.locator("#snapshot-attribution a").innerText()).includes("b".repeat(12)));
    await page.unroute("**/board.json");
    await page.unroute("**/snapshot.json");
    check("A subsequent saved deployment updates board and commit together while preserving module filters");

    const mobile = await browser.newContext({ viewport: { width: 320, height: 780 }, reducedMotion: "reduce" });
    const mobilePage = await mobile.newPage();
    mobilePage.on("pageerror", (error) => report.pageErrors.push(error.message));
    await mobilePage.goto(base + mount, { waitUntil: "networkidle" });
    await mobilePage.locator("#loaded-content").waitFor({ state: "visible" });
    const size = await mobilePage.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: innerWidth, modules: document.querySelector(".module-scroll").scrollWidth, moduleViewport: document.querySelector(".module-scroll").clientWidth }));
    assert.ok(size.document <= size.viewport, JSON.stringify(size));
    assert.ok(size.modules > size.moduleViewport);
    await mobilePage.locator('[data-module-id="editor"] .module-link').click();
    assert.equal(await mobilePage.locator(".delivery-card").count(), editorIds.length);
    await mobilePage.screenshot({ path: join(directory, "nested-modules-mobile-320.png"), fullPage: true });
    await mobile.close();
    check("320px nested static tracker retains scoped scrolling and accessible module navigation");
    const insecureContext = await browser.newContext();
    const insecurePage = await insecureContext.newPage();
    insecurePage.on("pageerror", (error) => report.pageErrors.push(error.message));
    await insecurePage.goto(base.replace("127.0.0.1", "tracker.test") + mount, { waitUntil: "networkidle" });
    await insecurePage.locator("#load-error").waitFor({ state: "visible" });
    const insecureEnvironment = await insecurePage.evaluate(() => ({ secureContext: isSecureContext, subtleAvailable: typeof globalThis.crypto?.subtle?.digest === "function" }));
    assert.deepEqual(insecureEnvironment, { secureContext: false, subtleAvailable: false });
    assert.equal(await insecurePage.locator("#loaded-content").isVisible(), false);
    assert.ok((await insecurePage.locator("#load-error").innerText()).includes("Published snapshot verification needs SHA-256"));
    assert.equal(await insecurePage.locator("#snapshot-attribution a").count(), 0);
    report.insecureHttp = { ...insecureEnvironment, transport: "tracker.test HTTP mapped to loopback; real insecure browser context", result: "Published snapshot refused without SHA-256" };
    await insecureContext.close();
    check("BUG-063 static snapshot still refuses actual insecure HTTP without SHA-256 verification");
    assert.deepEqual(report.pageErrors, []);
    check("No uncaught browser application errors");
    report.result = "passed";
  } catch (error) {
    report.result = "failed";
    report.failure = error.stack;
    console.error(error);
    process.exitCode = 1;
  } finally {
    await writeFile(join(directory, "report.json"), JSON.stringify(report, null, 2) + "\n");
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    console.log(`Evidence directory: ${directory}`);
  }
}

main().catch((error) => { console.error(error); activeServer?.close(); process.exitCode = 1; });
