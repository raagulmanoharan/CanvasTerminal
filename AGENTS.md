# Canvas IDE agent working agreement

This is a standalone multiplayer canvas IDE. Do not change Jarwiz or Folio.

## Delivery authority
- `delivery/board.json` is the canonical delivery record. Only the lead updates it.
- A card advances through backlog, ready, building, review, verification, ready_to_merge, done.
- Blocked is an orthogonal flag with reason, owner, and next action.
- A builder cannot approve or independently verify its own work.
- Do not mark live-runtime, provider, security, or recovery gates passed using mocked evidence.
- Prerequisites must be verified before dependent feature implementation starts.
- Keep bugs (observed defects), risks (unproved assumptions), and blockers separate.

## Agent coordination
- Use a separate assigned git worktree and branch for implementation packets.
- Work only in the assigned scope. Ask the lead before changing shared contracts or dependencies.
- Commit bounded work on your own branch and report the commit, checks, failures, and limitations.
- Do not merge other branches, edit delivery status, deploy, publish, or message outside the team.
- Do not include secrets, raw environment dumps, or private customer data in evidence.

## Save and report progress
- Save project checkpoints to `https://github.com/raagulmanoharan/CanvasTerminal`.
- After each bounded module increment and before a handoff, commit its source and safe evidence. The lead pushes the committed checkpoint and verifies the remote commit IDs. Never force-push or publish uncommitted private runtime files.
- Keep accepted work and the canonical delivery record on `main`. Save unaccepted implementation and integration candidates on their separate `work/*` remote branches; a saved branch is not an acceptance decision.
- The lead updates `delivery/board.json`, regenerates `docs/PROGRESS.md` when module status changes, and validates the record before pushing. Preserve all failures and blocked live tests.
- Give progress updates by module: completed change, checks observed, current blocker, and next step. Include the repository/tracker link at meaningful checkpoints. Hosted tracker publication must be verified before calling its URL live.
- Only the lead publishes remote branches or deploys the tracker. Builders report their local commit and check results to the lead.

## Product boundaries
- Reuse Theia as the IDE foundation and native provider harnesses for agents.
- Source revision, execution revision, context revision, and provider session identity are distinct.
- Collaborative source is authoritative; execution checkouts return reviewable changes.
- Browser departure is not a request to terminate a run.
- A saved acknowledgment requires durable persistence. An in-memory change is not a durable transaction.
- Canvas arrangement must never execute code or accept a patch.

## Verification
- Establish the baseline; define observable acceptance; run relevant checks before review.
- Verify the integrated result before marking work done.
- Unexpected failures must be recorded and classified, not retried away.
- Tests should exercise behavior or boundaries. Use proportionate checks for documents and presentation.
- Evidence must identify the exact revision, environment, command, result, and live/mock boundaries.
