import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workflow = await readFile(new URL("../.github/workflows/delivery-pages.yml", import.meta.url), "utf8");

// Inspect the small mapping-only subset used by this workflow. This is a static
// configuration boundary check, not a claim that GitHub executed a workflow.
function block(source, name, indent) {
  const lines = source.split("\n");
  const start = lines.indexOf(`${" ".repeat(indent)}${name}:`);
  if (start < 0) return "";
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() && line.search(/\S/) <= indent) break;
    body.push(line);
  }
  return body.join("\n");
}

function configurationIssues(source) {
  const issues = [];
  const topPermissions = block(source, "permissions", 0);
  if (/\bwrite\b/.test(topPermissions)) issues.push("Global permissions grant writes to build commands.");
  const jobs = block(source, "jobs", 0);
  for (const name of ["build", "deploy"]) {
    const job = block(jobs, name, 2);
    if (!/^    if: github\.ref == 'refs\/heads\/main'$/m.test(job)) issues.push(`${name} can run from a non-main manual dispatch.`);
    const permissions = block(job, "permissions", 4) || topPermissions;
    if (name === "build" && /\bwrite\b/.test(permissions)) issues.push("Build commands receive write permissions.");
    if (name === "deploy" && (!/^      pages: write$/m.test(permissions) || !/^      id-token: write$/m.test(permissions))) issues.push("Deploy has no explicit Pages/OIDC permission boundary.");
  }
  return issues;
}

test("Pages build and deploy are main-only, with write credentials confined to deploy", () => {
  assert.deepEqual(configurationIssues(workflow), []);
  const build = block(block(workflow, "jobs", 0), "build", 2);
  assert.match(block(build, "permissions", 4), /^      pages: read$/m);
  assert.match(build, /run: npm ci --ignore-scripts/);
  assert.match(build, /run: npm run check/);
  assert.match(build, /path: dist\/delivery-site/);
});

test("BUG-062 original manual-dispatch and inherited-write configuration is rejected", () => {
  const originalBoundaryFixture = `permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: npm run check
  deploy:
    needs: build
    runs-on: ubuntu-latest
`;
  const issues = configurationIssues(originalBoundaryFixture);
  assert.ok(issues.includes("Global permissions grant writes to build commands."));
  assert.ok(issues.includes("Build commands receive write permissions."));
  assert.ok(issues.includes("build can run from a non-main manual dispatch."));
  assert.ok(issues.includes("deploy can run from a non-main manual dispatch."));
});
