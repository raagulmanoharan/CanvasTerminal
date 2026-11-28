# Canvas IDE progress

Generated from `delivery/board.json` and the explicit `delivery/modules.json` map. Regenerate with `npm run progress:generate` after a canonical board update.

Saved board revision: **92**. Board SHA-256: `0dfb1662085f96c64c80703e8f6f8ad267bf3184fcd78af7935cd9bf09b1cd8e`. Last board commit: `5896182d9268d12e7a8f7ede744f59725e958168`.

**7/54 cards Done**, 2 in progress, 9 with explicit blockers. Verified product builds: **0**. Release state: **not ready**.

Seven foundation and routing increments accepted. Native TypeScript rename exposed a real source-integrity defect; computation-time freshness repair is under design review. Live E2B/Claude/Codex acceptance stays deferred.

Card completion is recorded progress. Prerequisite waits, acceptance defects and explicit blockers are separate. The S0 gate G0 remains a prerequisite for dependent implementation; planning or component evidence does not pass it.

Collaboration, UX and multiplayer review records: **0/10**. Missing reviews remain pending. Technical checks alone do not qualify a sprint; a stop decision requires reassessment before proceeding.

## Current work and acceptance blockers

- **CID-007 — Publish module tracker and repository checkpoints** (building). Next: Finish module hosting and checkpointing, integrate the enforced sprint-value review policy and its negative controls, independently verify the exact candidate, then publish a verified saved tracker revision.
- **ARCH-02 — Collaborative writer compatibility proof** (building). Next: Implement locked independently reviewed V2 provider freshness in tested commits. Independently verify earlier-capture/native hooks and original rename rejection/fresh retry on a new candidate, then run fresh17/9/2. Save each checkpoint to CanvasTerminal; live-provider tests remain blocked.
- **BUG-028 · S1 · fixed pending verification** — A role/version downgrade invalidates authorized source readers. Blocks ARCH-02.
- **BUG-029 · S1 · fixed pending verification** — Blob workspace admission can race membership revocation. Blocks ARCH-02.
- **BUG-030 · S1 · fixed pending verification** — Future replay-head growth can strand an admitted near-limit commit. Blocks ARCH-02.
- **BUG-031 · S1 · fixed pending verification** — A retained request context outlives its server session at mutation admission. Blocks ARCH-02.
- **BUG-033 · S1 · fixed pending verification** — Source candidate admits create plus unbased edit of the new file. Blocks ARCH-02.
- **BUG-034 · S1 · fixed pending verification** — Build context is not bound to the recorded clean commit. Blocks ARCH-02.
- **BUG-037 · S1 · fixed pending verification** — Service superuser configuration defeats the existing real storage-failure test. Blocks ARCH-02.
- **BUG-040 · S1 · fixed pending verification** — Source image files copied with owner-only modes are unreadable by UID1000. Blocks ARCH-02.
- **BUG-048 · S1 · fixed pending verification** — Stable native formatting produces a source update rejected by admission. Blocks ARCH-02.
- **BUG-049 · S1 · fixed pending verification** — Deletion uses a stale pending-work decision during lifecycle installation. Blocks ARCH-02.
- **BUG-051 · S1 · fixed pending verification** — Pending deleted-file recovery loses rendered text when no editor binding remains. Blocks ARCH-02.
- **BUG-058 · S1 · fixed pending verification** — Native WorkspaceEdit conversion drops EOL intent and partially applies a compound edit. Blocks ARCH-02.
- **BUG-060 · S1 · fixed pending verification** — Public WorkspaceEdit loses document-version guards at two conversion boundaries. Blocks ARCH-02.
- **BUG-061 · S1 · open** — Cross-file native rename applies stale provider ranges to newer peer text. Blocks ARCH-02.

Fixes pending verification remain unresolved in the canonical record. Live-provider credentials and acceptance remain explicitly blocked where recorded.

## Module overview

