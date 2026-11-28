import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const staticFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/modules.js", ["modules.js", "text/javascript; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
]);

const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

export function createDeliveryServer({ boardPath = resolve(root, "delivery/board.json"), modulesPath = resolve(root, "delivery/modules.json") } = {}) {
  return createServer(async (request, response) => {
    const send = (status, body, type = "application/json; charset=utf-8", extraHeaders = {}) => {
      response.writeHead(status, { ...headers, "Content-Type": type, ...extraHeaders });
      response.end(request.method === "HEAD" ? undefined : body);
    };
    if (request.method !== "GET" && request.method !== "HEAD") {
      send(405, JSON.stringify({ error: "This delivery dashboard is read-only." }), undefined, { Allow: "GET, HEAD" });
      return;
    }

    let pathname;
    try {
      pathname = new URL(request.url, "http://delivery.local").pathname;
    } catch {
      send(400, JSON.stringify({ error: "Invalid request URL." }));
      return;
    }

    if (pathname === "/api/board" || pathname === "/api/modules") {
      const isBoard = pathname === "/api/board";
      const name = isBoard ? "Canonical board" : "Module map";
      try {
        const source = await readFile(isBoard ? boardPath : modulesPath, "utf8");
        JSON.parse(source);
        send(200, source);
      } catch (error) {
        send(503, JSON.stringify({ error: error instanceof SyntaxError ? `${name} is not valid JSON.` : `${name} is unavailable.` }));
      }
      return;
    }

    if (pathname === "/favicon.ico") {
      send(204, undefined, "image/x-icon");
      return;
    }

    const asset = staticFiles.get(pathname);
    if (!asset) {
      send(404, JSON.stringify({ error: "Not found." }));
      return;
    }
    try {
      const body = await readFile(resolve(root, "apps/delivery", asset[0]));
      send(200, body, asset[1]);
    } catch {
      send(503, JSON.stringify({ error: "Dashboard asset is unavailable." }));
    }
  });
}

export function parseOptions(args) {
  const options = { port: 4310, host: "127.0.0.1", boardPath: resolve(root, "delivery/board.json") };
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (argument === "--port") {
      const port = Number(args[++index]);
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("--port must be an integer from 1 to 65535.");
      options.port = port;
    } else if (argument === "--host") {
      const host = args[++index];
      if (!["127.0.0.1", "0.0.0.0"].includes(host)) throw new Error("--host must be 127.0.0.1 or 0.0.0.0.");
      options.host = host;
    } else if (argument === "--board") {
      const path = args[++index];
      if (!path || path.startsWith("--")) throw new Error("--board requires a file path.");
      options.boardPath = resolve(path);
    } else {
      throw new Error(`Unknown option: ${argument}`);
    }
  }
  return options;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { port, host, boardPath } = parseOptions(process.argv.slice(2));
    const server = createDeliveryServer({ boardPath });
    server.on("error", (error) => { process.stderr.write(`Delivery server failed: ${error.message}\n`); process.exitCode = 1; });
    server.listen(port, host, () => process.stdout.write(`Delivery dashboard listening on http://${host}:${port}\n`));
  } catch (error) {
    process.stderr.write(`${error.message}\nUsage: node scripts/serve-delivery.mjs [--port 4310] [--host 127.0.0.1|0.0.0.0] [--board /path/to/board.json]\n`);
    process.exitCode = 1;
  }
}
