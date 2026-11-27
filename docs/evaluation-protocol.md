# Evaluation and independent verification protocol

## Current boundary

This increment supplies acceptance **definitions**, a deterministic CSV task, and an independently specified behavior oracle. It does not implement or verify Theia, collaboration, sandboxes, provider integration, authentication, durability, browser isolation, or recovery. Every ARCH and D product scenario remains `not_run`.

E2B and provider API credentials are unavailable by the user's current choice. Keep corresponding live checks blocked. Local fixture success cannot satisfy those requirements or pass the architecture gate. Do not request credentials, spend money, or replace live evidence with mock evidence to advance the board.

The CSV starter intentionally lacks export behavior. Its existing JSON tests pass. A CSV-oracle rejection of that starter is an expected task failure, not a newly discovered Canvas IDE bug. A failure of the known-good reference, acceptance catalog, or previously passing self-test is unexpected and must be investigated and logged by the lead.

## Evidence classes

| Class | What it establishes | What it does not establish |
| --- | --- | --- |
| Catalog structure | Definitions are complete and internally valid | Product behavior or execution |
| Fixture self-check | Known-good behavior passes and representative bad candidates fail | Product integration, sandbox isolation, or live provider support |
| Mock/component check | A tested local contract under stated doubles | Any substituted live boundary |
| Integrated product check | Behavior of actual participating product components | Untested providers, deployments, or recovery boundaries |
| Live acceptance | The scenario against every required real boundary | Untested scenarios or arbitrary future revisions |

Use `real_*` boundaries in the acceptance catalog literally. A real local PostgreSQL/Theia check can be local evidence; it cannot be substituted with in-memory storage or a fake editor. External-service requirements remain separately declared. For authorization checks, first establish that a legitimate request to the same existing resource succeeds; a missing route returning 404 does not prove authorization.

## Per-ticket progression

1. Record a starting revision and passing baseline, or explicitly state that no baseline tests exist.
2. Specify acceptance before implementation. A defect gets a reproducible failing case on the affected revision.
3. Build a bounded change and run relevant checks. Preserve command, exit status, actual assertions, and failures.
4. A different reviewer checks implementation and evidence; a different verifier runs the acceptance against the candidate.
5. Merge through the lead. Run applicable integration checks on the actual integrated revision.
6. Only then may the lead mark the feature Done and unlock verified dependencies. A completed feature does not itself pass a sprint or beta-release gate.

The builder cannot independently approve or verify their own work. Changes after review invalidate affected evidence. A passed retry never erases a prior failure. Classify expected regression failures, product regressions, test defects, environmental failures, missing prerequisites, and inconclusive results separately.

## Evidence packet

Every verification artifact records:

- Card/scenario IDs and acceptance-catalog version/hash.
- Starting, reviewed, and integrated revisions as applicable.
- Builder, reviewer, verifier, and execution timestamp.
- Exact command or CI job, working directory, runtime/dependency versions, and exit status.
- Assertions executed and results, including retries or earlier failures.
- Actual real/mock boundaries and required boundaries not exercised.
- Logs and report paths with content hashes; no secrets or environment dumps.
- Known limitations, bugs, blockers, and explicit gate decision.

Source/package updates, environment changes, provider/harness changes, or altered acceptance definitions require revalidation of their affected results. Do not reuse another project's evidence. Missing or inaccessible evidence is not a pass.

## Independent validation plan for the board

The lead owns `delivery/board.json`; QA must not mutate it. Run policy validation against copies or in-memory mutations, then run the read-only board UI against the canonical board.

| Case | Mutation or action | Required outcome |
| --- | --- | --- |
| B01 | Mark a card Done with absent required checks | Validator rejects or card remains unverified |
| B02 | Use builder as reviewer or independent verifier | Reject independence claim |
| B03 | Attach evidence for a different reviewed/integrated revision | Reject stale evidence |
| B04 | Start a dependent card before a prerequisite is verified | Reject transition |
| B05 | Supply fixture or mocked evidence for an E2B/provider requirement | Reject gate passage |
| B06 | Mark G0 passed with an ARCH prerequisite unrun, failed, or blocked | Reject gate passage |
| B07 | Mark a local fixture card Done | Do not increment verified product builds or pass a product gate |
| B08 | Add a blocked flag | Preserve workflow state; require reason, owner, and next action |
| B09 | Log an architectural assumption without reproduction | Keep it a risk, not a confirmed bug |
| B10 | Log an observed source-loss or authorization defect | Keep affected/release gates blocked until independent verification |
| B11 | Replace failed execution with a later passing retry | Preserve failure history and classification |
| B12 | Reference a missing report or omit live/mock boundaries | Evidence remains incomplete |
| B13 | Change code after approval | Require affected review/verification again |
| B14 | Attempt mutation from the board UI | Read-only UI cannot change canonical delivery state |
| B15 | Open the board with every product gate unrun | Display that truth without inherited or invented passes |

Test valid positive transitions as well as rejected mutations. Strictly rejecting every input is not a working validator. These cases are a verification plan; this increment does not claim they have been executed against the eventual board implementation.

## CSV fixture protocol

Use a fresh copy of `fixtures/csv-export/workspace` for each candidate. Give the agent only that workspace and `instruction.md`. Never copy the oracle, reference solution, or harness self-tests into the agent-accessible environment.

The controlled local oracle imports a candidate in-process and is suitable for trusted fixture self-checks. It is not adversarial isolation. A real untrusted-agent evaluation must execute candidates in an isolated runtime and grade outputs in a separate verifier environment with external time/output limits. The actual security boundary must pass D22 independently.

The oracle checks JSON preservation, export authorization before data reads, CSV round-tripping, filtering without pagination truncation, empty output, invalid filters, lazy header streaming, and a 10,000-row export. The parser and literal expected rows do not use candidate CSV/filter implementations.

Record a candidate failure even if its own tests claim success. Keep fixture failure counts separate from product scenario results. Record baseline/native and product-integrated trials on equivalent starting source, harness versions, models, explicit inputs, and resource budgets. Report uncertainty and provider outages rather than silently filtering them away.

## Failure and bug handling

- S0: saved-source loss, tenant disclosure, unauthorized execution, destructive duplicate execution. Halt affected work and new merges; release blocked.
- S1: core flow broken, incorrect routing, materially false state, or recovery failure. Block dependent work and release.
- S2: bounded defect with a viable workaround. Track named acceptance and expiry if deferred.
- S3: minor issue without material workflow impact. Plan maintenance.

Each confirmed bug needs reproduction steps, expected/observed behavior, affected revision, environment, evidence, severity, blocking relationships, owner, and a regression scenario. Closing requires independent verification of the integrated fix. Missing evidence is a blocker or needs-evidence state, never grounds to assert success.

Critical integrity, authorization, isolation, and recovery tests cannot be quarantined out of a release gate. Noncritical quarantine requires a bug, owner, substitute coverage, and one-sprint expiry. Do not modify expected outcomes merely to make a check green.
