# ARCH-01 — real Theia workspace routing

This packet builds and exercises an actual Eclipse Theia browser application. It is an architecture proof, not the multiplayer canvas, collaborative source authority, cloud runtime adapter, or production identity system. A successful author run is not independent verification or a G0 decision.

Accepted local proof: independent source review and all 12 runtime candidate groups passed at `3cc2548b354a5caf9be3b4c109881ffbc1f87f30`. The same verifier rejected an actual A-request/B-response from the deliberate global-focus mutant with exit 1. [Final evidence](../../delivery/evidence/arch01-3cc2548/canvas-arch01-verification-final.json) retains image/source parity, native semantic completion, editor saves, terminal output, authorization negatives, original-process survival and cleanup. The first two verifier runs remain recorded as failures with independently reviewed interaction corrections. G0, collaborative source and live provider gates remain unpassed.

## Pinned harness and build

- Theia application packages, CLI and bundle plugin: **1.77.0**, based on the audited `eclipse-theia/theia-ide` browser scaffold at `93b8b1375b27e2455816993a8b3c3c0718bc960f`. Native rebuild and public `theia build` run normally; no private `ext-scripts` package is used.
- The framework release tag resolves to `17288a24d401a0ff8d72c11be75c39f1651d3320`; published npm packages report `gitHead 9c6d81590b559ee8a78a7808203674f3127411f1`. The bidirectional comparison finds changelog, core README and package-version metadata differences, with no inspected TypeScript/JavaScript implementation differences. Both provenance records are retained; npm tarball integrity in the lockfile identifies the installed artifacts.
- React and React DOM: **19.3.0**. The standalone npm lockfile is `apps/theia/package-lock.json`; it records the actual transitive graph, including AI/MCP modules imported by plugin support. No provider, MCP server, user credential or external service is configured.
- Curated built-ins: **vscode.typescript** and **vscode.typescript-language-features 1.108.2**, from the product's pinned upstream archive. The real TypeScript service is **5.9.3**. Theia's API compatibility version, Monaco version, extension archive version and TypeScript runtime version are separate axes; the proof reports their observed values.
- The archive and individual VSIX SHA-256 values, source commits, and supplemental Apache/third-party notices are recorded in `proofs/workspace-routing/extension-inventory.json`. Selected VSIX contents retain their bundled MIT and JavaScript dependency notices. Supplemental TypeScript notices are copied into the image.
- Official Node **24.22.1-bookworm**, image digest `sha256:d862bb5d082c5ae0210ac07e8c0344cb8cf7bef6d78e9b8c50c179da923108ea`. Native build headers are installed only in the task-owned image.

From the repository root:

```sh
npm ci
node scripts/proofs/build-theia.mjs /tmp/canvas-arch01-build
node scripts/proofs/workspace-routing.mjs start
node scripts/proofs/workspace-routing.mjs status
node scripts/proofs/check-routing.mjs .local/arch01-state.json /tmp/canvas-arch01-author
```

The build stages only the assigned app/proof directories, not the enclosing repository, Git metadata, credentials or unrelated workspace files. If `CODEX_PROXY_CERT` is present, the build runner creates a temporary adapted Dockerfile with BuildKit secret mounts for that public session CA and the combined root bundle. Node/Python/Git receive these trust paths only during network build steps. TLS remains enabled; certificates are not copied into image layers or tracked files. This follows the cloud-environment-runtime Docker guidance. No host or daemon trust settings are changed.

Each build writes source-manifest hashes, source commit/dirty flag, exact commands and termination results, flushed logs, and the resulting image IDs. Images receive matching provenance labels. The launcher resolves and records those IDs once, then launches by immutable ID. Port availability and a unique run-identity health response are prerequisites for a successful launch. The gateway uses a separate pinned Node slim image; backend image layers are consolidated because this environment's VFS Docker driver copies whole filesystem layers.

The first metadata-only lock command attempted to execute `theia-patch` without installed binaries. Lock generation used `npm install --package-lock-only --ignore-scripts` to avoid that metadata-stage error. Actual Docker `npm ci`, postinstall, native rebuild and browser build execute lifecycle scripts. Do not replace them with an ignored-scripts install.

## Actual isolated targets and local authentication

