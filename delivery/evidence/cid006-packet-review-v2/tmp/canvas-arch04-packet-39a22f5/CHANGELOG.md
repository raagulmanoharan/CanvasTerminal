# Patch-v2 proposal revision history

## Revision 1

Preserved as `CID-006-patch-v2-proposal.v1.md`, SHA-256 `d2046ae298654c6eb54f73a2229d5a716d248e71621cfb336d764c7f5d7d7595`. Its original handoff is `handoff.v1.json`, SHA-256 `61caeed64905256a3cdcc36d1d8f031e70cf76da25a388d66e2ea3ce3d5f17be`.

## Revision 2 — required independent-review wording fixes

Reviewer: `product_research`. The reviewer verified all 15 source-inventory hashes and identified no other blocker in revision 1.

- Distinguish combined update + set_eol, which validates the update's afterBlob under afterEol, from standalone set_eol, which has no afterBlob. Standalone conversion derives expected rendered bytes from verified base logical text/BOM and afterEol and submits metadata only.
- Require the shared-branded base checkpoint ID to resolve to a validated published CheckpointV2 with explicit format metadata. Missing v1 metadata is never inferred or silently upgraded. No new checkpoint migration API is proposed.

The exact proposed type declaration block is unchanged. No public fields, API, error strings, source implementation, schema migration or runtime test were added. Current artifact hashes are in `handoff.json`; all changes remain in `/tmp` and do not advance an implementation gate.
