# Build specification: a shared development room

The [north-star delivery plan](north-star-delivery-plan.md) refines the user-facing experience and sprint success definitions without removing scope: FigJam-like human–human/human–agent collaboration, two people with two agents, terminal work cards with Terminal / Preview / Changes views, and explicit Run on each card. Connections never launch downstream work. Existing architecture and live-boundary prerequisites remain required.

This document expands the feature cards into user behavior, flows, failure handling, and acceptance evidence. It is a specification for the remaining build, not a claim that those features exist. The [canonical kanban](../delivery/board.json) owns status; [architecture contracts](architecture-contracts.md) own identity, persistence, authorization, and concurrency semantics; [product research](product-research.md) owns competitive evidence and proposed outcome measures. If an architecture proof fails, resolve that failure before implementing dependent features.

## 1. Product experience and vocabulary

The initial product serves two to six engineers collaborating on an existing GitHub TypeScript/JavaScript web application. One room contains shared source, independent execution workspaces, a canvas, and an activity/review history. Multiple humans can edit source and supervise native coding agents at the same time. The primary unit of success is a reviewed, checked feature contribution from more than one human, not the number of terminals or agent messages.

The canvas is an overview and coordination surface. Theia remains the focused editor and workbench. Render one focused Theia view per browser; lightweight source, terminal, task and agent cards refer to underlying services. Opening ten cards must not instantiate ten complete IDEs in the browser. A user's viewport and editor focus are private unless they explicitly follow a collaborator.

| Object | User-facing meaning | Lifecycle rule |
| --- | --- | --- |
| Room | A shared project and its members, workspaces, canvas and history. | Membership controls access to every underlying object. |
| Source workspace | Collaborative source and its durable revision history. | A saved revision survives service/browser failure. |
| Execution workspace | An isolated writable checkout created from a checkpoint. | It owns processes and output; it cannot edit shared source directly. |
| Terminal card | A work-card view of a particular execution workspace, generation and PTY, with embedded Preview and Changes views. | Close detaches the view. Stop explicitly targets the process. Embedded and expanded preview reference the same scoped resource. |
| Agent card | A native Claude or Codex session and its identified attempts. | The server controller owns execution after viewers leave. |
| Source card | A file or selection, displayed live or as a pinned snapshot. | The badge makes live versus pinned content explicit. |
| Artifact card | An immutable output with producer, revision and hash. | Later runs create new artifacts instead of overwriting this input. |
| Preview card | A scoped, authenticated application port. | It shows runtime generation, base checkpoint, health and mutable/stale status. A last-captured revision is historical unless the served app is proved to match it. |
| Proposal card | Changes from execution, awaiting human review. | Publishing does not apply changes. |
| Integration candidate | An exact composition of reviewed contributions. | Check results belong to this candidate and can become stale. |

“Terminal owns its workspace” means each independently created terminal card gets its own execution workspace. Additional observers attach to that existing terminal instead of creating a second writable shell in its workspace. Shared-workspace shells are a later capability requiring an explicit scope decision. A different card position does not imply isolation.

## 2. Architecture and service ownership

```mermaid
flowchart LR
  People[Authenticated people] --> Canvas[Canvas and list view]
  People --> IDE[Focused Theia editor]
  Canvas --> Control[Room and execution control plane]
  IDE --> Source[Source authority]
  Source --> PG[(PostgreSQL transactions and outbox)]
  Source --> Feed[Committed state and presence feed]
  Feed --> IDE
  Source --> Projector[Source projector]
  Projector --> ReadOnly[Read-only authoring filesystem]
  ReadOnly --> IDE
  Source --> Checkpoint[Immutable checkpoint]
  Checkpoint --> Blobs[(Content-addressed object storage)]
  Control --> Runtime[Isolated execution workspace]
  Checkpoint --> Runtime
  Runtime --> Native[Native Claude / Codex harness]
  Runtime --> Output[Artifacts and captured execution revision]
  Output --> Review[Review and atomic acceptance]
  Review --> Source
  Review --> Candidate[Integration candidate and checks]
  Candidate --> PR[Explicit GitHub PR creation]
```

The canvas/layout service persists geometry, frames, note references, comments and typed edges. v1 shared notes are ordinary source-backed Markdown files, so pinning a note uses the existing checkpoint-file contract. The layout service has no authority to execute code, write shared source through a shell, approve a provider tool, or accept a proposal. The room service resolves membership and capabilities. Source authority commits collaborative updates. Execution control schedules runtime requests, terminal leases, native attempts and approvals. Context materialization creates immutable manifests from authorized inputs. Review accepts exact affected-file versions. Integration creates candidates, runs checks and exports reviewed results.

