# Supporting source review — 39a22f5

No additional actionable defect was identified in BUG-028, 029, 030, 031, 033 or 040 at the clean requested commit. This is a supporting source assessment, **not gate approval**.

The code now separates current role from irreversible revocation, locks workspace/membership/session through blob admission, validates session expiry with a separate wall-clock query after lock waits, reserves maximal future replay-head overhead, rejects create-plus-edit new-file batches, and gives UID1000 ownership of copied application files. Detailed reasoning, exact references and source hashes are in `review.json` and `source-manifest.json`.

Independently executed the eight service unit tests: 8 passed, 0 failed, 0 skipped. These exercise real Yjs, candidate validation, temporary-filesystem CAS, package identity and replay-budget calculation. Verified all 24 handoff artifact hashes and byte sizes. No PostgreSQL, container or browser tests were run by this reviewer.

Targeted integration checks remain useful:

- After downgrade, verify known blob/replay reads and an actual Hocus update; the existing regression checks session/snapshot/SSE and the socket remaining open.
- Force a real session-row lock wait across expiry; the separate post-wait clock query is correct in source, but current regressions pause before workspace locking.
- The exact-cap/maximal-head unit test covers the replay boundary. The real near-cap test advances the head without deliberately crossing a decimal-width boundary.
- The fixed image smoke records UID1000 imports; full startup must still establish private config readability and mounted-volume ownership.

These are coverage limits, not reproduced remaining bugs. The independent runner can use an exact operation/workspace-scoped real SQL trigger for database rejection or advisory-lock pause, without adding a public fault endpoint. Keep rollback/save-state tests distinct from ARCH03 crash durability and uncertain COMMIT qualification.
