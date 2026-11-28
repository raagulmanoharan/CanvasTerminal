# Delivery dashboard

A read-only view of the canonical `delivery/board.json` record. This application is the engineering tracker, not the multiplayer IDE product.

## Start

```sh
node scripts/serve-delivery.mjs
```

The server binds to `127.0.0.1:4310` by default. Open `http://localhost:4310`.

For local-only verification, bind explicitly to loopback:

```sh
node scripts/serve-delivery.mjs --host 127.0.0.1
```

The dashboard has no authentication layer. An explicit `--host 0.0.0.0` is available only for environments where network exposure is authorized and the host's access boundary is appropriate.

In an isolated worktree, use an explicitly selected canonical board:

```sh
node scripts/serve-delivery.mjs --port 4310 --board /workspace/canvas-ide/delivery/board.json
```

## Behavior

- Seven delivery stages, with blocked state shown independently.
- Search and sprint, owner, type, and blocked filters.
- Card details include dependencies, acceptance, required checks, live requirements, evidence, review, verification, and next action.
- Quality gates show prerequisite completion separately from gate decisions.
- Bugs and architectural risks remain separate registers.
- Only recorded builds and evidence are reported; missing records never imply success.
- Press `/` to focus search, `Enter` on a card to inspect it, and `Escape` to close details.
- At narrow widths, the page remains within the viewport; the board is an explicitly horizontally scrollable region.

The server exposes only `GET`/`HEAD` for a fixed static asset allowlist and `/api/board`. It has no write or transition endpoint. `--board` is a local operator option, never a request parameter. The UI inserts record content as text, not executable HTML.

## Verification

```sh
node --check apps/delivery/app.js
node --check scripts/serve-delivery.mjs
node --test apps/delivery/server.test.mjs
```

The browser regression runner uses pinned Playwright and system Chromium when available, otherwise a Playwright-installed browser. Playwright is test tooling, not a dashboard runtime dependency:

```sh
node apps/delivery/browser-check.mjs
```

In an isolated worktree, set `DELIVERY_BOARD_FILE` to the canonical board path. Set `DELIVERY_BROWSER_EXECUTABLE` if Chromium is not at `/usr/bin/chromium`. The runner creates a temporary loopback-only server, snapshots the board, and prints an evidence directory containing a JSON report and desktop/mobile screenshots. The report records the source commit, uncommitted-source flag, board hash, checks, and live/mock boundary.

The server tests use clearly marked temporary fixtures. They verify HTTP behavior and do not establish any IDE, runtime, provider, recovery, or release gate. Browser checks cover filtering, forward/backward dialog focus wrapping, focus restoration, gate navigation, failed refresh, untrusted text rendering, bug details, and the 320px viewport. Simulated outages and injected text are labeled fixture cases.
