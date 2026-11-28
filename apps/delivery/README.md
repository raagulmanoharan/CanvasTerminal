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
- Eleven explicitly mapped modules show Done counts, current work, next actions, unmet prerequisites, explicit blockers and unresolved acceptance defects. Select a module name to filter the existing cards.
- Card details include dependencies, acceptance, required checks, live requirements, evidence, review, verification, and next action.
- Quality gates show prerequisite completion separately from gate decisions.
- Gate details show the independent collaboration, UX and multiplayer review. Missing reviews remain pending; technical checks alone do not qualify a sprint.
- Bugs and architectural risks remain separate registers.
- Only recorded builds and evidence are reported; missing records never imply success.
- Press `/` to focus search, `Enter` on a card to inspect it, and `Escape` to close details.
- At narrow widths, the page remains within the viewport; the board is an explicitly horizontally scrollable region.

The server exposes only `GET`/`HEAD` for a fixed static asset allowlist, `/api/board` and `/api/modules`. The module endpoint reads only `delivery/modules.json`; request parameters cannot select files. It has no write or transition endpoint. `--board` is a local operator option, never a request parameter. The UI inserts record content as text, not executable HTML.

The page checks for a saved record every 60 seconds while visible and while no detail dialog is open. Manual Refresh remains available. Unchanged board and module bytes preserve the existing card DOM; failed refreshes retain the last loaded record and show the error. Revision and SHA-256 identify the loaded board, rather than the time a request happened.

On plain HTTP at a non-localhost address, browsers can withhold SubtleCrypto. Local mode still reads and refreshes the record, labels the cryptographic hash unavailable and does not invent commit attribution. Published snapshot mode requires SHA-256 and a secure browser context (HTTPS or a loopback preview); it refuses to show an unverified attributed snapshot.

## Static snapshot for GitHub Pages

```sh
npm run build:delivery-site
```

This creates `dist/delivery-site`, suitable for the project path `/CanvasTerminal/`. All asset paths are relative. The page's `delivery-board-url` meta tag defaults to `api/board` locally and becomes `./board.json` in the static build. Equivalent meta tags select the shared module map and static attribution file.

The static artifact contains exactly `index.html`, `app.js`, `styles.css`, `modules.js`, `board.json`, `modules.json`, `snapshot.json` and `.nojekyll`. The board and module map are copied unchanged. Evidence paths in the board remain text; no evidence files, repository sources, tests or server code are copied. Module validation rejects missing, duplicate or unknown card IDs before replacing a previous artifact.

`snapshot.json` records the source commit, whether the source tree had uncommitted changes, the board revision and both data hashes. The UI accepts attribution only when those hashes match the fetched files, and refreshes attribution together with data after a subsequent deployment. A build from a dirty tree says so. Local mode labels the canonical file and does not invent a commit for it.

The `delivery-pages.yml` workflow runs `npm ci --ignore-scripts`, the complete `npm run check`, both local and nested static browser checks, then builds and uploads only `dist/delivery-site` using the GitHub Pages actions. It runs on a main-branch push or manual dispatch. Repository Pages configuration and an actual successful deployment are required before a hosted URL exists. A Pages view contains the last successful deployment snapshot; it does not stream a live backend.

Generate a shareable module summary after a canonical board change:

```sh
npm run progress:generate
```

`docs/PROGRESS.md` is derived from the same board and module map as the UI. Counts, current defects and next steps are never maintained separately.

## Verification

```sh
node --check apps/delivery/app.js
node --check scripts/serve-delivery.mjs
node --test apps/delivery/server.test.mjs
```

The browser regression runner uses pinned Playwright and system Chromium when available, otherwise a Playwright-installed browser. Playwright is test tooling, not a dashboard runtime dependency:

```sh
node apps/delivery/browser-check.mjs
node apps/delivery/static-browser-check.mjs
```

In an isolated worktree, set `DELIVERY_BOARD_FILE` to the canonical board path. Set `DELIVERY_BROWSER_EXECUTABLE` if Chromium is not at `/usr/bin/chromium`. The runner creates a temporary loopback-only server, snapshots the board, and prints an evidence directory containing a JSON report and desktop/mobile screenshots. The report records the source commit, uncommitted-source flag, board hash, checks, and live/mock boundary.

The server tests use clearly marked temporary fixtures. They verify HTTP behavior and do not establish any IDE, runtime, provider, recovery, or release gate. Browser checks cover filtering, forward/backward dialog focus wrapping, focus restoration, gate navigation and value-review display, failed refresh, untrusted text rendering, bug details, and the 320px viewport. The static runner serves the real allowlisted build below `/CanvasTerminal/` and covers module navigation, byte-bound attribution, unchanged DOM, automatic refresh and preserved filters. Its virtual clock, visibility override, outage, inconsistent deployment and subsequent snapshot are explicit fixtures. Neither runner establishes a hosted Pages response or a GitHub CI result.
