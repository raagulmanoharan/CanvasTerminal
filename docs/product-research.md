# Product research: multiplayer canvas IDE

Research date: **2026-11-27**. Repository snapshot inspected: da6738cce5f789a22168a48c23fcdc28f1cccd1f. At that snapshot, CID-001–004 were accepted and ARCH-01 was building. The canonical board remains authoritative.

This packet uses primary product documentation, vendor sites, public repositories, and our local contracts. “Documented” means a primary source states a capability; it does not mean we independently executed it. No competitor accounts, customer interviews, paid pilots, live sandboxes, or provider sessions were tested. Audience, differentiation, and outcome thresholds below are hypotheses or proposed defaults.

Live E2B, Claude, and Codex acceptance remains deferred by the user. Research does not satisfy an architecture, security, recovery, provider, or release gate.

## 1. Finding and product hypothesis

**This is an existing category.** Spatial agent terminals, files, worktrees, previews, and context connections already have direct competitors. Multiplayer editing, shared AI conversations, isolated agent tasks, reviewable changes, and persistent development environments also appear in established products.

Catenary is particularly close: native agent terminals, Monaco, browser panels, context wires, task worktrees, and a canvas are documented. OpenCove and Codeg also organize development spatially; 49Agents advertises shared canvases and coworking. Replit, Conductor, Zed, Cursor, Warp, Codex, and Paradev cover substantial surrounding workflows.

The initial positioning hypothesis is **a shared development room where people and coding agents work in isolated environments, connect versioned context, and land changes through a reviewable path**. This is not a uniqueness claim.

Test whether a team benefits from one inspectable chain:

**human source revision → checkpoint → isolated execution → pinned context/artifacts → reviewed proposal → accepted source transaction → checked integration candidate.**

The intended value is understanding and coordinating changes while humans keep editing. Putting terminals on a canvas is already available.

| Whitespace hypothesis | Evidence required | Falsifier | Existing work |
| --- | --- | --- | --- |
| Versioned context reduces handoff mistakes. | Recipients identify exact input revision, producing run, and stale dependencies quickly; fewer corrective reruns than baseline. | Competitors provide equivalent traceability, or teams do not use it and errors do not fall. | CID-403/502/604/802 |
| Shared source plus reviewed execution changes improves concurrent work. | Two humans preserve independent edits while accepting useful agent output; overlap requires explicit resolution. | Teams prefer separate branches/PRs, or shared source creates more waiting and conflict work. | ARCH-02–04; CID-201–203/501–504 |
| Spatial overview improves supervision. | Faster return-to-work orientation and less coordination time than list/tab layouts, at equal correctness. | List view performs equally or better and teams abandon spatial organization. | CID-103/104/204/704/802 |
| Persistent rooms improve teamwork. | Returning teammates understand progress and continue authorized work without reconstructing scattered chats. | Shared agent-session links or existing PR workflows provide equivalent value with lower adoption cost. | CID-104/404/604 |
| Teams pay for coordination improvement. | Actual paid continuation and repeated multiplayer delivery over four weeks. | Use remains solo experimentation, repeat use disappears, or nobody pays at the recorded offer. | CID-801–903 |

A matching competitor falsifies uniqueness, not necessarily demand. Useful audience, superior execution, and sustainable cost still need evidence.

## 2. Competitive assessment

“Direct” describes overlap in the job or interface, not identical implementation. “Unknown” must not be presented as “absent.” All sources were accessed on **2026-11-27**.

### Direct and close competitors