The launcher creates uniquely labelled, task-owned Docker resources. Both backends have separate writable filesystem/network namespaces, the same **`/workspace/repo`** root, Theia on internal **3001**, and the fixture app on internal **3000**. Neither backend publishes a host port. The gateway alone publishes **127.0.0.1:4321**. The backend network is internal. Only the gateway also joins a task-owned edge network, because Docker does not publish ports from an internal-only network. There are no host filesystem mounts or user/provider secrets.

| Target | Principal | IDE origin | Preview origin | Fixture credential |
| --- | --- | --- | --- | --- |
| A, generation 1 | alice | `http://a-g1.ide.localhost:4321` | `http://a-g1.preview.localhost:4321` | `local-arch01-alice` |
| B, generation 1 | bob | `http://b-g1.ide.localhost:4321` | `http://b-g1.preview.localhost:4321` | `local-arch01-bob` |

These are deliberately public, local-only test credentials, never production credentials. `POST /__proof/session` with JSON `{ "principal": "alice", "password": "local-arch01-alice" }` creates an opaque random, expiring, HttpOnly, host-only session for the explicitly matched workspace/generation. Each origin signs in separately; Gateway identity cookies are not sent to a preview host or backend. Theia's native `theia-connection-token` cookie is preserved only for its own backend so its built-in socket checks remain active. Two Playwright browser processes authenticate as different principals.

Open `/__proof/login` for interactive sign-in, then `/__proof/view` for a thin detach/reopen wrapper around the actual Theia iframe. This is test scaffolding, not a mock IDE or product canvas. Its Close view button removes the iframe without cancellation. Open `/` for the direct actual Theia application. Accept Theia's trust prompt only for this known local fixture; the browser helper does that explicitly.

All gateway routing derives from a server-owned workspace/generation host table. Browser focus is never a production target selector. Existing endpoints:

- `GET /api/v1/workspaces/:id/route?generation=1` reports the authenticated explicit route.
- `GET /api/v1/workspaces/:id/preview?generation=1` proxies the actual app marker through the same authorization boundary.
- `/api/v1/workspaces/:id/socket?generation=1` is an explicitly scoped alias to the real Theia Socket.IO transport; append `EIO=4&transport=websocket` for a raw handshake; actual Theia uses its stock socket transport through the same authenticated hostname.
- HTTP and WebSocket requests reject another workspace ID, stale generation, unauthenticated/wrong-scope session, or mismatched browser Origin before reaching a backend. HTTP/WS positive controls must precede negative assertions.
- The `/api/.../preview` and `/api/.../socket` aliases are diagnostic routing surfaces, not production preview isolation: they allow cross-surface routing inside the same authorized workspace. ARCH-07 remains unproved. The separate preview hostname is exercised without inferring production credential isolation from it.
- `POST /__proof/focus` records test focus. Only the deliberately defective `global-focus-mutant` process mode uses it to choose a backend. The default `explicit` mode never does.

## Observable real behavior

The same relative `src/identity.ts` path contains A's `alphaOnly: 'ALPHA'` versus B's `betaOnly: 'BETA'`. B's declaration is on a different line so definition results, not merely identical file URIs, distinguish the workspaces.

1. Edit and save the comment through the real Theia editor in both authenticated browser contexts. Independently read each backend's file and compare the expected scoped bytes.
2. Invoke **Canvas Proof: Inspect Real TypeScript** (command ID `canvasProof.language`). The app-owned proof extension activates the actual TypeScript built-in and calls real VS Code language commands. It writes `/workspace/repo/.proof/language.json` and the **Canvas routing proof** output channel. The report includes actual API/extension/runtime versions, paths, activation, raw completion-wrapper observations, hover types, definition ranges, resolved editor configuration and time. It registers no substitute language provider. Cold-start loading results remain observations, not successful semantic assertions.
3. **BUG-021 remains open:** Theia1.77's public `vscode.executeCompletionItemProvider` wrapper omits the position conversion and returns raw `{suggestions}` instead of the documented `CompletionList.items`. The proof does not compensate by sending wrong one-based public API positions. ARCH-01 completion uses actual editor **Ctrl+Space** at `identity.` instead, requiring A/B-specific semantic properties. Controlled settings and their resolved values must be `editor.wordBasedSuggestions=off` and `editor.snippetSuggestions=none`; lexical suggestions cannot pass. Full public VS Code API compatibility remains CID202/G2 work.
4. Invoke **Canvas Proof: Start Workspace Process** (`canvasProof.terminal`). This creates a stock Theia terminal in the explicit root, waits for its real numeric `terminal.processId`, and sends the foreground command `node /workspace/repo/app.mjs`. Waiting for native readiness fixes a create/send race; it does not detach or replace the process. There is no nohup, disown, background replacement or supervisor trick. The actual app returns workspace marker, generation, PID, start time, incrementing heartbeat, CWD and internal port. **Canvas Proof: Run Workspace Command** (`canvasProof.command`) prompts for a verifier-selected nonce, executes a normal terminal command after five seconds, and writes `.proof/command.json` for independent inspection.
5. Alternate focus while files, commands, language requests, sockets and previews remain active. Compare each result to the request's workspace, including same-port previews.
6. Close one wrapper view, then both browser processes. Check the original app PID/start identity and advancing heartbeat using the actual backend, reopen authenticated views and verify the original process remains observable. Explicit process Stop is separate. If stock terminal ownership fails this check, record the defect and leave ARCH-01 unpassed.
7. Establish authorized access to each existing HTTP/socket resource, then attempt wrong workspace, principal, generation and Origin. Record rejection and unchanged target files/processes.
8. Run the same marker oracle against the deliberately defective router. Start a separate fixture with `ARCH01_ROUTER_MODE=global-focus-mutant ARCH01_PORT=4322`; after both real app processes run, focus B and request A. It must produce an actual wrong marker and nonzero test exit. A startup error or mutation label is not sufficient evidence.

