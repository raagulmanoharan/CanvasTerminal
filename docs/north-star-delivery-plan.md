# North star and delivery plan: FigJam for code

## 1. Product goal and the experience we are building

**A shared surface where humans work with other humans and agents to build software, with the approachability of FigJam.** The canvas makes work, inputs, ownership, previews and handoffs understandable. Existing IDE and agent capabilities do the development work.

This refines the existing scope; it does not replace the 54-card plan or its 11 modules. The primary journey is **two people, each working with an agent, on one web-app feature**. The user explicitly chose **Run each card**: connections supply context and outputs, while a person starts each card. There is no automatic downstream launch, Run chain action, live stdout-to-stdin pipeline or execution triggered by arranging the canvas in v1.

Current accepted progress is eight foundation/routing/delivery-tooling cards. The multiplayer product is not accepted. The S0 value STOP, unaccepted writer repair and deferred live-provider acceptance remain recorded. This plan is not a gate pass or permission to bypass prerequisites.

### The visible product

- The room opens on the shared canvas. A list, search and keyboard route exposes the same work without requiring spatial navigation. Viewports remain personal; following a teammate is explicit.
- Drag work cards from the palette and files/notes from the project panel. Move cards using their handles; selecting terminal text, typing, scrolling or using editor shortcuts must not move/delete cards or invoke canvas actions.
- A work card has an owner/controller, human or agent identity, clear state and primary action, with **Terminal / Preview / Changes** views. Preview appears inside the card when an authorized development server is available; expanding it uses the same preview resource and creates no new process.
- Newly created terminal or agent work cards receive their own execution workspace. A teammate joining an existing card observes its existing workspace/session. Terminal input has one explicit driver lease; transfer is visible and attributable.
- Reuse one focused Theia workbench per browser for editing files and reviewing diffs. Cards are lightweight resource views, not a full IDE instance per card. Mount terminal/preview renderers only when needed.
- Show **Team files**, **Card workspace**, **Inputs** and **Changes** as the ordinary vocabulary. Keep exact revisions, hashes, session IDs and runtime generations in details and provenance. Show freshness or ownership differences when they affect a decision.
- Status must distinguish running, waiting for approval/input, ready for review, failed, cancelled and unknown. A disconnected viewer is not a stopped run; a connected socket is not a durable save.
- Comments, activity and visible collaborator actions explain intent and next steps. Presence and cursors supplement substantive shared work; they are not the success metric.

### The flagship journey

Use a small web app with a filterable table and CSV export as the visible demonstration. Keep the existing API CSV fixture and independent oracle unchanged; add the UI/preview task as a separately versioned UX scenario.

1. Alice imports the repository into a private room. Bob joins independently. Both can understand the task and see who owns each work card.
2. Alice creates an implementation card using Claude; Bob creates a UI/validation card using Codex. Their workspaces are isolated. Files and a shared task note become visible input chips.
3. Each person starts their own card. They can discuss, inspect progress and continue shared authoring while the agents work. Native approvals and cancellation retain their supported semantics and initiator/room-owner restrictions.
4. Alice publishes a stable API/sample-output artifact. Bob connects that output to his card, inspects/accepts the selected input, and explicitly starts his next turn. Connecting or finishing Alice's card never launches Bob's card.
5. Each card exposes its application preview, startup logs and changes. The preview identifies its card workspace and health; it does not imply that unaccepted changes are already in Team files.
6. Bob reviews Alice's contribution while Alice continues unrelated work. Overlapping edits produce an explicit stale/conflict outcome; acceptance never overwrites a colleague silently.
7. The team composes a candidate, runs fresh checks, inspects the resulting app and creates a checked PR. Both agent contributions and both humans' substantive work are attributable.
8. They leave and return. Existing runs retain their real state. The room explains current inputs, completed/failed work, pending reviews and the next action without restarting anything.

The everyday narrative is two humans and two agents. **CID-605 still requires three independently authenticated users and both harnesses** for its existing qualification scenario; the third test participant exercises the established review/permission requirements. This narrative does not lower that bar.

## 2. Modules, reuse and interface decisions