| Product | Documented overlap | Implication and evidence boundary |
| --- | --- | --- |
| **Catenary** | Desktop canvas with native CLI agents, terminals, Monaco, browser panels, context wires, separate task worktrees, and TerminalMap as another view of running work. [R15][R17] | Very close surface overlap. File pins pass paths; agents read the files. Wires permit requests or optionally relay completed turns. [R16] Our pinned checkpoint/hash references are a specific behavior to compare, not evidence that Catenary lacks all provenance or recovery. Human shared-source semantics were not established. |
| **OpenCove** | Canvas for Claude Code, Codex, terminals, tasks and notes; persistent workspaces, archives, directory/worktree separation, and experimental worker-hosted browser UI. Its stack includes React Flow, xterm.js and node-pty. [R18] | README labels it alpha. Browser access does not establish independent-user roles, collaborative source transactions, or tenant isolation. Inspected license is MIT. [R19] A possible bounded reuse reference, not a qualified component. |
| **49Agents** | A 2D IDE across teams/projects/machines; shared canvases/coworking in its company offering. [R20] Repository describes persistent layout, tmux terminals, Monaco, multiple machines and relay architecture. [R21] | Team collaboration needs direct testing. README names BSL 1.1: marketing wording does not make it a permissive source grant. Shared-source, isolation and recovery details remain unverified. |
| **Codeg** | Multiple canvases containing agent conversations, files, folders, notes and terminal shells; parallel agents on a board. [R22] | Its docs distinguish underlying conversations/files from canvas-owned terminal shells; deleting a canvas closes its terminal-card processes. Compare this concrete lifecycle choice with our view/execution separation. Human multiplayer was not established. |
| **Replit** | Real-time collaborative editing and shared execution results. [R01] Agent tasks run in isolated project copies, queue dependencies and become reviewable before application to main. [R02] Replit Design has an infinite canvas and frame snapshots as agent context. [R03] | Claims that it lacks a canvas or isolated agent tasks would be wrong. These sources do not establish conformance to our proposed immutable cross-workspace input and concurrent source-acceptance protocol. Test the combined workflow. |
| **Conductor** | Current homepage advertises real-time multiplayer prompting, workspace links, activity/following and isolated cloud microVMs. [R26] Docs support multiple agents in one workspace or separate workspaces/branches with review paths. [R27] | More than a solo-agent tab manager. Shared-workspace agents may edit the same files. Concurrent human edits, stale reviews, snapshots and crash recovery need hands-on comparison. |
| **Zed** | Persistent channels, shared projects/notes, collaborative editing with language services and independent navigation. [R06] Parallel Agents supports built-in/external agents, terminal threads and optional worktrees. [R07] | Multiplayer plus external agents already exists in an IDE. Channels docs say following a terminal is not supported like following an editor; do not generalize that narrow limitation into lack of teamwork. |
| **Cursor** | Isolated agent worktrees, review, commits/PRs and returning results to main. [R28] Its Canvases are interactive artifacts beside chat, with sharing. [R29] | That canvas has a different meaning from an infinite terminal workspace. Worktree management and agent review are established capabilities; compare the actual interaction models. |
| **Codex** | First-party worktree docs describe parallel chats, managed Git worktrees, background work, local/worktree handoff and connected-device review. [R30] | Native-provider workflow is an essential baseline. Coordination value cannot justify materially degrading harness success, latency or controls. |
| **Paradev, formerly Superset** | Current site identifies the rebrand and documents parallel agents with separate worktrees/branches, persistent sessions, review and local/cloud operation. It acknowledges possible merge conflicts. [R31] | Compare the current product. Site says MIT; adopting code still requires inspecting the selected revision and dependencies. Shared human source and our full acceptance protocol were not verified. |

### Adjacent products and precedents

| Product | Documented overlap | Implication and evidence boundary |
| --- | --- | --- |
| **VS Code Live Share** | Collaborative editing/debugging, forwarded servers, and host-controlled shared terminals with read-only or read/write access. [R04][R05] | A shared terminal uses the host environment, unlike independent execution checkouts. Current Microsoft docs put the VS Code extension in maintenance mode with no planned new features; Visual Studio 2026 removed Live Share. Do not say the VS Code extension was removed. |
| **GitHub Codespaces** | Remote development with Live Share in browser or desktop VS Code. [R08] Processes can continue after disconnect, subject to lifecycle/idle stopping. [R09] | Closing the host's codespace ends Live Share even if the environment remains active; owner inactivity can stop it while guests work. Useful host-departure comparison. Codespaces is infrastructure, not a reusable product source tree. |
| **CodeSandbox** | Current official site emphasizes isolated sandboxes, snapshots/forks, hibernation and parallel agent execution through its SDK. [R10] | Credible infrastructure comparison. Current live-editor multiplayer was not established: the attempted live-sessions docs URL was inaccessible. That is a research limitation, not absence. Startup/scale claims were not benchmarked. |
| **Wave Terminal** | Widgets, saved workspaces, terminal/AI history, attachments and AI access to terminal output/files/widget screenshots. [R11][R12] | Strong terminal-context precedent. Saved layout/history does not automatically establish durable shared-source transactions or running-process guarantees. Human multiplayer was not established. |
| **Warp** | Local/cloud multi-agent orchestration, multiple runtimes, repository isolation/review and live agent-session sharing with viewing/steering. [R13][R14] | Shared agent execution/control already exists. Immutable provenance and concurrent source acceptance need direct comparison. |
| **Consept** | Parallel Claude Code/Codex terminals on a canvas. Docs explicitly say layout does not isolate files; users choose separate directories/worktrees. [R36] | Separates spatial organization from isolation. It documents fresh shells after restart and saved-conversation resume as different from reconnecting to a live terminal. |
| **Haystack Editor** | Repository describes canvas editing/navigation/debugging, extensions and canvas workspaces. [R23] | Historical design precedent. Inspected license is PolyForm Strict, not MIT. [R24] Old domain redirects to a different Haystack agent-verification product. [R25] Do not infer maintenance status or commercialization rights from an old README. |

