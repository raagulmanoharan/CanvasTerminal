import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { request } from "node:http";
import { createDeliveryServer, parseOptions } from "../../scripts/serve-delivery.mjs";

async function withServer(callback, source = '{"schemaVersion":1,"testFixture":true}') {
  const directory = await mkdtemp(join(tmpdir(), "canvas-delivery-server-test-"));
  const boardPath = join(directory, "board.json");
  const modulesPath = join(directory, "modules.json");
  if (source !== null) await writeFile(boardPath, source);
  await writeFile(modulesPath, '{"schemaVersion":1,"testFixture":"module endpoint"}');
  const server = createDeliveryServer({ boardPath, modulesPath });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  const call = (path, method = "GET") => new Promise((resolve, reject) => {
    const req = request({ hostname: "127.0.0.1", port, path, method }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, text: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    req.end();
  });
  try { await callback({ call, boardPath, modulesPath }); }
  finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
}

test("serves the configured board unchanged with no-store and defensive headers", async () => {
  await withServer(async ({ call, boardPath }) => {
    const result = await call("/api/board");
    assert.equal(result.status, 200);
    assert.equal(result.text, await readFile(boardPath, "utf8"));
    assert.equal(result.headers["cache-control"], "no-store");
    assert.equal(result.headers["x-content-type-options"], "nosniff");
    assert.match(result.headers["content-security-policy"], /frame-ancestors 'none'/);
    const head = await call("/api/board", "HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.text, "");
  });
});

test("only allowlisted static assets are served; traversal cannot reveal repository files", async () => {
  await withServer(async ({ call }) => {
    for (const path of ["/", "/index.html", "/app.js", "/modules.js", "/styles.css"]) {
      assert.equal((await call(path)).status, 200, path);
    }
    for (const path of ["/AGENTS.md", "/delivery/board.json", "/delivery/modules.json", "/browser-check.mjs", "/server.test.mjs", "/../AGENTS.md", "/%2e%2e/AGENTS.md", "/%2fetc%2fpasswd", "/app.js/../../AGENTS.md", "/api/board/anything", "/api/modules/anything"]) {
      const result = await call(path);
      assert.equal(result.status, 404, path);
      assert.doesNotMatch(result.text, /working agreement|root:/);
    }
  });
});

test("mutation methods are rejected and leave canonical bytes unchanged", async () => {
  await withServer(async ({ call, boardPath, modulesPath }) => {
    const before = await readFile(boardPath, "utf8");
    const modulesBefore = await readFile(modulesPath, "utf8");
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      for (const path of ["/api/board", "/api/modules"]) {
        const result = await call(path, method);
        assert.equal(result.status, 405, method);
        assert.equal(result.headers.allow, "GET, HEAD");
      }
    }
    assert.equal(await readFile(boardPath, "utf8"), before);
    assert.equal(await readFile(modulesPath, "utf8"), modulesBefore);
  });
});

test("module data is fixed, read-only and unavailable on malformed source", async () => {
  await withServer(async ({ call, modulesPath }) => {
    const source = await readFile(modulesPath, "utf8");
    const result = await call("/api/modules?path=/etc/passwd");
    assert.equal(result.status, 200);
    assert.equal(result.text, source);
    assert.equal(result.headers["cache-control"], "no-store");
    assert.equal((await call("/api/modules", "HEAD")).text, "");
    await writeFile(modulesPath, "{malformed fixture}");
    const unavailable = await call("/api/modules");
    assert.equal(unavailable.status, 503);
    assert.doesNotMatch(unavailable.text, /\/tmp\/|SyntaxError|ENOENT/);
    await rm(modulesPath);
    assert.equal((await call("/api/modules")).status, 503);
  });
});

test("missing or malformed board returns an unavailable state without path disclosure", async () => {
  for (const source of [null, "{not json}"]) {
    await withServer(async ({ call, boardPath }) => {
      const result = await call("/api/board");
      assert.equal(result.status, 503);
      assert.doesNotMatch(result.text, /\/tmp\/|ENOENT|SyntaxError/);
      assert.ok(!result.text.includes(boardPath));
    }, source);
  }
});

test("server options require valid ports and an explicit board path", () => {
  assert.equal(parseOptions([]).port, 4310);
  assert.equal(parseOptions([]).host, "127.0.0.1");
  assert.equal(parseOptions(["--host", "127.0.0.1"]).host, "127.0.0.1");
  assert.equal(parseOptions(["--port", "4321", "--board", "/tmp/board.json"]).boardPath, "/tmp/board.json");
  for (const args of [["--port"], ["--port", "0"], ["--port", "65536"], ["--port", "not-a-number"], ["--board"], ["--host"], ["--host", "example.com"], ["--unknown"]]) {
    assert.throws(() => parseOptions(args));
  }
});
