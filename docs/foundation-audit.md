# CID-002 — Foundation, extension, and harness audit

Audit date: **2026-11-27**. Local starting revision: `2acabde9dc8d9c086f2804e08ba67fb26a128a89` on `audit/foundation`.

## Decision and evidence boundary

**Theia 1.77.0 is an available, credible scaffold for the next local architecture proof. Theia plus Hocuspocus is not a ready-made transactional shared filesystem.** Their extension points make the proposed source architecture plausible, but the application must supply the durable commit protocol, filesystem projection, validated patch application, and recovery behavior. Those capabilities are not verified by this audit.

This packet inspected primary source, npm metadata, source tags, and local tool availability. It did **not** install or build Theia, open a browser, run a collaboration server, connect an agent, create an E2B sandbox, test credentials, or inject a runtime failure. Live E2B/Claude/Codex acceptance remains blocked by the user's explicit decision to defer credentials. No live gate is passed here.

Two registry records preserve the discovery history:

- [Initial candidate check](evidence/foundation-candidates-initial-2026-11-27.json): 42 probes, 41 metadata successes, one `E404` for an upstream-private build helper.
- [Classified package audit](evidence/foundation-packages-2026-11-27.json): 41 available package specifications and one explicitly unavailable internal reference. It includes exact versions, licenses, peers, dependencies, tarball locations, integrity values, observation time, and the audit script hash.

An npm integrity value identifies the published archive; this metadata-only audit did not download and verify every archive. Registry availability is not installation, ABI, browser, integration, or security compatibility.

## 1. Actual upstream scaffold and version choice

