# Canvas IDE

A standalone multiplayer development environment built around Eclipse Theia, isolated execution workspaces, native coding-agent harnesses, and reviewed handoffs.

The north star is **FigJam for code: a seamless human–human and human–agent collaboration surface**. The [aligned delivery plan](docs/north-star-delivery-plan.md) defines the card experience, 11 modules, sprint goals, validation and success criteria. Its flagship is two people with two agents; each card runs explicitly after context/output handoffs.

The first milestone is an evidence-backed architecture foundation. Production feature work remains gated until the source, execution, and isolation proofs pass.

**Real product work is on hold at the user’s request.** The active task is a separate scripted interaction-design vignette; it cannot qualify the real product. The [Incident Lens scenario](prototypes/incident-lens-vignette/SCENARIO.md) defines the 150-second room session now being authored as a scripted HTML film with two humans and two agents; the [timed storyboard](prototypes/incident-lens-vignette/storyboard.json) contains eight chapters. The scoped S0 work below is preserved and paused.

**Prior scoped S0 execution.** The user authorized the nonexecuting interaction prototype and editing-safety verification in the revised plan. Read the [resumption scope](docs/sprint-reviews/S0-execution-resumption.md) and historical [stop decision](docs/sprint-reviews/S0-architecture-checkpoint.md). Production feature sprints and G0 remain gated; comparative UX and useful human multiplayer outcomes are still unproven.

Track modules, bugs and review decisions in the [live owner-private kanban](https://canvas-terminal-progress-raagul.raagulmanoharan.chatgpt.site).

Review the [owner-private interaction prototype](https://canvas-terminal-interaction-raagul.raagulmanoharan.chatgpt.site), saved on [work/interaction-prototype-integrated](https://github.com/raagulmanoharan/CanvasTerminal/tree/work/interaction-prototype-integrated). It is an **unaccepted, fixture-only candidate** with simulated terminals and agents. Fourteen model checks and source review pass; all 17 mounted browser cases remain unrun after a managed preview infrastructure failure. No UX or real multiplayer acceptance is claimed.

## Delivery

The implementation plan contains 54 delivery cards, 10 sprint gates, and 8 architectural risks. `delivery/board.json` is authoritative. Source inspection added a bounded source-v2 contract amendment before collaborative editing. No prior project's implementation or test evidence is inherited.

Project checkpoints are saved to [CanvasTerminal](https://github.com/raagulmanoharan/CanvasTerminal). Accepted foundations and the canonical delivery record live on `main`. The collaborative editor implementation is saved on [work/theia-collaboration](https://github.com/raagulmanoharan/CanvasTerminal/tree/work/theia-collaboration), and the frozen runtime candidate is saved on [work/source-collaboration](https://github.com/raagulmanoharan/CanvasTerminal/tree/work/source-collaboration). Their verification states remain explicit in the kanban.

The [module progress summary](docs/PROGRESS.md) groups every card into one module and lists current blockers. The [sprint value review](docs/sprint-value-review.md) requires convincing answers about collaboration, usability versus Cursor or VS Code, and multiplayer development before a sprint gate can pass.

## Run the delivery board

Use Node 24.22.1, then:

```sh
npm ci --ignore-scripts
npm run check
npm run dev
```

Open http://localhost:4310. The dashboard is loopback-only by default and is a read-only engineering tracker. It is not yet the multiplayer IDE.

`npm run test:browser` runs real Chromium checks. Install a browser with `npx playwright install chromium` when system Chromium is unavailable. The CI workflow includes these checks; no successful hosted CI run is claimed here.

## Implementation records

- [Product research and journeys](docs/product-research.md): current competitors, whitespace hypotheses, reuse choices and measurable pilot outcomes.
- [Detailed build specification](docs/build-specification.md): complete journeys, feature/sprint handoffs, service ownership, failure states and team quality gates.
- [Architecture contracts](docs/architecture-contracts.md): source, execution, context, review and lifecycle boundaries.
- [Accepted source protocol v2](docs/source-protocol-v2.md): guarded EOL/BOM behavior, semantic preconditions, durable replay and internal projection authority; types and specification only.
- [Accepted patch protocol v2](docs/patch-protocol-v2.md): explicit file formats, reviewed acceptance and type-only package exports; runtime patch acceptance remains a separate proof.
- [Delivery policy](docs/delivery-operating-system.md): agent ownership, gates, evidence and bug closure.
- [Foundation audit](docs/foundation-audit.md): pinned Theia, collaboration, sandbox and harness dependencies and compatibility gaps.
- [Source integration review](docs/proofs/ARCH-02-source-review.md): inspected Theia and collaboration extension points, writer gaps and the next local proof.
- [Collaborative implementation packet](docs/proofs/ARCH-02-implementation-packet.md): exact adapter seams, source-v2 prerequisite, ownership and real acceptance sequence.
- [Source runtime packet](docs/proofs/ARCH-02-runtime-packet.md): shared document layout, authenticated proof routes, bounds and F/I implementation ownership.
- [Crash-proof preparation](docs/proofs/ARCH-03-fault-seams.md): real database/filesystem fault boundaries to preserve for the next proof.
- [Patch acceptance implementation packet](docs/proofs/ARCH-04-implementation-packet.md): independently reviewed planning, real concurrency cases and causal controls; implementation awaits accepted source/durability proofs.
- [Accepted Theia routing proof](docs/proofs/ARCH-01.md): reproducible real IDE build, two isolated workspaces and independent runtime evidence.
- [Evaluation protocol](docs/evaluation-protocol.md): 38 product scenarios and independent fixture verification.
- [Canonical kanban](delivery/board.json): current status and exact evidence, including blocked live acceptance.

The user has deferred live E2B/Claude/Codex acceptance. Local tests do not qualify those boundaries. No product release is ready. See `AGENTS.md` for the agent working agreement.
