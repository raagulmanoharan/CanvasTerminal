# ARCH-04 planning revision 2

This is the first standalone runtime implementation packet in this directory. “Revision 2” identifies the requested plan incorporating the independently reviewed patch-v2 proposal revision 2 and the now accepted CID-006 implementation; it does not imply an earlier ARCH-04 runtime implementation was accepted.

Preserved prior artifacts remain unchanged: CID-006 proposal revision 1 (`d2046ae298654c6eb54f73a2229d5a716d248e71621cfb336d764c7f5d7d7595`), proposal revision 2 (`670117dcfcc36ffca2978939a790ae9e7bfee0ece664c773cba417e66d939db5`), their existing CHANGELOG, handoffs and source inventories. Their complete hashes are retained in sources.arch04.v2.json.

The new packet is grounded in frozen runtime `8e6974217d9221b4913f21bf6ee43fb64746a36a`, unchanged source service/runtime implementation from `39a22f5a543c89a1972574bd86530177a6b80a8f`, and accepted patch contract integration `50805979a8d4990c4ff0bb773a8018944769b3c3`. The four contract/package/doc inputs match final builder `355cae582fed508d790681314a895df871572516`. The reviewed ARCH-03 packet remains planning-only, SHA-256 `757cf8b29f120e514cae6b022235451d20c00ca105b43ec176492a108fa1289d`.

## Decisions completed

- Use the accepted types unchanged and the same workspace operation namespace. Add only separate patch codecs, scoped proposal/review/acceptance/byte routes and private persistence; no new public contract field, proposal-ingestion endpoint or lifecycle DTO is required.
- Bind immutable Git/checkpoint/producer/execution/proposal identities. The fixture uses actual SHA-256 Git objects plus a separately hashed format sidecar and carries an explicit fixed-proposal label, without fabricated provider or runtime-capture success.
- Freeze an immutable review transformation and use one caller-owned transaction helper that builds one candidate. Receipt recovery precedes expiry/consumption/file/fence checks after current authorization. The source, operation, acceptance, consumed proposal, head and outbox commit atomically.
- Preserve ordinary text structure and unchanged spans through pinned jsdiff array diff and transaction-local Yjs update encoding. Keep exact EOL/BOM/binary and complete-file guard rules. Add explicit worker concurrency, time, heap and output bounds with visible failure.
- Separate proposal-owned base/proposed previews from review-owned reviewed content. Reuse native Theia DiffService/ResourceResolver, normal source publication and one accepting-tab history barrier installed only with the durable commit.
- Specify P01–P12 actual PG/Git/two-browser cases and N01–N09 causal controls, including text ABA, unrelated edits, two proposals competing, once-per-proposal same-value EOL, namespace-prefix races, real SQL denial and actual COMMIT-response loss.

No tracked file, dependency, contract, service/schema, source data, browser, container, provider or delivery status was changed. No runtime test or prerequisite acceptance is claimed. The exact accepted ARCH-02/03 composition must be compared to this inventory before a later implementation assignment.