The [canonical module map](../delivery/modules.json) remains the sole card-to-module inventory. Preserve every existing card ID and dependency.

| Module | Existing cards | Responsibility and user-visible success | Build ownership |
| --- | --- | --- | --- |
| Foundation and contracts | CID-001–007, ARCH-01 | Reproducible scaffold, explicit identities, trustworthy tracker and routing. Foundation progress never masquerades as a usable IDE. | F / L; existing independent assignments retained |
| Rooms and shared canvas | CID-101–104 | Private room, import, roles, draggable cards/frames, comments, presence, list/search and independent viewports. Two people can organize and explain shared work. | F rooms/import; W canvas |
| Collaborative editor | ARCH-02, CID-201–205 | Shared authoring, durable save, language tools, safe undo/file operations, focused editor and live/pinned file cards. Neither person's work is lost. | I authoring; W focused views |
| Durability | ARCH-03, CID-701 | Acknowledged source, checkpoints and recovery survive crashes and restore. | I proof; F recovery |
| Review and patches | ARCH-04, CID-501–504 | Review exact changes, accept atomically, resolve overlaps and hand off selected outputs safely. | F acceptance; W handoff/conflict UX; Q race fixtures |
| Execution and terminals | ARCH-05, CID-301–305 | Card workspace lifecycle, PTYs, driver transfer, managed tasks, embedded previews and coherent change capture. | R lifecycle/terminals; W previews |
| Native agents and context | ARCH-06, CID-401–405, CID-703 | Native Claude/Codex controls, pinned inputs, shared session events and honest usage. People supervise agents together. | R adapters; F context/quotas; W controls; Q comparisons |
| Tenancy and security | ARCH-07, CID-702 | Room, source, terminal, preview and artifact access follow the same permissions and revocation. | F boundaries; V qualification, independently reviewed by L |
| Capacity and operations | ARCH-08, CID-704–706 | Responsive canvas, accessibility, bounded footprint, upgrades, monitoring and recovery runbooks. | Q proof; W performance; F operations |
| Integration delivery | CID-601–605 | Compose reviewed contributions, check the exact candidate, create PR and return to the right work. | F composition/PR; R checks; W inbox; Q end-to-end |
| Pilot and outcomes | CID-801–802, CID-901–903 | Actual teams repeatedly deliver together with less coordination effort and acceptable quality/cost. | W onboarding; Q observations; L product decision |

### Reuse and boundaries

Retain Theia's editor/workbench and terminal capabilities, React Flow for the canvas, Yjs for collaborative data, PostgreSQL for durable authority and content-addressed storage for immutable content. Reuse Claude's native SDK and Codex app-server. Hocuspocus/transport is not the transaction authority; Git worktrees are not sandbox isolation. E2B and real provider qualification remain blocked as instructed.

Source revision, checkpoint, execution workspace/revision, context revision, native session, attempt and canvas node remain distinct. Shared source is authoritative; execution changes return through review. Closing/removing a card detaches a view. Explicit Stop/Cancel/Destroy identifies the actual affected work.

### Minimal interface additions, before dependent implementation

Add independently reviewed, versioned interaction contracts within CID-103, CID-304, CID-403 and CID-502 packets; preserve accepted v1/source-v2/patch-v2 exports:

1. **Resource views:** separate canvas node/presentation state from the referenced terminal, agent, file, artifact or preview resource. Layout services have no execution/acceptance authority.
2. **Preview reference:** bind scope, execution target/generation, authorized port, health and source/freshness information. Embedded and expanded views use the same resource. The browser supplies identifiers, never arbitrary backend origins.
3. **Per-card input draft/readiness:** record selected file/artifact/dependency references and the exact upstream attempt/output where applicable. Before launch, use existing `ContextService.pin` and per-attempt `RunService`/`RuntimeAdapter` to authorize and materialize immutable inputs. An edit to an input draft invalidates its prepared launch summary. No new graph scheduler is introduced.

Manual chaining has these fixed rules:

- Unpublished, unstable, missing or unauthorized required output blocks that card's Run with a specific recovery action. Completion makes an input available; it does not start a consumer.
- Existing output must be selected and pinned. A producer rerun never rewrites a previous consumer's context. Offer an explicit update to a new artifact/attempt.
- A recipient explicitly accepts a cross-person handoff. The default action for a new handoff is **Accept input & Run**, shown with the selected-input summary. Standalone **Accept input** records the selection without executing; already accepted pinned inputs use the ordinary **Run** action. A connection alone grants no execution or approval authority.
- Run freezes that card's semantic input/dependency selection and creates one idempotent attempt. Geometry changes do not alter it. Reject dependency cycles. Existing attempts keep historical inputs when cards or edges change.
- Recheck room membership, source/destination scope, target generation and applicable control rights at launch. Retries with uncertain launch outcomes reconcile the existing attempt instead of blindly starting another.

The current 37 maintained native patch files are an architecture cost, distinct from component test counts. ARCH-08/CID-706 must include a real upstream compatibility rehearsal, actual upgrade/review effort, authoring/extension-host footprint and named maintenance ownership. The lead must record a maintainability decision; failure or an unconvincing ownership case is flagged before expansion. Do not quietly replace collaborative source with ordinary isolated worktrees.

## 3. Sprint goals and exit validation

Use a two-week planning cadence for S0–S8; these are sequencing targets, not delivery-date promises. Gates and blocked prerequisites control advancement. S9 requires **four actual weeks** of outcome observation. Independent work may run in parallel only where its prerequisites are accepted.

| Sprint | User-facing goal | Main modules/cards | Required validation and success definition |
| --- | --- | --- | --- |
| **S0 — foundation and interaction validation** | Understand the proposed shared workflow and establish its safe foundations. | Existing CID-001–007 / ARCH-01–08; G0 review-preparation packet | Annotated two-human/two-agent journey plus a clearly labeled **nonexecuting** interaction prototype covers create/connect/run affordances, preview, ownership, handoff and review. Compare comprehension against the intended users' current workflow. Separately, all eight genuine architecture proofs remain required for G0. No prototype/mock can pass source/runtime/provider/security acceptance. |
| **S1 — rooms and shared canvas** | Join the same project, arrange work and understand a teammate's intent. | CID-101–104 | Independent owner/editor/viewer create, join, reopen and revoke access. Layout/comments persist; viewports remain personal; list/keyboard workflows work. Moving, connecting, deleting or reopening a view invokes zero execution or patch-acceptance operations. |
| **S2 — familiar shared authoring** | Edit related code together without losing either contribution. | CID-201–205 | Actual Theia typing/format/rename/undo/file-operation/offline races pass with real storage. Zero lost acknowledged edits, false durable-save claims or undo of independent peer work. Source cards focus the correct file and distinguish live content from pinned inputs. |
| **S3 — terminal cards and previews** | Run separate work, inspect a teammate's result and hand over terminal control. | CID-301–305 | Identical paths/ports in two isolated workspaces route correctly. Only the current driver writes. Embedded/expanded preview matches its target and generation. Reconnect/closing all views preserves server-owned work. Change capture is coherent or explicitly unstable. |
| **S4 — human–agent collaboration** | Two people supervise real agents through the same understandable card language. | CID-401–405 | Both native harnesses execute substantive work with exact pinned context, attributable shared events, approvals, cancellation and supported resume/inspection. Reconnect never duplicates a turn. Unsupported controls are explained. Real lifecycle acceptance remains blocked until its live prerequisites are available. |
| **S5 — manual handoffs and review** | Connect an exact output to another card, run it deliberately, and safely incorporate changes. | CID-501–504 | Producer artifact/hash/revision equals consumer input. Recipient accepts; consumer starts only on its own explicit action. Upstream reruns do not repin or launch downstream work. Concurrent/stale/overlapping accepts reject atomically; unrelated edits continue. |
| **S6 — collaborative feature delivery** | Deliver the flagship web feature through preview, review, fresh checks and PR. | CID-601–605 | Two humans and both agents make substantive contributions; the UI/preview scenario succeeds. Preserve CID-605's three-user/two-harness CSV qualification and independent oracle. Create a PR from the reviewed contributions at the exact checked candidate; this does not add a GitHub PR-approval or merge requirement. Return-to-room identifies current work without restarting it. G6 is internal completeness, not external pilot readiness. |
| **S7 — qualification** | Work safely through a full day, failures and upgrades. | CID-701–706 | Real restore/revocation/origin/runtime/agent tests, native comparison, load/accessibility/soak and clean-clone/upgrade rehearsal pass. No open critical integrity/security defects. S2/S3 deferrals have owner, workaround and expiry. G7 gates external pilot use. |
| **S8 — pilot activation** | Actual teams reach first joint value with limited assistance. | CID-801–802 | Enrol six actual teams; target at least 4/6 completing a qualified multiplayer/two-agent delivery within seven days. Record all enrolled teams, failures, unsupported paths and assistance. No invented participants or outreach. |
| **S9 — repeated team value** | Teams repeatedly choose the surface because collaboration is easier. | CID-901–903 | Four actual weeks: target 4/6 retained teams, median coordination time at least 25% lower on matched tasks without degraded correctness, at least 90% correct return orientation within 60 seconds, and the existing cost/paid-continuation evaluation. Human continue/revise/stop decision; no outcome inferred from canvas engagement. |