PostgreSQL is the durable authority for source sequence, membership, writer fencing, idempotency, attempts, review state and outbox records. Object storage holds immutable content/manifests. Projection, browser state and transport caches can be rebuilt. Acknowledgment, publication and projection are distinct events. API consumers must see the distinction instead of an optimistic universal “synced” label.

The [typed contract package](../packages/contracts/src/index.ts) separates source revision, execution revision, context revision, attempt and native session identities. Production adapters must add runtime validation and server lookups; compile-time brands are insufficient. Routes name the workspace explicitly. The server resolves all referenced objects within the authorized room, including nested context inputs from another workspace. A browser cannot supply an arbitrary backend URL.

Theia, its extension hosts, runtime sandboxes and preview applications are different trust boundaries. A Git worktree separates changes but is not a sandbox. A preview uses a separate origin/site from the product and does not receive product cookies. Live E2B/provider acceptance and the complete security proof remain blocked by the user's current choice.

## 3. End-to-end journeys and failure behavior

### Journey A: establish a room

1. The owner signs in, creates a private room, and chooses the repository and branch through an authorized GitHub connection.
2. The import screen identifies the selected commit, repository permissions, supported file restrictions, setup command and development/check commands. The owner confirms commands before execution.
3. Import creates the initial source revision/checkpoint. Setup runs in an execution environment with logs and an attributable task record. A failed setup preserves the selection and commands; the recovery action edits configuration or retries as a new identified attempt.
4. The owner invites an editor and viewer. Each joins with an independent identity. The editor can edit/run/review; the viewer observes without execution or approval controls.
5. The room starts with source and activity views and a small frame for the first task. Users can reopen it without rebuilding layout or losing durable history.

Acceptance: unauthorized imports fail before repository data is exposed; a viewer cannot invoke an API hidden by the UI; revoked users lose live subscriptions as well as future navigation. Invite expiry, a revoked repository grant, unsupported files, setup failure and reconnect each have a specific visible state.

### Journey B: collaborate on source

1. Alice opens a source card in the focused Theia view; Bob opens the same file independently. Each sees the other person's selection and presence without sharing viewport control.
2. Typing is immediately visible locally as pending, then receives the committed revision. The saved indicator means durable persistence, not “WebSocket connected.”
3. A formatter/code action uses the same source authority as typing. Multi-file effects commit together. A failure leaves no partial authoritative change.
4. Renaming preserves file identity, open editors and references to that file. Unsupported writers explain their limitation and offer the execution/proposal route.
5. Local undo preserves other people's independent work. Offline edits remain visibly pending. Reconnect reauthorizes and reconciles operations; revoked users can export their unsent work without resending it into the room.

Acceptance: edit/format races, Unicode/CRLF, explicit EOL conversion, file operations, disconnect, database outage and stale-writer takeover are exercised in the actual Theia integration. The [source review](proofs/ARCH-02-source-review.md) defines the inspected gaps and restricted initial writer envelope.

### Journey C: parallel execution and agent context

1. Alice creates an execution workspace from an explicit source checkpoint. The workspace card shows its base revision and setup state.
2. She opens a terminal. Bob may observe output; input requires the current driver lease. Taking over control is explicit and attributable. Closing the card or browser detaches only.
3. Alice creates a Claude session for implementation. Bob creates a Codex session in a different execution workspace for tests/review. The product uses each native harness's supported lifecycle and controls.
4. They connect source files, a source-backed Markdown task note and an output artifact as context. v1 pins whole checkpoint files; selection ranges are display/highlight metadata, not extracted-selection inputs. Extracted-selection context needs a versioned contract amendment. Connection labels describe `context`, `artifact`, or `depends_on`; an edge never executes a command.
5. Each card's Run previews its pinned inputs, target workspace and dependencies. Explicit Run freezes that card's semantic input/dependency selection and manifests, rejects dependency cycles, and creates an idempotent attempt. Missing required producer output blocks that card with an explanation. A connection or upstream completion never launches a downstream card. Later file or edge changes do not silently change an existing attempt's context; v1 has no Run chain action or automatic graph scheduler.
6. Both people can follow progress. Only the initiator or room owner decides a pending approval or cancellation. Unsupported native controls are unavailable with a specific explanation.
7. A runtime/provider failure, launch ambiguity, disconnection and user cancellation have separate states. A lost acknowledgment is `unknown` until safe inspection resolves it; reconnect never blindly launches another turn.

