# Delivery operating system

The canonical board is `delivery/board.json`. The delivery dashboard is a read-only view, not the IDE product and not an external issue tracker.

## Run locally

Use Node 24 (the tested version is in `.nvmrc`). `npm ci --ignore-scripts` installs pinned verification tooling; the delivery server itself uses Node built-ins. `npm run check` validates policy, runs behavior tests, and builds the dashboard. `npm run dev` starts the read-only server on port 4310. The board API reads the source JSON on each request.

## Progression

Backlog → Ready → Building → Review → Verification → Ready to merge → Done. Blocked is an orthogonal flag with an owner, reason, next action, and timestamp. Only the lead updates canonical state. The CLI uses a lock and expected board revision to reject concurrent stale updates.

```
node scripts/board.mjs status
node scripts/board.mjs validate
node scripts/board.mjs transition CID-001 review --actor L --revision 1 --reason 'Builder checks complete; independent review requested'
```

This is a trusted-repository workflow policy, not authentication against a malicious local user. Source control and independent review protect the delivery ledger; the future product has separate server-enforced authorization.

## Evidence

Record checks against committed source. The recorder redacts known secret environment values from output, captures the command and exit code, hashes its artifact, and refuses to qualify dirty source as committed evidence. Evidence output can be written while board metadata is changing; product source cannot change underneath it.

```
node scripts/record-check.mjs --id EV-unique --card CID-001 --actor Q --kind verification --check delivery_policy -- node --test --test-isolation=none tests/delivery-policy.test.mjs
```

The lead attaches the resulting record to the board only after checking its applicability. A code-review record must identify the independent reviewer, reviewed commit, actual findings, and a hashed report. Screenshots do not prove authorization or durability. Every required check must name its own verified live boundaries; an unrelated provider heartbeat cannot qualify it. Passing records require exit code zero, no signal, and complete output.

Evidence is historical and bound to revisions. A later change invalidates affected approval; unrelated documentation or board metadata need proportionate revalidation. Bugs are observed defects, risks are unproved assumptions, and missing prerequisites are blockers. Keep all original failures and reruns. A failed required check needs an independent classification (`fixed`, `environment`, or `expected_failure`), a reason, and a linked passing verification record for that check at the candidate revision. The first implementation requires review, verification, and integration to name the same commit; arbitrary merge hashes cannot inherit approval.

## Initial scope

CID-001 builds delivery governance. CID-002 audits dependencies and compatibility. CID-003 verifies the acceptance fixture, not the product. CID-004 freezes interfaces only after those increments are independently accepted. ARCH-01 through ARCH-08 then establish the architecture. G0 remains blocked until every required proof is observed.

The user chose to keep live E2B, Claude and Codex acceptance blocked until credentials are separately configured. Do not seek or infer those credentials; do not use unrelated project secrets. Continue local proofs without calling them live acceptance.

## Bugs and release decisions

- S0: halt new implementation and merges; integrity, cross-tenant access, unauthorized or destructive duplicate execution.
- S1: block the affected dependency chain and external release.
- S2/S3: explicit owner, workaround and review date for any deferral.
- Closure requires a fix revision and a linked passing verification record at that revision, with the bug ID, regression check, and a registered verifier different from the fixer.
- Critical tests cannot be quarantined to pass a release gate.
- Feature Done and release Ready are separate decisions.

Seven logical roles are L lead, F foundation, I IDE/collaboration, R runtime, W workflows, Q verification and V review. Four builder packets may be active; review and verification queues each have a limit of two. One integration candidate is qualified at a time.

## Repository checkpoints and progress updates

The project repository is [raagulmanoharan/CanvasTerminal](https://github.com/raagulmanoharan/CanvasTerminal). The lead saves a checkpoint after each bounded module increment and before handing off work. Source, safe evidence, the current board and the generated module summary belong in version control. Private fixture configuration, credentials, installed dependencies and transient runtime data remain excluded.

`main` contains accepted increments and the canonical delivery record. In-progress IDE changes are saved on `work/theia-collaboration`; the frozen integration candidate is saved on `work/source-collaboration`. Saving these branches does not approve their implementation or pass a quality gate. Additional assigned modules use their own `work/*` branches.

Before pushing, run the checks appropriate to changed behavior, validate the board and regenerate `docs/PROGRESS.md` when module state changes. The lead commits the checkpoint, pushes explicit refs without force, and compares the remote commit IDs with local refs. Existing remote work must be fetched and reconciled rather than overwritten. A denied push remains a visible delivery blocker until access is restored.

Progress updates name the module, the concrete completed change, observed checks, current blocker and next step. The hosted kanban follows the latest successfully published main-branch record; its displayed board revision and commit identify the saved snapshot. It does not imply that unaccepted application features are shipped. Live E2B/Claude/Codex tests remain blocked by the user's decision.