### Tests before differentiation claims

Use the same small repository and brief. Record product version/plan, provider, environment and manual workarounds.

1. Two humans edit related source while two agents work independently.
2. One agent's exact output becomes another's input; the producer subsequently changes.
3. A reviewer identifies the source and input versions behind a result.
4. A reviewed patch encounters both an affected-file edit and an unrelated-file edit.
5. All human clients leave and return to the true run state.
6. A participant loses access during an active session.
7. A team returns the next day without rebuilding its mental context.
8. A checked candidate or target branch changes, making results stale.

Record **supported / supported with manual work / blocked / not tested** with evidence. “Not documented” is not “unsupported.” Do not choose only weak baselines such as unorganized terminal tabs.

## 3. Reuse and architecture implications

Retain **Theia 1.77.0** for the current proofs. The accepted local audit identifies its scaffold, extension seams, pins, licenses and unresolved risks. This research does not justify switching mid-proof. Theia supports composition from existing editor, terminal, navigator and other extensions; it is independently developed, not a VS Code fork. [R32]

| Layer | Decision and reuse value | Work that remains ours |
| --- | --- | --- |
| **Pinned Theia application** | Selected editor/workbench, navigation, keybindings, language/extension infrastructure and filesystem/terminal seams. | Explicit routing, shared-source authority, approved writers, canvas bridge, runtime integration, permissions and recovery. |
| **Code-OSS / OpenVSCode Server / code-server** | Keep as evaluated alternatives. Code-OSS is MIT; OpenVSCode provides a browser-accessible VS Code-based environment. [R33][R34] | Customization, upstream maintenance, source interception, multiplayer and extension distribution. Microsoft Marketplace and some Microsoft extension rights are not inherited automatically. [R35] |
| **React Flow** | Selected pan/zoom, nodes, edges and spatial rendering foundation; used in related OpenCove stack. [R18] | Domain identity, graph semantics, list/accessibility, persistence, performance and authorized execution. A drawn edge has no inherent execution meaning. |
| **Yjs / transport** | Reuse shared data types and transport/presence. | Durable transactions, save acknowledgments, file operations, fencing, manifests, projection and recovery. Hocuspocus hooks alone do not prove these. |
| **Claude Agent SDK / Codex app-server** | Reuse native lifecycle, sessions, tools, events and supported controls. | Durable controller, identity/capabilities, authorization, budgets, reconnect and unknown-outcome handling. Live tests remain deferred. |
| **E2B** | Selected execution-isolation/runtime candidate, pending proofs. | Actual capture/snapshot semantics, background writers, credentials, ports, databases, lifecycle and full cost. An SDK does not prove our isolation boundary. |
| **CodeSandbox SDK** | Infrastructure comparison only. [R10] | No switch proposed; changing providers requires repeating affected runtime/security proofs. |
| **OpenCove source** | Bounded reference/reuse candidate after review; inspected MIT license. [R18][R19] | Compatibility with Theia, authoritative source, permissions and revision contracts. Do not import the architecture wholesale. |
| **Catenary / 49Agents / Haystack Editor** | Product/design references; no source reuse assumed. | Inspected licensing is proprietary, restricted/source-available, or not fully audited. Any source adoption needs explicit review. |

### Questions to resolve early