## Evidence, reset and limitations

The launcher writes a nonsecret `.local/arch01-state.json` containing scoped resource IDs and origins. `status` reports actual PIDs, image ID, mounts and published ports without raw environment values. The test handoff must identify the exact source commit and dirty state, command/exit code, Node/npm/Theia/Playwright/plugin versions, image and lock hashes, browser assertions, raw language/process records, screenshots, negative-control failure and artifact hashes. Q independently re-runs acceptance on the frozen commit.

The author runner removes both real iframe views, closes both browser processes, waits **12 seconds** (longer than the configured three-second frontend connection-context grace), then requires the original container/PID/start timestamp and advancing heartbeat before and after fresh authenticated reconnection. The independent verifier additionally checks process start ticks and actual connection-close logs. That timeout is not a terminal-process TTL. Neither runner calls terminal disposal or launches a replacement to satisfy departure.

Native Theia terminal-widget disposal can explicitly terminate its process. A future canvas card's Close view action must detach its subscriber without invoking that disposal path; CID-302 must prove its own terminal ownership and reconnect behavior. This proof establishes workspace-frontend/browser departure behavior, not every future canvas interaction.

After a successful candidate run, retain its real processes and replace only the task-owned gateway to exercise the same preview oracle against an actual misrouter:

```sh
ARCH01_ROUTER_MODE=global-focus-mutant node scripts/proofs/workspace-routing.mjs gateway
node scripts/proofs/check-routing.mjs .local/arch01-state.json /tmp/canvas-arch01-mutant --marker-only
```

That command must exit nonzero with an actual B marker returned for an A request after focusing B. A declared mutant mode, timeout, or unavailable backend is not a successful negative control. Reset with `node scripts/proofs/workspace-routing.mjs gateway` or clean up the run. Gateway replacement invalidates local sessions and is an explicit test operator action, not a browser capability.

Runner utility regression (not an ARCH-01 boundary result): `node --test --test-isolation=none scripts/proofs/logged-process.test.mjs`. It verifies signal/spawn failure cannot be recorded as build success and output is flushed. Initial failure records remain separate from subsequent checks: TLS trust failure, redundant Puppeteer browser-download failure, BUG-017 copied source modes, VFS storage exhaustion, internal-only network publication, BUG-018 stripped native token, BUG-019 malformed login crash, BUG-020 signal status, and BUG-021 public completion API incompatibility.

```sh
node scripts/proofs/workspace-routing.mjs logs
node scripts/proofs/workspace-routing.mjs stop
```

The stop command verifies each resource's exact run label, then removes only that run's containers/network and its state file. It never prunes Docker. A fresh `start` creates fresh files and processes. Provide an alternate state path as the third argument for independent or mutant runs; `ARCH01_PORT` selects a different loopback port.

No external provider/sandbox credentials are used. Stock local filesystem edits here do not satisfy ARCH-02/03 source authority, durable saves, collaboration or patch acceptance. Local fixture authentication does not satisfy production tenant isolation or SEC-01. The provider, capture and recovery gates remain separate.