Acceptance: real native sessions continue after every browser leaves; concurrent approvals and cancellations resolve once; lease epochs reject stale input; wrong workspace/generation requests cannot reach a replacement runtime. Both adapters must pass their real capability/lifecycle checks before this journey is called working. The comparative native/product evaluation belongs to CID-703/G7, with its separately declared noninferiority criterion.

### Journey D: hand off output safely

1. A producing run finishes or a human requests stable capture of terminal changes. Capture either proves a coherent execution revision or returns `capture_unstable` with the blocking writers and next action.
2. A proposal records the base checkpoint, producing attempt, execution revision, immutable blobs and changed files. It is visible in the review inbox.
3. A second workspace requests that exact artifact as context. The recipient reviews the producer/revision and accepts the handoff. Authorization is checked for both source and destination.
4. The producer changes afterward. The prior handoff stays pinned and gains an available-update/stale indication. Refresh requires explicit selection of the new revision and produces a new context manifest.

v1 supports versioned file/artifact context and explicit dependency order. It does not promise arbitrary stdout-to-stdin wiring, automatic shell execution, schema-validated streaming graphs, or cross-room data edges. Those require separate contracts and acceptance scenarios.

### Journey E: review while teammates keep editing

1. The reviewer opens a complete-file proposal with base, proposed result and current source visible in Theia's diff workflow. Provider explanations are supporting context, not evidence that changes are correct.
2. The service stores the exact affected-file versions and destination occupancy with a ten-minute review expiry. Unrelated edits can continue.
3. Accept runs one atomic source transaction. Changed affected files, deletion, path collision or an expired review produce `stale_review`/conflict; no partial application occurs.
4. The reviewer resolves a conflict into a new proposal/review. Duplicate Accept or a lost response returns the original committed result for the same operation ID after authorization.
5. Revert creates a new inverse proposal against current source. It does not reset the workspace and erase subsequent human edits.

Acceptance: two reviewers racing, overlapping versus unrelated edits, rename/delete races, changed-body retries, late retries, writer takeover and delayed human updates preserve exact state. Review status follows the committed outcome, not the click.

### Journey F: deliver and return later

1. The team composes an integration candidate from a base plus ordered accepted contributions. Conflicts stop candidate publication.
2. Required checks run against the exact candidate and environment fingerprint. Missing, interrupted and failed checks are visibly different from passed.
3. A changed candidate or target branch invalidates applicable results. The UI names the changed input and offers recomposition/reverification.
4. An authorized editor explicitly creates a PR with provenance and current evidence. PR creation does not merge it.
5. The next day, a teammate opens the room's activity/review inbox: running, failed, completed, unknown, awaiting approval, stale context and pending review items are distinct. Selecting an item opens the correct workspace without restarting work.

The reference acceptance task is CSV export in the provided fixture, with three human users and both harnesses. Filtering, streaming, escaping, Unicode, authorization and failure states are graded by an independent oracle. A known-good fixture passing that oracle validates the oracle only; the complete product journey must later run independently.

## 4. Feature inventory and sprint handoffs

The sprint numbers below are sequencing targets, not promises that architecture, security or four weeks of real usage can be compressed into a particular calendar window. Every sprint starts from accepted prerequisites. The board holds individual owners, review/verification assignments, dependencies and blockers.