| Question | Required resolution | Existing coverage |
| --- | --- | --- |
| Can supported writers preserve shared source? | Inventory typing, formatting, code actions, bulk edits, rename, plugin writes, Git, tasks and shells; unsupported direct writers fail visibly or use execution checkouts. Preserve Theia's Monaco identity. | ARCH-02; CID-202; R-01/R-07 |
| What is saved? | Acknowledged revisions survive crashes; manifests/checkpoints are coherent; projection remains a cache. | ARCH-03; CID-201; R-02 |
| What if a human edits during review? | Affected-file versions, atomic acceptance, idempotent retry, explicit conflict, unrelated edits preserved. | ARCH-04; CID-501–504 |
| Is a terminal actually isolated? | Explicit file/process/port scope; databases namespaced or visibly shared. A Git worktree is not a security boundary. | ARCH-01/05/07; CID-301–305; R-03/R-05/R-08 |
| Does browser departure change execution? | Controller-owned runs, subscriber independence, native inspection, truthful unknown state, no blind relaunch. | ARCH-06; CID-401–404; R-04 |
| Does output become context or authority? | Immutable artifacts, retained scopes/provenance, renewed authorization, artifact text treated as data. | CID-403/502 |
| Can teams afford the full system? | Include authoring backends/extension hosts, models, sandboxes, storage, idle capacity and support. | ARCH-08; CID-405/705/902; R-06 |
| Can users avoid canvas management? | Search, frames, list view, keyboard actions and a focused Theia workbench; avoid an IDE instance per card. | CID-103/204/704 |

**Current interface boundary:** Edge distinguishes context, artifact and dependency relationships. ContextArtifact carries immutable blob/provenance references. This does not yet specify arbitrary JSON schemas, live stream types or stdout-to-stdin pipelines. MVP promises versioned file/artifact context and explicit dependency order. Rich schemas and streaming require a contract amendment plus their own validation/failure semantics. This research proposes no public API change.

## 4. Audience and user journeys

### Initial audience hypothesis

Recruit existing TypeScript/JavaScript web-app teams using GitHub review and Claude Code or Codex regularly: initially **two to six engineers**, with at least two participating in a feature. The buyer hypothesis is an engineering lead facing material coordination, review and context-reconstruction costs.

Start with backend/client-dependent features, bug investigations passing logs/reproductions, scoped refactors with independent validation, and work that spans sessions. Qualify supported web repositories and reproducible environments first. Broad language coverage, arbitrary enterprise extensions, large monorepos, local GPUs and regulated-production workflows are outside initial qualification. No interviews or willingness-to-pay observations have occurred.

### Two humans and two agents: filtered CSV export

**Amina** is room owner/implementer; **Ben** is editor/reviewer. **Claude** implements; **Codex** plans/tests validation independently. Use the existing CSV fixture's published behavior: preserve health and JSON behavior; authorization before reading; filtering; streaming; escaping; Unicode; invalid-query handling.

| Step | User experience | Required behavior | Cards |
| --- | --- | --- | --- |
| **1. Open a room** | Amina imports and confirms setup; Ben joins an authorized invitation. They share cards with separate viewports. | Recoverable import/setup errors, private room, server-enforced roles. | CID-101–104 |
| **2. Establish the task** | Place brief, files and shared note. A source card focuses its Theia file. | Both edit authoritative source; distinguish pending/durable save. Moving a card never executes anything. | CID-201–205 |
| **3. Prepare work** | Separate implementation and validation execution cards show intended workspace/provider/inputs. | Explicit execution targets and pinned input revisions; identical paths/ports do not collide. | CID-301–304/403 |
| **4. Run in parallel** | Claude implements; Codex develops visible validation in its own checkout. Humans continue editing/discussing. | Explicit Run creates durable attempts. Output does not silently alter source. Approval/cancel follows initiator/owner rules. | CID-401–405 |
| **5. Share output** | Claude publishes a proposal, sample CSV and summary. Ben connects output to Codex as context. | Immutable execution revision or explicit capture failure. Connection retains producer identity; it neither runs Codex nor replaces files. | CID-305/403/502 |
| **6. Validate handoff** | Ben explicitly starts a follow-up using pinned output. | New attempt records context revision. Native session reuse requires compatible retained execution state; otherwise new session is explicit. | CID-402–404/502 |
| **7. Review concurrency** | Ben reviews implementation; Amina reviews validation. Unrelated human edits remain; overlap produces stale review/conflict. | Exact affected versions, atomic whole-file proposal acceptance, deduplicated clicks, new review after resolution. | CID-501–504 |
| **8. Check integration** | Create a candidate, run required checks, inspect output/preview and applicable results. | Exact candidate checks; candidate/base movement invalidates readiness. Missing checks never mean verified. | CID-601–602 |
| **9. Deliver and return** | Create checked PR; later the inbox explains changes, completed runs and next actions. | PR matches checked candidate; source, artifacts, attempts and reviews remain traceable. | CID-603–605 |

