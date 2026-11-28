# Delivery tracker publication packet

Owner: W. Independent V review and Q verification are required. This author report is not an approval, a deployment receipt, or product acceptance.

## Scope

The existing read-only delivery dashboard can be built as a GitHub Pages project snapshot under `/CanvasTerminal/`, with relative assets, unchanged saved board/module files, and hash-bound source commit attribution. The local fixed `/api/board` behavior remains available, alongside a fixed read-only module endpoint. A saved snapshot refreshes every 60 seconds only while visible and no details are open; errors retain the previous record and unchanged data preserves DOM and focus targets.

The explicit module map covers all 54 current cards exactly once in 11 modules. The original 53-card plan has 7 Done; the newly assigned publication increment CID-007 is the 54th card, bringing Foundation to 7/8 until independently accepted. No card or gate status was changed by this packet. Module states distinguish outstanding prerequisites from explicit blockers and separately show unresolved acceptance defects such as open S1 BUG-061. `docs/PROGRESS.md` is generated from these same inputs.

Gate details display all three collaboration, UX and multiplayer questions, verdicts, reasons and evidence without editing or inventing reviews. Technical checks do not imply a convincing sprint review.

The Pages artifact is a strict allowlist: four UI assets, three saved JSON files and `.nojekyll`. Evidence file contents, arbitrary repository files, server code and browser/test programs are excluded. The workflow requires install, full checks and both delivery browser suites before upload/deployment. Only the lead controls remote writes, Pages configuration and deployment.

## Baseline and author checks

Baseline: `be980136f682694a7b776f8895d1e9e670a6af8b`. The lead later cherry-picked the nonoverlapping CID-007 assignment/count update into this worktree at `b5deb1e36834e7c5a567ec1abd989825997dcb61` (board revision 90, 54 cards). The checks below initially ran on that base with the tracker changes uncommitted; the exact committed candidate must be verified independently. Environment: Node 24.22.1, pinned Playwright 1.62.1 and `/usr/bin/chromium` 155 on Linux.

| Command | Observed author result | Boundary |
| --- | --- | --- |
| `npm ci --ignore-scripts` | Installed the three lockfile packages with network permission; no dependency or lock change | Dependency installation only |
| Baseline `npm run check` | 73/73 tests plus policy/catalog/types/build passed | Existing foundation checks; not IDE/runtime acceptance |
| Baseline `node apps/delivery/browser-check.mjs` | 12 delivery UI checks passed | Real local HTTP and Chromium with explicit outage/text fixtures |
| Changed `npm run check` | 80/80 tests plus policy/catalog/types/build passed | Includes exact module coverage and strict static artifact boundaries |
| Changed `node apps/delivery/browser-check.mjs` | 13 checks passed | Same local server, with read-only three-question review display fixtures |
| Changed `node apps/delivery/static-browser-check.mjs` | 8 checks passed | Real nested-path static build and Chromium; explicit refresh/deployment fixtures |
| `npm run progress:generate` | Generated current 7/54 Done summary, module counts, S1 BUG-061 and next actions | Derived report only; no board mutation |
| `npm run build:delivery-site` | Allowlisted artifact built with board revision/hash, source commit and dirty-tree flag | Local build only; no hosted response or GitHub CI claim |

The static browser runner records the exact source commit, dirty flag, board revision and hashes, Playwright/Chromium versions, checks and fixture boundary in its JSON report. It captures desktop and 320px mobile screenshots. The local runner records its canonical snapshot hash and source status. Independent review should rerun these commands on the committed candidate and preserve those reports separately from author observations.

## Preserved failures and limitations

The first default-sandbox `npm ci --ignore-scripts` failed with `connect EPERM` fetching TypeScript from the npm registry. The first default-sandbox server suite failed four listening tests with `listen EPERM 127.0.0.1`; the option-only test passed. With the required network permission, the unchanged baseline installed and passed. These are execution-environment permission failures, not tracker behavior changes. A subsequent default-sandbox progress-generation attempt also returned `spawnSync git EPERM` despite git output being captured; generation succeeded with the same explicit execution permission.

During author implementation, a progress-generator syntax check rejected two mismatched template-string terminators. They were corrected before the passing generator/tests above. No failing product, browser, source-integrity or provider scenario was reclassified as passing through these tracker checks.