| Sprint | Cards and concrete behavior | Exit evidence |
| --- | --- | --- |
| **S0 — foundations and proofs** | CID-001 governance/kanban/CI; CID-002 dependency and license audit; CID-003 fixture/oracle; CID-004 interfaces; CID-005 versioned source-format/transport amendment; ARCH-01 routing; ARCH-02 source writers; ARCH-03 durability/checkpoints; ARCH-04 acceptance races; ARCH-05 capture; ARCH-06 harness lifecycle; ARCH-07 boundaries; ARCH-08 capacity/cost/upgrade. | Exact-revision independent review and real proof results. All eight architecture proofs are required for G0. Missing live credentials keep relevant proofs blocked. |
| **S1 — private rooms and canvas** | CID-101 accounts/invites/roles/revocation; CID-102 repo import/setup; CID-103 pan/zoom/frames/search/list/keyboard; CID-104 persistent cards/comments plus ephemeral presence. | Independent owner, editor and viewer exercise create/join/reopen/revoke; shared editing also uses two editing identities. Layout changes never invoke an execution or acceptance endpoint. |
| **S2 — collaborative source** | CID-201 production source authority/outbox; CID-202 file provider, language tools and projection lag; CID-203 undo, file operations and offline recovery; CID-204 focused Theia bridge; CID-205 live/pinned source cards, notes/selections/attachments. | Supported writer matrix passes with real editors/storage; acknowledged updates survive failures; list/keyboard and origin-bound bridge work. |
| **S3 — controlled execution** | CID-301 scheduling/quotas/environment lifecycle; CID-302 persistent terminals, input leases and reconnect; CID-303 setup/dev/check task records; CID-304 previews and revision health; CID-305 stable change capture and proposals. | Actual isolated runtime, process survival, stale lease/generation rejection, preview authorization and coherent capture. |
| **S4 — native agents/context** | CID-401 Claude adapter; CID-402 Codex app-server; CID-403 pinned input materialization; CID-404 shared events, queued prompts, approvals/cancel; CID-405 usage/quota/budget display. | Both native harnesses work through real lifecycle scenarios; unsupported controls remain explicit; usage attribution includes uncertainty and delayed totals. |
| **S5 — reviewed changes** | CID-501 diff/review/atomic accept; CID-502 authorized cross-workspace handoff and freshness; CID-503 conflict/inverse proposals; CID-504 human-agent races. | Parallel humans/agents cannot silently overwrite source or reuse stale approval/check state. |
| **S6 — complete delivery** | CID-601 candidate composition; CID-602 required checks/freshness; CID-603 explicit PR creation and branch advancement; CID-604 review/activity inbox; CID-605 complete CSV journey. | Three users and both real harnesses produce a checked PR; candidate and external oracle agree. |
| **S7 — qualification** | CID-701 crash/restore; CID-702 security; CID-703 native versus product evaluation; CID-704 performance/accessibility/soak; CID-705 monitoring/cost/runbooks; CID-706 clean clone, migration, upgrade and rollback rehearsal. | Independent release decision, no open critical integrity/security defects, restored data checked by hashes, actual load and lifecycle evidence. |
| **S8 — six-team pilot** | CID-801 owner-led onboarding/support; CID-802 activation and matched baseline observation. | Six actual teams, denominators, failures, assistance and unsupported paths recorded. No invented customer or outreach evidence. |
| **S9 — observed outcomes** | CID-901 four actual weeks of retention/coordination/quality; CID-902 measured cost and paid continuation; CID-903 continue/revise/stop packet. | Human product decision based on safe delivery, repeated multiplayer value, payment and cost—not canvas engagement alone. |

### Required interaction states

Every asynchronous product action includes a pending state, attributable durable outcome, failure reason and retry/recovery rule. A generic spinner followed by an optimistic success toast is insufficient.

| Surface | States users must distinguish | Recovery action |
| --- | --- | --- |
| Room/import | Preparing, importing, setup running, ready, failed, access revoked. | Fix configuration or permissions; preserve intended repo/commit. |
| Source | Pending locally, committing, saved at revision, offline pending, rejected, projection lagging. | Reconnect/reconcile/export; never label unsaved state saved. |
| Runtime | Queued, provisioning, ready, suspending/suspended, resuming, failed/lost. | Inspect reason, retry provisioning explicitly or choose a new runtime. |
| Agent attempt | Exact contract state, including queued/running/awaiting approval, cancellation and unknown. | Resume/inspect/cancel only when native capability permits; new attempt is explicit. |
| Context | Pinned/current, newer producer version available, unavailable, unauthorized, unsupported/oversized. | Review and pin a replacement; do not silently omit inputs. |
| Proposal | Available, reviewing, stale/conflicted, accepting, accepted, rejected. | Refresh review or produce a resolution; retry with the same operation ID when outcome is uncertain. |
| Candidate/checks | Composing, conflict, unchecked, running, failed/interrupted, passed, stale. | Recompose or rerun against the exact current candidate. |

Canvas node removal is not execution destruction. Deleting a view with active work must leave the work discoverable in the list/activity view. Destroying a runtime is a separate explicit action with a clear affected-process list. Membership revocation invalidates access and input ownership, while execution outcome continues to be recorded truthfully by the controller.

## 5. Agent team, kanban and quality gates