The real browser product lives at [`eclipse-theia/theia-ide/applications/browser/package.json`](https://github.com/eclipse-theia/theia-ide/blob/93b8b1375b27e2455816993a8b3c3c0718bc960f/applications/browser/package.json). There is no `browser-app/package.json` at the initially guessed location. The stable `v1.77.0` tag resolved to `93b8b1375b27e2455816993a8b3c3c0718bc960f`. The upstream moving root was already a 1.78 prerelease when inspected; do not use `master` as a reproducible dependency pin.

Theia platform `v1.77.0` resolved to commit `17288a24d401a0ff8d72c11be75c39f1651d3320` (annotated tag object `3552ef1825cc132b6e4de25326895826fa336bce`). The product scaffold declares Node `>=24`, Yarn Classic, React/React DOM `^19.3.0`, and aligned Theia `1.77.0` packages. Use exact application pins and a lockfile, not the upstream caret ranges as a substitute for a reproducible build.

The upstream application is MIT-licensed; its Theia framework dependencies have their own EPL/secondary-license notices. Copying a scaffold's MIT field does not relicense its dependencies.

### Recommended local ARCH01 composition

This is a **small auditable starting set**, not a proven mathematically minimal dependency graph. Some entries are transitively provided, but listing required IDE capabilities explicitly avoids accidental omission during customization. The owner of the scaffold must verify install/build/runtime before accepting the set.

| Group | Exact recommendations | Purpose |
| --- | --- | --- |
| Browser shell | All at `1.77.0`: `@theia/core`, `@theia/editor`, `@theia/filesystem`, `@theia/workspace`, `@theia/navigator`, `@theia/monaco` | Application, source navigation, editor, workspace services |
| Standard UI/services | All at `1.77.0`: `@theia/keymaps`, `@theia/messages`, `@theia/preferences`, `@theia/userstorage`, `@theia/markers`, `@theia/outline-view`, `@theia/output` | Keybindings, settings, status, diagnostics and views |
| Local process proof | `@theia/process@1.77.0`, `@theia/terminal@1.77.0` | Demonstrate backend routing only; stock terminal behavior is not our isolated runtime adapter |
| App build | `@theia/cli@1.77.0`, `@theia/bundle-plugin@1.77.0` | Generate/bundle/start the Theia browser application |
| React peers | `react@19.3.0`, `react-dom@19.3.0`, matching `@types/react@19.3.0` and `@types/react-dom@19.3.0` | Satisfy the application/extension peer boundary |
| Extension compilation | `typescript@5.9.3` when the first custom Theia extension is introduced | App-owned TypeScript compilation; no unpublished monorepo helpers |

The CLI publishes `theia` and `theia-patch`; it does **not** publish `theiaext`. Do not copy the framework monorepo's `theiaext build` recipes into our app. [`dev-packages/private-ext-scripts/package.json`](https://github.com/eclipse-theia/theia/blob/17288a24d401a0ff8d72c11be75c39f1651d3320/dev-packages/private-ext-scripts/package.json) explicitly marks `@theia/ext-scripts` private, and npm returned `E404` for `1.77.0`. That is a confirmed packaging boundary, not a product bug.

Follow the product scaffold's public CLI workflow: native browser rebuild, `theia build --app-target=browser --mode development`, then `theia start` against an explicit fixture directory. These commands were inspected, not run in CID-002. Use one package-manager lockfile. A standalone npm application can consume the public CLI; adopting the entire upstream repository also brings its Yarn workspace/build conventions and product extensions.

Do not initially copy `theia-ide-product-ext`, all AI packages, `@theia/collaboration`, dev-container support, external API, remote services, or the marketplace into the ARCH01 shell. These add lifecycle and trust boundaries unrelated to proving two-workspace routing. Importing them is a separate dependency change requiring review.

### Follow-on capability packages, also available at 1.77.0

| Add when needed | Packages | Boundary to prove |
| --- | --- | --- |
| Search | `@theia/file-search`, `@theia/search-in-workspace` | Search must see the coherent source projection, not a stale or wrong workspace |
| Managed tasks | `@theia/task`, `@theia/variable-resolver` | Override execution through our runtime; command/CWD cannot follow UI focus |
| VS Code extensions | `@theia/plugin-ext`, `@theia/plugin-ext-vscode` | API compatibility, URI handling, source writes, process ownership |
| Multi-file editing | `@theia/bulk-edit` | A preview is not a durable multi-file transaction |
| Version-control UI | `@theia/scm` plus a separately audited Git implementation/extension | SCM UI alone is not complete Git behavior; checkout/reset must not bypass shared source |
| Extension discovery | `@theia/vsx-registry` | Pilot is curated; arbitrary runtime extension installation is not enabled by default |

## 2. Registry and engine matrix

All versions below were queried from `https://registry.npmjs.org` using exact specs in the recorded audit. An absent `engines` field is not evidence that every Node version works.

| Component | Observed candidate | Declared engine / license | Audit conclusion |
| --- | --- | --- | --- |
| Theia packages | `1.77.0` | Product scaffold Node `>=24`; framework `EPL-2.0 OR GPL-2.0-only WITH Classpath-exception-2.0` | Available; use a single aligned release |
| Theia Monaco core | `1.108.201` | Dependency selected by `@theia/monaco@1.77.0` | Preserve Theia's editor instance and package identity |
| React / React DOM | `19.3.0` | MIT; compatible with Theia core's declared React 19 peers | Metadata fit, not a mounted UI test |
| Hocuspocus server/provider/database extension | `4.9.0` | Server Node `>=22`; MIT | Pin the family together; source protocol/persistence work still required |
| Yjs | `13.6.33` | Node `>=16`; MIT | Satisfies Hocuspocus's `^13.6.8` peer range |
| y-protocols | `1.0.7` | MIT | Satisfies Hocuspocus's `^1.0.6` peer range |
| y-monaco | `0.1.6` | Node `>=12`; MIT | Declares `monaco-editor >=0.20.0`, not Theia's package; integration risk below |
| Claude Agent SDK | `0.3.332` | Node `>=18.14.0`; `SEE LICENSE IN README.md` | Not an MIT-library assumption; review commercial terms and current SDK requirements |
| Codex launcher | `0.172.0` | Node `>=16`; Apache-2.0 | npm launcher availability does not validate its platform-native binary or app-server schema |
| E2B SDK | `2.66.0` | Node `>=22.19.0`; MIT | SDK metadata only; managed service needs credentials and live acceptance |

The Claude candidate additionally declares peers for `@anthropic-ai/sdk >=0.93.0`, `@modelcontextprotocol/sdk ^1.29.0`, and `zod ^4.0.0`. Resolve and pin those in the runtime adapter's own packet, not the browser shell. The provider's [SDK documentation](https://code.claude.com/docs/en/agent-sdk/overview) describes SDK commercial terms and restricts third-party consumer-login reuse without separate approval. Native [Codex app-server](https://developers.openai.com/blog/codex-as-a-platform) is the intended product lifecycle boundary; obtain protocol schemas from the **pinned binary** during its local adapter proof.

### Local environment observations

- Node `v24.22.1`; npm `11.9.0`. The declared Node minima above are satisfied.
- Python 3, make, g++, pkg-config and Git are available; Yarn is not available.
- `pkg-config --exists` failed for `libsecret-1`, `x11`, and `xkbfile`. This means native-build fallback readiness is incomplete. It does **not** prove that a Theia installation will fail if suitable prebuilt modules are available.
- Theia core metadata includes native-related dependencies such as keytar, drivelist and the Parcel watcher. Terminal support also needs its native process stack. Test actual installation and rebuild; do not hide failures by globally disabling package scripts and then claim runtime support.
- Initial default-sandbox `npm view` attempts failed with `EPERM` at the managed network boundary. Repeating through the supported additional-network permission path succeeded. No proxy bypass was used. npm cache was explicitly placed under `/tmp/canvas-ide-audit-npm` for the successful audit.

## 3. Supported-feature matrix: intended support versus evidence

Nothing in this matrix is yet an implemented Canvas IDE capability. “Available boundary” means source or package support was inspected; “proof required” is the work that must precede a feature claim.

| Capability | Reuse / available boundary | Proof required before support |
| --- | --- | --- |
| Browser IDE shell, file navigation, ordinary text editing | Published Theia packages; real browser product scaffold | Build and open a real fixture; verify read/edit/save and two backend identities |
| File operations and custom source schemes | `FileServiceContribution` and scheme-scoped filesystem providers | Create/rename/delete and reconnect cannot bypass manifest validation |
| Collaborative typing | Existing Theia model/Yjs integration is inspectable | Bind to Theia models; remote selection/undo/Unicode; persist/recover acknowledged updates |
| TypeScript completion/diagnostics/rename | Theia plugin host plus curated language extension | Actual extension package/version/license, projected file paths, dependencies, bulk edit routing |
| Formatting / code actions | Editor and bulk-edit service seams | Same source authority; no whole-file overwrite of newer edits |
| Search | Theia search services | Confirm search sees the correct projection revision and excludes execution-only files |
| Git diff / SCM | Theia SCM/diff UI plus Git implementation | No reset/checkout/stage operation silently changes canonical source |
| Tasks | Task provider/resolver/runner APIs | Explicit execution checkout and durable run identity |
| Terminals | Existing terminal/PTY functionality | Input lease, browser detachment, snapshot context, writer quiescence; default backend terminal is insufficient |
| Agent chat and tools | Native SDK/app-server; Theia integrations as reference | Independent worker lifecycle, approvals, cancellation, session/environment consistency |
| Preview | Existing browser embedding/HTTP proxy concepts | Origin isolation, authentication and exact revision labeling |
| Extension ecosystem | Theia VS Code API compatibility and Open VSX | Per-extension license and behavior audit; no Microsoft Marketplace/Live Share assumption |
| Durable source/checkpoints | Yjs state encoding; Hocuspocus hooks | Explicit commit protocol, durable acknowledgments, atomic manifests, idempotent accept, crash/replay proof |
| Multi-workspace isolation | Independent Theia backend/process contexts | Identical paths/ports, wrong-token access, tenant credentials and external-database namespace tests |

The scaffold's root pins its VS Code built-in extension archive separately from Theia. Language-service functionality does not follow merely from installing Monaco. Before language feature acceptance, extract an allowlist from the pinned archive, retain each extension's version/license/hash, and verify it through the source provider. The [Theia extension documentation](https://theia-ide.org/docs/extensions/) and [code-server FAQ](https://coder.com/docs/code-server/FAQ) distinguish API support from Microsoft Marketplace access.

## 4. Source/API boundaries that affect implementation

### Theia offers the right seams, but not the complete policy

At the pinned platform commit:

- [`FileService`](https://github.com/eclipse-theia/theia/blob/17288a24d401a0ff8d72c11be75c39f1651d3320/packages/filesystem/src/browser/file-service.ts) accepts provider contributions keyed by URI scheme. It does not intercept a plugin's direct Node filesystem calls or a shell process.
- [`MonacoBulkEditService`](https://github.com/eclipse-theia/theia/blob/17288a24d401a0ff8d72c11be75c39f1651d3320/packages/monaco/src/browser/monaco-bulk-edit-service.ts) delegates to `MonacoWorkspace.applyBulkEdit` unless preview handling applies. The collaborative edit boundary must include this path.
- [`collaboration-instance.ts`](https://github.com/eclipse-theia/theia/blob/17288a24d401a0ff8d72c11be75c39f1651d3320/packages/collaboration/src/browser/collaboration-instance.ts) already binds Yjs to Theia's `MonacoEditorModel`, observes content changes and applies delta-based editor operations. Reuse its integration knowledge before creating another editor binding. It also carries host/session behavior that does not establish durable room ownership.

`y-monaco@0.1.6` has a standalone `monaco-editor` peer. Theia uses `@theia/monaco-editor-core@1.108.201`. Installing a second Monaco to silence a peer warning could create duplicate runtime/model identities. This is an observed package-boundary mismatch and an **untested integration risk**, not a reproduced defect. Choose a Theia-native binding/adaptation after a model-identity test; do not force an unproved package alias.

The stock browser product disables workspace trust and insecure-host warnings, and enables reload on reconnect. Those are starter-product defaults, not a tenant security policy. Explicitly review host authentication, trust, and reconnect behavior before exposing a fixture outside the local proof. Theia settings or a hidden toolbar cannot enforce runtime authorization.

### Hocuspocus supplies synchronization, not database atomicity

Hocuspocus `v4.9.0` resolved to commit `1293c71cd7d06567662cd8ea5bf75d20c09a8a8e` (tag object `c1af8f3a2ededc5d811c45d768d89429cdd79590`). Its [`Hocuspocus.ts`](https://github.com/ueberdosis/hocuspocus/blob/1293c71cd7d06567662cd8ea5bf75d20c09a8a8e/packages/server/src/Hocuspocus.ts) defaults storage debounce to 2 seconds and maximum debounce to 10 seconds. `handleDocumentUpdate` invokes change/store hooks after a Yjs update; its storage mutex serializes saves, not all application file-manifest transactions.

[`Document.handleUpdate`](https://github.com/ueberdosis/hocuspocus/blob/1293c71cd7d06567662cd8ea5bf75d20c09a8a8e/packages/server/src/Document.ts) invokes its update callback and queues or broadcasts the update without awaiting a database commit. Consequently, another browser receiving an edit is not evidence that it is saved. `onStoreDocument` errors leave in-memory state behind; a PostgreSQL rollback cannot reverse an already-mutated Y.Doc or retract all client observations. These are normal library boundaries, not upstream bugs.

**Feasibility conclusion:** the libraries can supply editor integration, CRDT convergence, transport, authentication hooks and state persistence primitives. Whether they meet our stronger source-transaction contract depends on additional application machinery and fault tests. The audit does not justify a “transactional source complete” status.

The source proof must implement and demonstrate:

1. An ordered, fenced authority for each workspace; source, execution and context identities remain distinct.
2. A persistence record containing the validated source update, manifest changes, revision and idempotency identity in one durable transaction.
3. A durable acknowledgment separate from provider synchronization; it identifies the committed revision actually covering the edit.
4. Recovery from database failure after in-memory application, including explicit pending/unsaved state and reconstruction from durable records. Do not silently claim rollback.
5. A checkpoint generated from one committed source/manifest revision. Content hashes must resolve before publishing availability.
6. Patch acceptance with affected-file preconditions and one durable result on retries; new human updates remain preserved and invalidate old checks.
7. A tested projection path for language/search services, with write bypasses blocked or routed to execution checkouts.

One workspace Y.Doc is a pilot constraint requiring memory/latency measurement. It is not yet evidence that large repositories or many warm workspaces will scale.

## 5. Proof blockers and next acceptance

These are findings for the lead's risk/blocker reconciliation; they are not a second delivery board.

| Finding | Classification | Next proof / disposition |
| --- | --- | --- |
| Theia 1.77.0 and supporting packages exist | Verified registry/source fact | ARCH01 still needs install, native rebuild, browser and dual-workspace behavior |
| `@theia/ext-scripts` is private and unavailable on npm | Confirmed packaging boundary | Exclude from app dependencies; use public CLI and app-local compiler scripts |
| Missing local native development-library discovery / Yarn | Observed environment limitation | Build owner chooses approved prerequisite setup or verified compatible image; record actual install result |
| Theia model versus standalone Monaco peer | Integration risk | Prove one editor runtime/model identity with chosen binding |
| Shared-source writer coverage | P0 architecture hypothesis | Format, refactor, rename, direct plugin writes, Unicode and Git operations |
| CRDT + manifest + checkpoint atomicity | P0 architecture hypothesis | Kill before/after commit, acknowledgment, projection and publication; compare hashes after replay |
| Background agent lifecycle | Confirmed stock API limitation plus unproved worker behavior | Theia's [AI external API](https://theia-ide.org/docs/external_api/) requires frontends; native worker must pass independent lifecycle tests |
| Live sandbox capture, provider recovery and live isolation | Explicitly blocked acceptance | User deferred credentials; keep relevant live gates blocked and do not infer them from mocks or package installation |
| External application database isolation | Configuration risk | Independent VMs sharing one writable database URL still share application data; require per-workspace resources/namespaces |
| License/extension entitlement | Release review requirement | Retain notices; inspect each bundled extension; do not infer licensing from the scaffold |

Open Collaboration Tools documents an in-memory server and host-oriented session model in its [README](https://github.com/eclipse-oct/open-collaboration-tools). It remains a useful source reference, not a second active synchronization authority alongside Hocuspocus. The [Agor license](https://github.com/preset-io/agor/blob/main/LICENSE) restricts a competing commercial agent-management offering; it is not the default product fork.

The next local packet can create the minimal scaffold and test two backend identities. Source persistence/patch-dependent feature development must wait for their own proofs. External pilot, durable provider, sandbox capture and recovery gates remain unpassed.

## 6. Reproduction and verification

From this checkout:

```sh
node --check scripts/audit/foundation-packages.mjs
node scripts/audit/foundation-packages.mjs --list
node scripts/audit/foundation-packages.mjs
```

The audit only calls `npm view` against the public registry. It does not install packages or execute package lifecycle scripts. npm can write its metadata cache to the explicit temporary directory; JSON evidence is written only when a caller redirects stdout. No credentials are read or provider requests sent. Three metadata requests run concurrently, with bounded timeouts and no automatic network retries.

It returns nonzero on an unexpected failed lookup or metadata mismatch. The explicitly named private-helper probe expects `E404`; a network failure cannot satisfy that expectation. The initial failed candidate selection is retained separately so this classification does not erase the original observation.

Successful metadata checks establish only the boundary stated in the evidence JSON. This packet's own syntax/diff checks are documentation/script validation, not independent approval of CID-002 and not ARCH01 or G0 acceptance.