**CID-605 already requires THREE users and both harnesses.** The two-human story is the minimum usability narrative, not a lowered acceptance threshold. Add an independently authenticated third reviewer in the actual CID-605 execution.

The CSV fixture is an API task. Its authentication objects are fixture inputs; it excludes production auth, network transport, UI and spreadsheet-formula sanitization. It proves none of those boundaries.

### Failure and return flows

| Trigger | Required visible outcome |
| --- | --- |
| Setup/provider start fails | Preserve task and pinned inputs; show actual failure/recovery; never invent a running agent. |
| Connected source/artifact changes | Active run keeps pinned input; show freshness for next decision; no automatic replacement/rerun. |
| Human edits offline | Mark pending; authorized reconnect resends safely. Revocation preserves an exportable draft without room writes. |
| All browsers close | Controller continues; reopening reads actual state/events. Close/delete view is distinct from cancel. |
| Runtime disappears or acknowledgment is lost | Preserve attempt and confirmed/unknown outcome; no blind duplicate execution. |
| Background writer prevents capture | Explicit capture_unstable; no mixed-generation revision published. |
| Affected file changes during review | Reject entire stale acceptance, refresh review/conflict path, preserve unrelated source. |
| Check fails or becomes stale | Retain failure and tested revision; keep candidate unverified pending applicable fresh results. |
| Participant revoked | Source, artifacts, terminals, previews and mutations obey server revocation; shared URLs/hashes are not enduring grants. |

## 5. MVP, later scope and delivery gates

The canonical 54-card board is the build plan. The [north-star delivery plan](north-star-delivery-plan.md) aligns its existing modules and sprint validation with the clarified FigJam-for-code experience and manual Run on each card. This document creates no alternate dependency path.

| Stage | Outcome | Cards / gates |
| --- | --- | --- |
| Architecture foundation | Reused IDE/harness contracts; real routing, writer, persistence, acceptance, capture, lifecycle, isolation, capacity and compatibility proofs. | CID-001–004; ARCH-01–08; G0 |
| Shared authoring | Rooms/roles, import/setup, canvas/list, layout/presence/comments, shared source/file operations/recovery, focused Theia and source cards. | CID-101–205; G1–G2 |
| Controlled execution | Isolated cards, terminal leases, managed tasks, previews, stable proposals. | CID-301–305; G3 |
| Agents and context | Native Claude/Codex, frozen context, shared controls/approvals, usage/budgets. | CID-401–405; G4 |
| Review and delivery | Atomic acceptance, within-room handoffs/freshness/conflicts, integration/checks, PRs and return-to-room inbox. | CID-501–605; G5–G6 |
| Qualification | Recovery/security, native comparison, performance/accessibility/soak, operations/cost, clean-clone/upgrade rehearsal. | CID-701–706; G7 |
| Pilot and decision | Six-team onboarding, matched baselines, four real weeks, costs, paid continuation, continue/revise/stop. | CID-801–903; G8–G9 |

G6 is internal functional completeness; external pilot readiness still requires G7. Later possibilities—not new commitments—include schema-validated outputs, live process streams, automatic graph triggers, more providers, arbitrary extensions, cross-room links, enterprise identity/policies and broader runtimes. Each needs scoped cards and affected proofs.

Keep v1 restrictions: explicit Run; no execution from layout/connections; no implicit patch acceptance; immutable input references; cross-room/cross-tenant edges rejected.

## 6. Success criteria and evaluations

The following targets are **proposed, not observed results or retroactive gate changes**. Freeze evaluation versions before collecting pilot data; preserve and explain amendments.

### Definitions

- **Qualified delivery:** exact source/integration candidate, fresh required checks, review record and created PR. Terminal text saying tests pass is insufficient.
- **Multiplayer delivery:** at least two separately authenticated humans contribute source, substantive review or resolved coordination. Watching/moving cards/launching agents alone do not count.
- **Two-agent delivery:** two identified attempts contribute reviewed implementation, tests or validation; empty sessions do not count.
- **Coordination time:** human time finding context, explaining status, transferring inputs, resolving ownership and reconciling results; implementation/review time reported separately.
- **Context mistake:** unintended source revision, target, artifact version or incompatible session state used.
- **Prevented unsafe action:** stale acceptance, unauthorized request or unstable capture correctly blocked; count separately from delivered mistakes.
- **Week-four retained team:** enrolled team completes a qualified multiplayer delivery during days 22–28 with two human contributors.
- **Paid continuation:** actual payment at a recorded offer, not stated interest.

