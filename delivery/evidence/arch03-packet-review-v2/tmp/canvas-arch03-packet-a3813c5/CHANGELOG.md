# Planning packet revision history

## Revision 1

Preserved as `ARCH-03-implementation-packet.v1.md`, SHA-256 `2ec722219f24a7c8a70d6f7fe4b7f63d304a5eb4133c0ddde704f0a5acde79ce`. Original artifact manifest is `handoff.v1.json`.

## Revision 2 — independent planning-review repairs

Review source: concrete feedback from agent `product_research`, coordinated with the lead. No source implementation or runtime test was performed.

- Clarify that the existing 64 MiB limit applies to each reconstructed binary Yjs full-state snapshot, not accumulated retained update bytes. Add M02 using actual admitted history and independent SQL byte counts to prove a larger retained log still migrates/replays/restores.
- Add a deterministic metadata-only `projection.after_delete` seam after each actual obsolete-file unlink. D09 now proves partial deletion of at least two files, including an all-files-deleted target, before killing/recovering the projector.
- Explicitly serialize initial and periodic projection through one existing pump; asynchronous startup must not create a second concurrent `Projector.run`.
- Extend D12 to restart after damaging historical-only file blobs and published checkpoint manifest objects. Require unavailable readiness, bounded startup failure and preserved durable rows without projection repair/reseeding.

The current packet and source inventory hashes are recorded in `handoff.json`. ARCH-02 acceptance and a bounded implementation assignment remain prerequisites. All artifacts remain in `/tmp`; this is a plan revision, not gate advancement.
