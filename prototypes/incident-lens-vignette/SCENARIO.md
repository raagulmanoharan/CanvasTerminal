# Incident Lens — a collaboration vignette

Status: film authored, independently checked and published. [Watch Incident Lens](https://canvas-terminal-film-raagul.raagulmanoharan.chatgpt.site). A 150-second H.264 export and self-contained HTML player are complete; see [QA.md](QA.md) and [delivery.json](delivery.json) for results and exact hashes. The real product build and runtime tests remain paused by the user.

## The film

A 150-second, 1920×1080, diegetic screen story inside one CanvasTerminal room. Two engineers and two agents build an incident-impact dashboard. The camera follows the work, using the interface, named cursors, preview states and short comments to explain what happened. There is no presenter, slide deck, feature tour or explanatory voiceover.

The viewer should leave remembering one useful act of collaboration: Leo finds that retries inflated the customer count; Maya deliberately brings his corrected output into her work, preserves her own edit, and asks him to review the result.

The scenario is fictional. Every person, agent response, command, preview, test result and application action in the eventual film will be scripted. A concept label belongs in the surrounding player and deliverable notes. This is communication and interaction exploration, not real multiplayer, harness, usability or product acceptance evidence.

## A concrete project and four contributors

The team is building **Incident Lens**, an internal incident dashboard with a customer-impact summary, timeline and region filter. The story concerns a checkout incident. Its sample contains **286 failure events from 73 distinct customers**. Repeated retries make the apparently simple count easy to get wrong.

| Contributor | Role in the story | Contribution the viewer can see |
| --- | --- | --- |
| Maya | Product/frontend engineer | Defines the view, starts the UI agent, reviews a changed input, edits copy herself and inspects the preview. |
| Leo | Backend/data engineer | Builds the impact API with an agent, discovers the counting error, adds the regression check and reviews the final changes. |
| Claude | Agent attached to Leo’s Impact API card | Proposes and revises the endpoint, example response and contract after Leo’s direction. |
| Codex | Agent attached to Maya’s Incident UI card | Builds the view, consumes the explicitly selected API contract and continues after Maya’s edit. |

Human cursors carry names. Agent activity uses agent badges and task states, never a cursor pretending to be a third human. Both humans have a decision that changes the outcome. The agents make bounded contributions that the humans inspect and steer.

## The canvas

Keep five primary cards on one stable board:

1. **Brief** — the feature goal, three acceptance points and short decisions. This is a context card, not an agent conversation.
2. **Sample events** — `checkout-retries.json`, with a small readable data excerpt.
3. **Impact API** — Leo’s work card, Claude attached; Terminal / Preview / Changes. Its published output includes the API contract and example response.
4. **Incident UI** — Maya’s work card, Codex attached; the same three tabs and an embedded working-app preview.
5. **Checks** — Leo’s terminal card for the regression and final checks. It receives the candidate explicitly; connecting it never runs tests.

The API contract is an output of its producing card, not another unexplained card type. Context files sit to the left, the API and UI work cards in the middle, and review/checks to the right. The wide shot establishes this geography; close shots show at most two cards and the active action. No important text needs to be read from the wide shot.

Connections communicate **selected context or a published output**. They do not represent shell pipes, automatic orchestration or execution. Each work card has one visible human controller. The embedded and expanded preview are two views of the same selected preview resource and generation.

## Timed storyboard

| Time | Observable interaction | State and meaning |
| --- | --- | --- |
| 0–12s | The film opens inside `Reliability / Incident Lens`. Maya and Leo are present. Maya pins the brief; Leo drops the sample file beside it. | Establish a shared project and real work. Room presence alone is not the collaboration payoff. |
| 12–30s | Leo brings brief + sample into Impact API and presses Run. Maya creates Incident UI, attaches the brief and presses its own Run. The two named cursors act on separate cards. | Two agents work in parallel under separate human control. Dragging or connecting a card never starts it. |
| 30–48s | Claude finishes API v1. Leo inspects the response and publishes its contract. Maya connects that published output to Incident UI, reads its short summary and chooses **Accept input & Run**. | The first consequential handoff. The waiting UI does not start merely because the upstream card finished or a connection appeared. |
| 48–70s | The UI preview displays “286 customers affected.” Leo opens the sample, notices repeated customer IDs, and pins: **“286 events. Only 73 people.”** He adds a regression check; it fails. He updates the brief and starts an API revision. | A human catches a semantic error that a plausible agent result hid. Show one readable test failure: expected 73, received 286. The correction comes from the team’s understanding. |
| 70–96s | API v2 is published: 73 unique customers, 286 events. Maya’s UI still shows the prior preview and **Using contract v1 · Update available**. She opens the update, compares the changed fields, then explicitly chooses **Update input & Run**. | Upstream updates are available, not silently applied. The previous attempt stays bound to v1. Only Maya’s action starts the successor using v2. |
| 96–120s | While Codex is working, Maya chooses **Take control**. The card first shows Stopping, then **You have control**. She edits a few lines so the main label is “Customers impacted” and events are secondary. Leo leaves a short comment on that exact preview region. Maya selects **Resume with my changes**. | A human can contribute directly, not only prompt or watch. Editing begins after the agent yields. Resuming supplies the human changes to a new agent turn; it does not rewind a process or discard the edit. |
| 120–140s | The fresh preview shows **73 customers impacted** and **286 events**. Leo opens Changes, sees Maya’s edit retained, explicitly runs Checks, then applies the reviewed two-file result after the six checks pass. | Running, checking and applying are distinct actions. Passing checks do not silently accept a patch. Both humans contributed to the shipped candidate. |
| 140–150s | Maya expands the preview; its selection and resource stay the same. She shares the reviewed preview in the room. The camera eases back to the connected work with both humans still present. | End on a useful artifact and visible provenance. No pretend production deployment, confetti or marketing conclusion. |

Agent execution is compressed through restrained crossfades and authored in-app timestamps. This is a condensed fictional session, not a claim that a model performs all work within the film’s elapsed time.

## Interaction details to get right

### A handoff has a readable meaning

Dragging the API output to Incident UI opens an input summary anchored to the receiving card. It shows the producer, selected version and a concrete two-line description. The default first-handoff action is **Accept input & Run**. A separate **Accept input** action records context without execution. Do not add a global Run chain control.

The v2 update summary shows the exact semantic correction, not a wall of version metadata:

- v1: `affectedCount: 286` derived from failure events.
- v2: `uniqueCustomerCount: 73`, with `eventCount: 286` retained separately.

The small “Using v1” chip remains visible until the user accepts v2. The old attempt stays v1 in history. A subtle edge badge may show an available update; do not send animated packets along edges in a way that suggests execution or live piping.

### Previews do not lie about freshness

After a new Run starts, the old rendering remains visible with **Previous preview · updating**. It does not instantly become the new result. The fresh rendering appears only at the scripted build-ready event, after the deliberate input update and human edit. Expanding a preview preserves the same version, filter and selection; it does not open an unrelated app.

### Taking control is acknowledged

Use Running → Stopping → You have control. Do not show Maya typing while the agent still writes. Her name replaces the agent activity indicator during the edit. The focused code view contains only the relevant few lines. The action **Resume with my changes** communicates the hand-back; the subsequent diff visibly retains her wording.

The precise stop/resume behavior is a proposed UX contract. Its eventual native-harness semantics remain to be proven. This film must not imply that the real harness already supports it.

### Human discussion stays attached to work

Use two or three short comments at the point of uncertainty. The central line is Leo’s “286 events. Only 73 people.” A later pinned comment asks to keep the event count secondary. Avoid a global chat panel that consumes half the screen. The viewer can see the data, the question and the affected card together.

### Review has a visible boundary

The Checks card identifies the selected candidate. Leo presses Run checks. The old red result remains historical; it is replaced by a new attributed result, not retroactively turned green. Changes shows two files and a small legible semantic diff, including Maya’s retained edit. **Apply reviewed changes** is a separate final choice after the checks. Sharing the preview does not deploy or merge anything externally.

## Visual and motion direction to propose

The proposed direction is a quiet, light collaboration canvas with dark terminal interiors, restrained shadows and distinct, consistently named human pointers. Agents use task badges rather than glowing characters. UI type should feel comfortable and readable; code and raw values use mono type. The final palette and typography must be recorded in DESIGN.md before composition HTML is authored, following the HyperFrames visual-identity requirement.

The film has one persistent room and one spatial map. Camera moves follow the active handoff; gentle focus changes return to the wide board after major decisions. Keep the app large in frame. Important action labels and body copy should be at least 20px at 1080p, with code around 24–28px. Show only a few meaningful code lines, data rows or terminal lines at once.

No slides, giant feature titles, generic agent-network animation, flying code, fake fast typing, or continual zooming. There is no required narration or paid media generation. Meaning must survive muted playback. Intentional pauses provide time to read a choice, see the idle state before Run and notice the old preview before accepting its update.

## HTML scratch-film scope

The next artifact is a standalone scripted film/player, not an executable IDE or backend. It should offer Play/Pause, replay, scrub and eight chapter stops outside the recorded app frame. A visible player label identifies it as a speculative interaction vignette with scripted actors/results.

Use one deterministic timeline, authored scene states and smooth transitions. Seeking directly to a chapter must produce the correct card version, agent state, controller, test result and preview generation without requiring playback from the beginning. Keep the HTML composition independent of production packages and APIs. Build the most crowded static frame first, then animate into those layouts. Use the HyperFrames composition/timeline contract; render an MP4 only after the visual and timing checks pass.

The scratch film does not require live E2B or model keys, real humans, working terminals, authenticated sessions or real provider calls. It cannot close a delivery card or sprint gate. Save all vignette work under this directory and keep its checkpoints in the existing repository.

## Review and success definition

The first review checks the story and legibility, not product acceptance. Show it muted to a viewer, then ask:

1. What did Maya and Leo each contribute?
2. Why did the UI keep showing 286 after Leo published the corrected API?
3. Which action started the UI’s next run?
4. What happened to Maya’s edit when the agent continued?
5. Who checked and accepted the final changes?

A proposed formative target is five of six viewers answering at least four questions correctly without explanation. This is a future target; no such study has occurred. Record confusion and repair the story rather than adding narration to cover an unclear interface.

For the authored artifact, verify every chapter and event boundary, readable pause durations, one stable canvas geography, matching input/attempt/preview versions, and the exact controller transitions. A connection or upstream completion must never coincide with an unrequested downstream Run. Preserve any visual failures before revision.

The design hypothesis is that the canvas makes interdependent work and handoffs easier to follow than scattered terminals and chat. The film must demonstrate that hypothesis concretely. Whether real teams prefer it to Cursor or VS Code, whether stop/resume is reliable and whether the product enables useful multiplayer development remain unproven. The real project stays on hold.