| Role | Responsibility | Independence constraint |
| --- | --- | --- |
| L — lead/integrator | Break down cards, assign ownership, manage canonical board, integrate exact candidates, classify blockers and release decisions. | Cannot manufacture a reviewer/verifier result or change an expected result to pass. |
| F — foundation/contracts | Identity, schemas, source transaction/review invariants and context provenance. | Contract changes receive independent review before dependent code changes. |
| I — IDE/collaboration | Theia adapters, source model, language services, projection and shared editing. | Does not self-approve source integrity evidence. |
| R — runtime/agents | Runtime lifecycle, terminal leases, native harness adapters and capture. | Cannot replace missing live acceptance with simulated providers. |
| W — workflows/canvas | React Flow, list/keyboard paths, review/activity presentation and end-to-end flows. | UI state follows authoritative results; it cannot grant permissions. |
| Q — verification | Independent scenarios, negative controls, hidden oracles, lifecycle/recovery tests and failure classification. | A verifier is not the builder of the same packet; authored fixtures receive a different verifier. |
| V — review | Architecture, correctness, security boundaries, dependency/license scrutiny and code review. | Approval names the exact integrated candidate, not an earlier branch tip. |

The team uses isolated worktrees and bounded scopes. Up to four implementation packets may run concurrently where dependencies allow; review and verification each have a WIP limit of two; one integration candidate qualifies at a time. Agents may research future gaps before a prerequisite passes, but cannot implement dependent features early.

The lead moves cards through Backlog → Ready → Building → Review → Verification → Ready to merge → Done. A blocker is a separate flag with reason, owner and next action. Before Building, the packet names its dependencies, boundaries, observable behavior, test environment, negative controls and deliverables. Before Review, the builder commits source and preserves baseline results and every unexpected failure. The reviewer and verifier then inspect/run the integrated candidate. A changed affected revision needs fresh evidence.

Evidence includes commit, dirty-state check, environment/tool/provider versions, command, exit status or signal, exact live/mock boundaries, complete bounded output, artifact hashes and findings. Truncated output, an unknown exit, self-verification, unrelated heartbeat, stale candidate or an unclassified required failure cannot pass. A retry does not erase its predecessor. Hosted CI, live security, provider integration and customer usage are separate claims and need their own observations.

### Bug lifecycle

An observed defect records severity, owner, affected revision/image, reproduction, expected/actual behavior, failure artifacts, blocked cards and a regression scenario. Unproved architecture assumptions stay risks; unavailable credentials/services stay blockers. These categories must not be used to conceal one another.

S0 integrity/unauthorized/destructive duplicate execution halts new implementation and merges. S1 blocks the affected chain and release. S2/S3 deferral needs an owner, workaround and review date. A bug closes only with a fix revision and an independent passing regression at that same revision. An accepted feature does not automatically pass its sprint or release gate.

## 6. Evaluation and success criteria

The evaluation system has four separate layers:

1. **Foundation correctness:** policy, contracts, fixture/oracle and delivery UI tests. These prove the tools used to track work, not the IDE product.
2. **Product conformance:** eight architecture proofs and the existing D01–D30 scenarios for source, execution, context, review, authorization, recovery and upgrades. Real boundaries remain real.
3. **Native harness comparison:** 40 tasks × two harnesses × native/product × three trials = 480 planned attempts. Match repository, task, tools, harness/model, budgets and conditions; independent hidden grading; preserve failures, cancellations and unknown outcomes. Proposed per-harness noninferiority margin is five percentage points; an inconclusive interval is not parity.
4. **Team value:** six-team pilot, matched workflow baseline and four actual weeks of use. Proposed outcomes are at least four teams activating in seven days, four retained in week four, median coordination time at least 25% lower without degraded quality, 90% correct return-to-room orientation within 60 seconds, and three paying teams at the recorded offer.

Performance qualification uses ten users, 100 cards, six terminals and two agents under a documented hardware/network/repository envelope. Proposed starting targets are p95 remote edit visibility ≤300 ms at stated 100 ms RTT, p95 normal durable save ≤1 second, no sustained main-thread stalls over 100 ms, and complete core keyboard/list workflows. The workload includes an eight-hour active soak and 24-hour lifecycle evidence. Database outages must show pending/failed save instead of meeting a latency target with memory-only acknowledgment.

Measure the full authoring and execution footprint: Theia servers, extension hosts, sandbox active/idle time, model usage, database/object storage, egress and human support. Provider cost estimates are not guaranteed hard spending caps. Show measured totals, estimates and late usage separately.

Telemetry records scoped identifiers, state transitions, sequences and timestamps needed to reconstruct outcomes. Product analytics does not collect raw source, terminal text, prompts or secrets. Operational diagnostics have separately authorized access and retention. Dashboards must reveal persistence/projection lag, outbox backlog, failed/unknown launches, runtime loss, stale leases, approval delays and recovery outcomes.

Pilot and evaluation thresholds are proposals until the human product owner freezes the protocol before collecting results. No market differentiation, price, statistical parity, release readiness or retention result is established by the specification itself. The shipping decision requires both engineering gates and observed team value.