### Current next packet and the existing stop

When execution is separately authorized, record the revised north star and manual-card decisions as the basis for a **bounded S0 resumption**, not a passed value review: interaction-validation preparation and the outstanding safety proof work. The current stop remains historical evidence; do not delete it or mark G0 passed.

The engineering sequence is BUG-066 verifier repair and independent regression → actual BUG-061 delayed cross-file rename rejection plus fresh retry → the full 17 normal / 9 actual behavioral variants / 2 scratch writer qualification → durability and patch-acceptance proofs. Preserve existing failures. Stop and classify any unexpected result before another repair/build. Live-provider proofs stay blocked; do not ask for keys or use another project's secrets.

The nonexecuting S0 prototype is evidence preparation, with fixture states and no source, execution or approval endpoints. It cannot mark future production cards Done. Production S1 remains gated by G0, including its genuine live boundaries. No hidden bypass is introduced to accelerate the visible demo.

## 4. Validation and measurable success

All thresholds below are **planned targets, not results**. Freeze the task, protocol, software/provider versions and denominators before collecting evidence. Amendments are recorded rather than tuned after observing outcomes.

### The unit of success

A **qualified collaborative delivery** requires: at least two independently authenticated humans contribute source, substantive review or resolved coordination; two identified agent attempts contribute reviewed implementation/tests/validation; an exact output crosses a card boundary and is consumed by another task; fresh required checks pass on the integration candidate; and a PR is created from those reviewed contributions. Creating that PR neither merges it nor adds a required GitHub PR-approval round. Empty sessions, presence, card movement and terminal text saying “tests pass” do not qualify.

### Formative UX protocol

Use three real pairs/six developers on the same representative workflow. Compare their actual Cursor/VS Code/native-agent workflow with the proposed interaction flow; counterbalance order within pairs. Keep the repository, task, quality bar and tool budgets comparable. Record completion, assistance, confusion, context mistakes, manual copying and ownership disputes. Report human coordination time separately from model/provisioning wait, and also retain total elapsed task time.

| Question/behavior | Initial success target | Limits |
| --- | --- | --- |
| Basic discoverability | After one 60-second orientation, at least 5/6 people create a card, attach context, find preview and locate the handoff/review action without moderator routing. | Prototype tasks establish comprehension only; they cannot establish running software. |
| Safe manual handoff | All three pairs select the intended producer output and understand that the recipient must explicitly Run. | For working-product validation, inspect the actual consumer manifest and attempt; UI labels alone are insufficient. |
| Orientation | Each person answers owner, status, selected input and next-action questions within 60 seconds; at least 22/24 answers correct. | Identify simulated versus actual state and preserve assistance/errors. |
| Context/control safety | Zero undetected wrong-workspace, wrong-input or unauthorized execution decisions. | A silent error blocks the flow; do not average it away with faster completion. |
| Actual joint work | In working-flow evaluation, both people perform substantive tasks and both agents contribute reviewed work. | Scripted actors establish technical behavior, not human ease or adoption. |