### Proposed pilot targets

| Measure | Target | Measurement |
| --- | --- | --- |
| Activation | At least **4/6 teams** complete qualified multiplayer/two-agent delivery within seven days. | Include all teams, failures, unsupported paths and time-to-activation. |
| Week-four retention | At least **4/6 teams** meet the retained-team definition. | Four actual weeks; exact denominator. |
| Coordination improvement | Median team-level time falls **≥25%** on matched tasks. | Within-team baseline/product, counterbalanced order, comparable complexity, preserved correctness. |
| Return comprehension | **≥90%** correct owner/status/input/next-action answers in **≤60 seconds**. | Scripted return after a break; compare recorded truth; include keyboard/list users. |
| Quality | No observed source loss, unauthorized execution/disclosure or destructive duplicate execution; correctness must not decline for speed. | Existing integrity/security tests, independent grading, pilot incidents. |
| Paid continuation | At least **3/6 teams** pay at recorded experimental offer. | Payment and continued-use evidence. |
| Economics | Positive contribution after measured infrastructure/support, credible path to chosen margin. | Revenue, model/runtime/authoring/storage/egress/idle cost and support hours; include customer-paid provider spend separately. |

Six teams give a directional decision, not precise market-size or retention estimates. Preserve rejected invitations, attrition, selection and onboarding assistance. Pricing remains a CID-902 experiment; this packet authorizes no outreach.

### Native-versus-product agent evaluation

CID-703 specifies **40 tasks × 2 harnesses × 2 conditions × 3 trials = 480 planned attempts**. Evaluate Claude and Codex separately in native and integrated conditions.

Proposed corpus: 12 feature additions, 10 bug fixes, 8 refactors, 6 validation/test tasks and 4 dependency/setup tasks. CSV is one versioned fixture, not the whole corpus. Build/review the corpus under CID-703; do not expose hidden oracles.

1. Pair repository revision, instructions, native harness/model, tools/network, approvals, resources and time budget.
2. Randomize/interleave order to reduce provider/time effects.
3. Fresh sessions unless a versioned continuation case explicitly requires otherwise.
4. Grade immutable results in an independent verifier with external time/output limits.
5. Retain every planned attempt; distinguish task/product/infrastructure failure, cancellation and unknown outcome.
6. Retried attempts remain separate; later green does not erase failure.
7. Report correctness, time, interventions, model/tokens/runtime cost and platform overhead by harness/family.
8. Cluster repeated trials by task when estimating paired uncertainty; 480 attempts are not 480 independent task designs.

Proposed noninferiority margin: **5 percentage points**, separately per harness. If the interval cannot rule out a larger success regression, report inconclusive. Do not revise margins or silently expand the study after seeing results.

Proposed median platform overhead: **≤10%** of native wall time on matched successful tasks; report paired analysis and cold/warm provisioning. Speed cannot compensate for lower correctness.

### Product conformance is separate

| Concern | Existing coverage |
| --- | --- |
| Editing/undo/format/rename/encoding/offline/save | ARCH-02/03; D01–D09 |
| Concurrent, idempotent acceptance | ARCH-04; D10–D12 |
| Workspace/port isolation and input ownership | ARCH-01/07; D13–D15 |
| Departure/dispatch/runtime loss | ARCH-05/06; D16–D18; D28 |
| Pinned context and check freshness | D19–D21; D29 |
| Independent grading/bypass resistance | D22 |
| Authorization/artifacts/revocation/previews/paths | ARCH-07; D23–D27 |
| Upgrade compatibility | ARCH-08; D30 |

All 38 scenarios retain their declared real boundaries. Catalog validity, reference-fixture success and mock providers cannot pass product gates.

### Performance and operational envelope

Use **10 users / 100 cards / 6 terminals / 2 agents**, recording browser/build, resources, network, repository size, output rate and retained-log limits.

Proposed initial targets within that stated envelope:

