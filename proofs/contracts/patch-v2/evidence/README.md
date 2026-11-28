# CID-006 builder evidence

This is a type/spec candidate, not independent acceptance. The implementation is the exact declaration block from reviewed proposal revision 2, SHA-256 `670117dcfcc36ffca2978939a790ae9e7bfee0ece664c773cba417e66d939db5`. The block's SHA-256 (with a trailing newline, without the module header) is `e1a98df89052c99ce8c0229b8fcb4a3a053e79520e4e4032444fb2b0bf048604`.

BUG-057 identified wrong-reason diagnostics in the original isolated EOL/BOM tests. That original evidence is retained and superseded by the [test-only repair](bug-057/README.md); it does not imply a public contract defect. The current runner requires a named diagnostic oracle for every negative and targeted guard-weakening controls where union diagnostic wording is ambiguous.

## Reproduce

Use the repository's existing Node 24 and TypeScript 5.9.3 dependencies, with a real `node_modules` directory. From the repository root:

```sh
node proofs/contracts/patch-v2/evidence/verify.mjs --output /tmp/cid006-unique-builder-run
```

For the bounded BUG-057 repair, append `--contracts-only`: this reruns contract fixtures, all 47 named negatives, six weakening controls and real packed consumers, without repeating unrelated root/runtime checks. The original full root suite remains historical evidence at its recorded revision.

The output directory must not already exist. The runner retains every command and its complete output, signal/exit status, input hashes, frozen-file comparisons, compiler diagnostics and package inventory. Generated configs, npm cache, a tarball and the fresh installed consumer stay in that owned `/tmp` directory. Root delivery tests need loopback networking; no remote service call is part of these checks. The local tarball installs offline with scripts disabled. No dependency or lockfile is modified.

`programs/support.mts` contains the valid expressions from the contract fixture. The 47 `negative-*.mts` programs contain that fixture's invalid cases with `@ts-expect-error` removed. Every negative must exit with an actual assignability/shape diagnostic in its own file; missing imports, crashes, signals, support-file failures and unexpected compilation success fail the check. The support and installed-package consumer also compile positively, and the original unchanged v1/source-v2 fixtures remain in the root compiler run.

The installed consumer resolves all three real package exports. The package is copied from its tarball rather than linked to repository sources; installed member bytes are checked against the packing inputs. The small runtime-import program confirms that type-only exports still reject runtime imports with `ERR_PACKAGE_PATH_NOT_EXPORTED`. It does not implement or exercise a patch service.

## Retained history and limits

`baseline/` retains the original `npm run check` failure at starting revision `d859152a2791338c0a506a79e41c620feacfb59f`: 72/73 tests passed, while the preexisting delivery-policy assertion expected 52 cards after the roadmap reached 53. The lead owns BUG-054 and applied only its one-line test correction as `de86536088a9a8f4f4defa054a84689088ebce33` (main fix `2296e7848c2ecd2714fcf0350f06d471163347e5`). This contract work did not edit the board or that test. The original failure must remain visible alongside the corrected result.

`preliminary/` records the first full builder run against the uncommitted candidate on that corrected base. `committed/` records the subsequent run against the bounded source/program commit. Each result identifies its actual revision, source hashes and dirty status; the preliminary run is not presented as an exact committed-source qualification. The final evidence-only commit leaves those tested source/program bytes unchanged. `manifest.json` inventories retained artifacts and records the final handoff boundary.

The existing `npm run check` includes the delivery dashboard build and 73 root tests; it is not an IDE product build or ARCH-04 proof. No SQL/schema/source service/Theia/provider runtime is changed or qualified here. Identity brands and static shapes are not runtime authorization, canonical hash validation or strict wire decoding. ARCH-03/04 implementation and real concurrency/fault/browser acceptance remain separately gated. The builder cannot independently approve CID-006 or close BUG-054.