| Module | Done | Active | State | Unverified prerequisites | Explicit blockers / acceptance defects | Next step |
| --- | ---: | ---: | --- | --- | --- | --- |
| Foundation and contracts | 7/8 | 1 | In progress | None outstanding | None recorded | CID-007: Finish module hosting and checkpointing, integrate the enforced sprint-value review policy and its negative controls, independently verify the exact candidate, then publish a verified saved tracker revision. |
| Rooms and shared canvas | 0/4 | 0 | Awaiting prerequisites | G0 / S0: blocked; CID-101: backlog; CID-103: backlog | None recorded | CID-101: Wait for prerequisite gate; define bounded work packets before dispatch. |
| Collaborative editor | 0/6 | 1 | In progress | G1 / S1: not run; CID-201: backlog; CID-202: backlog; CID-204: backlog | BUG-061 (S1, open); BUG-021 (S2, open); BUG-028 (S1, fixed pending verification); BUG-029 (S1, fixed pending verification); BUG-030 (S1, fixed pending verification); BUG-031 (S1, fixed pending verification); BUG-033 (S1, fixed pending verification); BUG-034 (S1, fixed pending verification); BUG-037 (S1, fixed pending verification); BUG-040 (S1, fixed pending verification); BUG-048 (S1, fixed pending verification); BUG-049 (S1, fixed pending verification); BUG-051 (S1, fixed pending verification); BUG-058 (S1, fixed pending verification); BUG-060 (S1, fixed pending verification); BUG-035 (S2, fixed pending verification); BUG-036 (S2, fixed pending verification); BUG-046 (S2, fixed pending verification); BUG-047 (S2, fixed pending verification); BUG-050 (S2, fixed pending verification); BUG-052 (S2, fixed pending verification); BUG-059 (S3, fixed pending verification) | ARCH-02: Implement locked independently reviewed V2 provider freshness in tested commits. Independently verify earlier-capture/native hooks and original rename rejection/fresh retry on a new candidate, then run fresh17/9/2. Save each checkpoint to CanvasTerminal; live-provider tests remain blocked. |
| Durability | 0/2 | 0 | Awaiting prerequisites | ARCH-02: building; G6 / S6: not run | None recorded | ARCH-03: Complete proof and attach independent evidence. |
| Review and patches | 0/5 | 0 | Awaiting prerequisites | ARCH-03: backlog; G4 / S4: not run; ARCH-04: backlog; CID-501: backlog; CID-403: backlog; CID-502: backlog; CID-503: backlog | None recorded | ARCH-04: Planning revision2 independently approved. Reconcile exact accepted ARCH02/03 interfaces before assigning implementation; no runtime work is authorized yet. |
| Execution and terminals | 0/6 | 0 | Awaiting prerequisites | G2 / S2: not run; CID-301: backlog; CID-202: backlog; CID-303: backlog; CID-302: backlog; ARCH-05: backlog | ARCH-05: Live credentials are not configured; user requested live acceptance remain blocked.; CID-301: Live credentials are not configured; user requested live acceptance remain blocked. | ARCH-05: Complete proof and attach independent evidence. |
| Native agents and context | 0/7 | 0 | Awaiting prerequisites | G3 / S3: not run; CID-205: backlog; CID-401: backlog; CID-402: backlog; CID-403: backlog; G6 / S6: not run | ARCH-06: Live credentials are not configured; user requested live acceptance remain blocked.; CID-401: Live credentials are not configured; user requested live acceptance remain blocked.; CID-402: Live credentials are not configured; user requested live acceptance remain blocked.; CID-703: Live credentials are not configured; user requested live acceptance remain blocked. | ARCH-06: Complete proof and attach independent evidence. |
| Tenancy and security | 0/2 | 0 | Awaiting prerequisites | ARCH-02: building; ARCH-05: backlog; ARCH-06: backlog; G6 / S6: not run | ARCH-07: Live credentials are not configured; user requested live acceptance remain blocked. | ARCH-07: Complete proof and attach independent evidence. |
| Capacity and operations | 0/4 | 0 | Awaiting prerequisites | ARCH-02: building; ARCH-05: backlog; ARCH-06: backlog; G6 / S6: not run; CID-701: backlog; CID-702: backlog; CID-703: backlog; CID-704: backlog; CID-705: backlog | ARCH-08: Live credentials are not configured; user requested live acceptance remain blocked. | ARCH-08: Complete proof and attach independent evidence. |
| Integration delivery | 0/5 | 0 | Awaiting prerequisites | G5 / S5: not run; CID-601: backlog; CID-602: backlog; CID-102: backlog; CID-502: backlog; CID-603: backlog; CID-604: backlog | CID-605: Live credentials are not configured; user requested live acceptance remain blocked. | CID-601: Wait for prerequisite gate; define bounded work packets before dispatch. |
| Pilot and outcomes | 0/5 | 0 | Awaiting prerequisites | G7 / S7: not run; CID-801: backlog; G8 / S8: not run; CID-901: backlog; CID-902: backlog | None recorded | CID-801: Wait for prerequisite gate; define bounded work packets before dispatch. |

## Snapshot and verification boundary

The local read-only tracker reads the canonical record. The hosted tracker serves the snapshot from its last successful checkpoint publication. The current hosting route is owner-private Sites; the supplied GitHub Pages workflow is available when repository permissions permit it. Open pages check for a saved snapshot every 60 seconds while visible and while no detail dialog is open; a backend is not streaming live events. Failed refreshes keep the last loaded record visible.

The static artifact contains only the tracker UI, board, module map and public commit attribution. Evidence paths shown by the board are record text; evidence files, server code and test code are not published by this build. This progress summary establishes no IDE, source-runtime, provider, recovery or release gate.
