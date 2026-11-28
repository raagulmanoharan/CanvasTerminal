import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateBoard } from "./lib/delivery-policy.mjs";
import { validateModuleMap } from "../apps/delivery/modules.js";

const root = fileURLToPath(new URL("../", import.meta.url));
export const SITE_FILES = ["index.html", "app.js", "styles.css", "modules.js", "board.json", "modules.json", "snapshot.json", ".nojekyll"];
const hash = (source) => createHash("sha256").update(source).digest("hex");

export async function buildDeliverySite({ outputDirectory = resolve(root, "dist/delivery-site"), boardPath = resolve(root, "delivery/board.json"), modulesPath = resolve(root, "delivery/modules.json") } = {}) {
  const [boardSource, modulesSource, originalHtml] = await Promise.all([
    readFile(boardPath, "utf8"), readFile(modulesPath, "utf8"), readFile(resolve(root, "apps/delivery/index.html"), "utf8"),
  ]);
  const board = JSON.parse(boardSource);
  const errors = validateBoard(board);
  if (errors.length) throw new Error(`Cannot publish an invalid delivery board: ${errors.join(" ")}`);
  validateModuleMap(board, JSON.parse(modulesSource));
  let html = originalHtml;
  for (const [name, before, after] of [["board", "api/board", "./board.json"], ["modules", "api/modules", "./modules.json"], ["attribution", "", "./snapshot.json"]]) {
    const target = `<meta name="delivery-${name}-url" content="${before}" />`;
    if (html.split(target).length !== 2) throw new Error(`Expected exactly one delivery-${name}-url meta tag.`);
    html = html.replace(target, `<meta name="delivery-${name}-url" content="${after}" />`);
  }
  const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const snapshot = {
    schemaVersion: 1,
    repository: "raagulmanoharan/CanvasTerminal",
    sourceCommit: git(["rev-parse", "HEAD"]),
    sourceDirty: Boolean(git(["status", "--porcelain"])),
    boardRevision: board.revision,
    boardSha256: hash(boardSource),
    modulesSha256: hash(modulesSource),
  };
  await rm(outputDirectory, { recursive: true, force: true });
  await mkdir(outputDirectory, { recursive: true });
  await Promise.all(["app.js", "styles.css", "modules.js"].map((name) => copyFile(resolve(root, "apps/delivery", name), resolve(outputDirectory, name))));
  await Promise.all([
    writeFile(resolve(outputDirectory, "index.html"), html),
    writeFile(resolve(outputDirectory, "board.json"), boardSource),
    writeFile(resolve(outputDirectory, "modules.json"), modulesSource),
    writeFile(resolve(outputDirectory, "snapshot.json"), JSON.stringify(snapshot, null, 2) + "\n"),
    writeFile(resolve(outputDirectory, ".nojekyll"), ""),
  ]);
  return { outputDirectory, snapshot };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { outputDirectory, snapshot } = await buildDeliverySite();
  console.log(`Delivery snapshot built in ${outputDirectory}; board revision ${snapshot.boardRevision}, source ${snapshot.sourceCommit}${snapshot.sourceDirty ? " (uncommitted snapshot)" : ""}. No site has been deployed.`);
}