Six developers provide formative evidence, not a statistical adoption claim. The six-team/four-week pilot remains separate. Participants must be real and authorized; this plan does not send invitations or claim recruitment.

### Engineering and harness qualification

- Retain the existing architecture and product acceptance catalog, including legitimate-positive controls for authorization and actual failure/recovery boundaries.
- Compare two independent editing identities, two terminal targets with identical paths/ports, stale lease/generation input, simultaneous human/agent changes, revocation, crashes and unknown launches. Zero silent source loss, cross-room disclosure, unauthorized action or duplicate destructive execution is acceptable.
- Verify manual links with upstream-not-ready, stable output, changed producer, changed draft, revoked access, incompatible/oversized input, stale review and repeated Run/Accept requests. Neither linking nor upstream completion may call a downstream execution endpoint.
- Native/product evaluation retains 40 tasks × two harnesses × native/product × three trials = **480 planned attempts**, matched conditions and independent grading. Preserve the proposed five-percentage-point noninferiority bar separately per harness; an inconclusive interval is not parity.
- Load qualification retains ten users, 100 cards, six terminals and two agents. Initial targets: p95 remote edit visibility ≤300 ms at a stated 100 ms RTT; p95 ordinary durable save ≤1 second; no sustained main-thread stalls over 100 ms; full core keyboard/list flows. Measure full Theia/extension-host/runtime footprint, not only the browser canvas.
- Retain eight-hour active soak, 24-hour lifecycle evidence, restore-by-hash checks, preview-origin separation and upstream upgrade/rollback rehearsal. Database failure must show pending/failed save rather than a false success to meet a latency target.

### Every sprint review

Record the exact same three questions: **Is this truly helpful for collaboration? Is UX easy enough to choose over Cursor or VS Code? Is it truly enabling multiplayer development?** Each answer has an accountable verdict, reason, exact revision, evidence and limitations.

Evidence must match the stage: early walkthroughs support a bounded design judgment; actual working journeys support usability; repeated team use supports adoption. Do not relabel an unproven claim convincing because it is early. If any answer is unconvincing or unproven, flag the user and pause affected advancement. Revised validation scope can be prepared explicitly while the broader gate remains unpassed.

## 5. Delivery process, tracking and defaults

Keep logical roles L lead, F foundation/contracts, I IDE, R runtime/agents, W workflows/canvas, Q verification and V independent review. Preserve existing per-card ownership/independence, including alternate verification where Q or V authored a packet. At most four independent build packets, two reviews, two verifications and one qualifying integration candidate may be active.

Each packet names its user-visible outcome, human–human/human–agent journey, prerequisites, API/contract changes, supported controls, exclusions, tests/negative controls, success definition and exact evidence boundary. Use the existing Backlog → Ready → Building → Review → Verification → Ready to merge → Done flow; blockers remain separate.

Before the next build: establish baseline → reproduce/classify defects → implement the bounded packet → run applicable checks → obtain independent review and verification → qualify the integrated revision → record the sprint value decision. A passing retry never erases the earlier failure. Bugs record observed behavior; risks record assumptions; missing services/evidence remain blockers. Closure requires an independently passing regression at the fix revision.

The lead alone updates the canonical board, regenerates `docs/PROGRESS.md`, commits safe source/evidence and verifies pushed refs in CanvasTerminal. Update the owner-private tracker at module checkpoints and report module, completed change, checks, blocker and next step. Do not publish credentials, private fixture configuration, raw prompts/source in analytics or unaccepted features as shipped.

Locked defaults: two-to-six-person JS/TS web-app teams; GitHub repositories; native Claude and Codex; each newly created work card has its own workspace; whole-file/published-artifact context in v1; manual Run per card; one focused Theia per browser; existing third-user CSV qualification; no automatic chain scheduler or cross-room edges. Later scope remains separately gated. The detailed [build specification](build-specification.md), [architecture contracts](architecture-contracts.md), [evaluation protocol](evaluation-protocol.md) and canonical board remain the implementation references.
