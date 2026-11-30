# Concept revision after the first film

The user found the first film difficult to understand. The engineering workflow obscured the core collaboration idea. They specifically asked how PMs and designers participate, whose point of view the film follows, what access the viewer has, where work is handed off, when permission is needed, and why a visual task must go to a human instead of an agent.

The published Incident Lens export remains available as an authored artifact. Its successful source/media checks do not establish concept clarity. No second full render should proceed until the revised interaction model is convincing. The actual product remains paused.

## The simpler proposal

Imagine Claude Code on a shared FigJam board. Each task is a movable card with its conversation and useful result. People and agents can work on related cards around the same working app. A brief, visual reference or result can be dragged into another task as context.

The primary action is **Ask…**. Choose a person or an agent. A task is not tied to a profession: a PM can ask an agent for visual directions; a designer can build a working app; either can ask a teammate for judgment or help. Human collaboration adds another person's contribution rather than a mandatory approval hop.

For example: you ask Claude for a workshop signup page and ask Codex for three visual directions. Leo joins the board, points at the working page and suggests making the registration button easier to find. Either of you can ask an agent to explore that change. You try the result together, choose the useful version and request publication if your project access requires it.

This is a proposal under discussion, not an approved screenplay or implemented permission system.

## Viewpoint and boundaries

| Question | Proposed visible behavior |
| --- | --- |
| Whose view is this? | Stay in Maya's view throughout. A persistent **You · Maya** identity anchors the film. Other people have named remote cursors; agents have activity inside work cards. |
| What can I do? | The project displays your actual access. **Can build** includes creating tasks, asking agents, working on drafts and trying previews. Job title does not determine access. |
| Where do I hand off? | **Ask…** on a card exposes people and agents together. A human request visibly waits for acknowledgement; an agent request starts only after the explicit send/run action. |
| What happens to shared context? | Dragging a reference or result attaches it. Using it to start new agent work is a separate explicit action. Connections do not execute downstream work. |
| Where is review? | A useful result appears beside the request. The person tries it and chooses whether to use the proposed version. This does not itself publish it. |
| When do I ask permission? | At the restricted action itself. If you lack publishing rights, the action reads **Request publish** and identifies the authorized person. Ordinary authorized draft work does not require repeated approval. |
| Does a handoff grant access? | No. Assigning work or mentioning someone does not grant project, secret or publishing access. |
| Can the film show the approver's buttons? | Only in that person's view. A continuous Maya-view film shows her request and the resulting approval/status; it must not silently turn into Leo's account. |

If Maya can build and Leo can publish in an example, these are project grants chosen for that example. They do not imply that PMs need permission from designers or that visual work requires a designer.

## Questions to resolve before another full film

- What makes a task card and its result immediately understandable without knowing terminals, execution checkouts, input versions or patches?
- How do two people steer related agent work without conflicting instructions or silently replacing each other's selected app version? Keep the authorizing action and attribution clear while retaining the existing per-card execution boundary.
- Which moment demonstrates useful human–human contribution beyond multiple cursors or a forced division of jobs?
- Can a viewer identify themselves, their access, the current contributor and the next action within the first few seconds?

The previous five-question film study was not run. The user's direct feedback is negative concept feedback, not a fabricated usability study or a product sprint review. The existing real-product value STOP remains unchanged.

An isolated `feat/shared-studio-film` visual foundation is being saved separately for inspection. Timing, full rendering and any product implementation remain on hold while this model is refined.