- p95 remote edit visibility ≤300 ms with a stated 100 ms network round trip.
- p95 durable save acknowledgment ≤1 second in normal operation.
- No sustained main-thread stalls over 100 ms, retaining ARCH-08's requirement.
- No output loss inside configured retention.
- Every core run/review action available through keyboard/list.
- Eight-hour active soak and 24-hour lifecycle evidence under CID-704.
- Full active/idle cost including Theia backends and extension hosts.

These are not universal latency guarantees. A database outage must show pending/failed persistence, not a fast in-memory “save.”

Analytics should record scoped IDs/timestamps for joins, commits, context pins, attempts, artifacts, reviews, checks and PRs. Keep raw source, terminal content, prompts and secrets out of product analytics; diagnostic retention requires separate operational authorization.

### Continue, revise or stop

CID-903 presents engineering readiness and product evidence:

- **Continue:** gates pass; teams repeatedly deliver together; coordination improves without quality loss; paid continuation/cost supports investment.
- **Revise:** value concentrates in a narrower job such as asynchronous review or artifact handoff; adjust around actual use.
- **Stop/pause expansion:** unresolved integrity/security, material native-harness regression, or no repeat multiplayer use/paid continuation.

Canvas engagement and agent-launch counts do not substitute for safe delivery and repeated team use.

## 7. Source register and limits

All links retrieved **2026-11-27**. Recheck close competitors before pilot recruiting or external differentiation claims.

[R01]: https://replit.com/collaboration
[R02]: https://docs.replit.com/features/agent/task-board
[R03]: https://docs.replit.com/design/canvas
[R04]: https://learn.microsoft.com/en-us/visualstudio/liveshare/quickstart/share
[R05]: https://learn.microsoft.com/en-us/visualstudio/liveshare/use/share-server-visual-studio-code
[R06]: https://zed.dev/docs/collaboration/channels
[R07]: https://zed.dev/docs/ai/parallel-agents
[R08]: https://docs.github.com/en/codespaces/developing-in-a-codespace/working-collaboratively-in-a-codespace
[R09]: https://docs.github.com/en/codespaces/about-codespaces/understanding-the-codespace-lifecycle
[R10]: https://codesandbox.io/
[R11]: https://github.com/wavetermdev/waveterm/blob/main/docs/docs/waveai.mdx
[R12]: https://docs.waveterm.dev/workspaces
[R13]: https://docs.warp.dev/platform/orchestration
[R14]: https://docs.warp.dev/agents/local-agents/session-sharing/
[R15]: https://thecatenary.app/docs
[R16]: https://thecatenary.app/docs/wires
[R17]: https://thecatenary.app/docs/worktrees
[R18]: https://github.com/DeadWaveWave/opencove/blob/main/README.md
[R19]: https://github.com/DeadWaveWave/opencove/blob/main/LICENSE
[R20]: https://49agents.com/ide/
[R21]: https://github.com/49-Agents/49-IDE/blob/main/README.md
[R22]: https://docs.codeg.app/guide/canvas
[R23]: https://github.com/haystackeditor/haystack-editor/blob/main/README.md
[R24]: https://github.com/haystackeditor/haystack-editor/blob/main/LICENSE.txt
[R25]: https://haystack.sh/
[R26]: https://www.conductor.build/
[R27]: https://www.conductor.build/docs/concepts/parallel-agents
[R28]: https://cursor.com/docs/configuration/worktrees
[R29]: https://cursor.com/docs/agent/tools/canvas
[R30]: https://learn.chatgpt.com/docs/environments/git-worktrees
[R31]: https://paradev.com/
[R32]: https://theia-ide.org/docs/composing_applications/
[R33]: https://github.com/microsoft/vscode/blob/main/LICENSE.txt
[R34]: https://github.com/gitpod-io/openvscode-server/blob/main/README.md
[R35]: https://coder.com/docs/code-server/FAQ
[R36]: https://tryconsept.com/parallel-coding-agents/

Inspection notes: the old Replit task-board URL redirected to the current page; the old Haystack domain redirected to a different current product without establishing editor maintenance status; former Codex worktree docs redirected to ChatGPT Learn. Warp pages displayed 2026-11-23 update dates. Inaccessible docs remain unverified. GitHub README/license files were read through the connector; no competitor code was installed, copied or executed. No customer interviews, market-size study, competitor benchmark, paid observation or live acceptance occurred. Research was prepared by the product-research agent in read-only mode and persisted by the lead.