The refresh clock advances virtually in the static browser checks, and hidden state is explicitly overridden as a fixture. A subsequent deployment and attribution mismatch are HTTP route fixtures, not an observed GitHub Pages deployment. The code publishes no promise of a live URL. An actual Pages response, main-branch deployment and policy acceptance remain lead-owned follow-up checks.

No native Theia/Monaco source behavior, runtime images, provider fixtures or application dependencies were changed. BUG-061 remains a source-integrity blocker; live-provider acceptance stays blocked where the canonical board records it.

## BUG-062 workflow review correction

Independent V review requested changes to frozen `2b493632ef1199867f580d260f23a9042483699a`: an operator could choose a non-main branch for `workflow_dispatch`, and top-level Pages/OIDC write permissions were inherited by dependency/build/browser steps. This is an S2 static configuration defect; no remote workflow or deployment failure was observed.

The successor constrains both build and deploy jobs to `github.ref == 'refs/heads/main'`. Global permissions are `contents: read`; build has only `contents: read` and `pages: read` for read-only Pages configuration, while Pages/OIDC writes are explicit only on deploy. The focused workflow test rejects the original inherited-write/manual-dispatch configuration and checks the successor's branch, permission and artifact boundaries. No tracker application or browser behavior changes in this correction, and the original V request-changes finding remains preserved.

## BUG-063 local HTTP review correction

Independent V also found that unconditional SubtleCrypto hashing in `2b49363` prevents the previously supported local dashboard from loading on a non-localhost HTTP origin. W reproduced the original failure on clean `eab7ab0c2cd98b38e59099d929a1628cb8b1e05a` in actual Chromium at `http://tracker.test:<port>/`, using Chromium's hostname resolver to reach the loopback server. The actual origin had `isSecureContext: false` and no `crypto.subtle`; the board stayed hidden with `Cannot read properties of undefined (reading 'digest')`. This is a local dashboard regression, not a TLS, hosted-site or product-runtime result. The original report is retained at `/tmp/canvas-bug063-before-eab7ab0/report.json`.

The separate successor lets local no-attribution mode load without SubtleCrypto and explicitly labels the hash unavailable. It compares the loaded source bytes for unchanged rendering, preserving manual refresh and failure/recovery behavior. Published snapshot mode still requires SHA-256 before accepting board/module hashes or source commit attribution; it reports a clear secure-context requirement rather than displaying unverified progress. Both browser suites use the real insecure HTTP origin to verify this distinction: local mode loads, refreshes, preserves DOM and retains the previous record on a controlled outage, while the static snapshot refuses to load. The existing static hash mismatch, next-deployment and automatic-refresh controls remain unchanged. There is no fake TLS or missing-API property override in these controls.

## BUG-065 empty configured attribution correction

Independent V found a distinct static-mode gap: the original `snapshotSource` truthiness condition treated HTTP200 with an empty attribution body as local mode even though the static attribution URL was configured. W reproduced this on clean `13658c0b133bb56b38b189511486733165b5b003` with a real nested static artifact and an explicit empty-body route fixture: progress loaded without an error and its attribution incorrectly became `local canonical file`. The before report is retained at `/tmp/canvas-empty-attribution-before-13658c0/report.json`. This is an observed local browser control of a static source defect, not a remote hosting failure.

The successor keys attribution parsing and validation on the configured `attributionUrl`. Empty configured attribution now fails before state assignment. Focused static-browser controls require the previous verified record and commit label to survive a failed refresh, while an initial empty-attribution response must keep progress hidden. Recovery with valid attribution still clears the error. The original request-changes finding and clean `13658c0` check/browser results remain preserved; no local-mode fallback or dependency behavior changes in this correction.

## Current hosting route

The selected fallback is an owner-private Sites publication of the same eight-file static artifact. GitHub rejected Pages configuration through the current connection with HTTP 403, so the provided Pages workflow is conditional infrastructure, not an observed deployment. Source and delivery checkpoints continue to be pushed to CanvasTerminal.

The lead publishes an updated static snapshot at module checkpoints and verifies the returned saved version and deployment URL. The page checks the last published snapshot every 60 seconds; a newer Git commit does not imply that it is already deployed. Saved commit and board revision remain visible. Site identity is preserved in `hosting/tracker/.openai/hosting.json`; credentials are never stored there or in the repository. No backend API or mutable product data is added.
