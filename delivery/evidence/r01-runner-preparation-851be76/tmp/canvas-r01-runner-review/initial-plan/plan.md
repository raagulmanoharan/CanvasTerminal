# R-01: actual TypeScript cross-file rename under a peer edit

Status: preparation only. This is an unproved architecture risk, not a confirmed product defect. No provider, browser, container, database, or source-fixture operation has run for this diagnostic. The approved normal runner remains byte-for-byte unchanged at SHA-256 `e0d87d4e1019f82df992cc56b29c789c349b579250957974f6200a1909ae389c`.

## Question and boundary

Can a real interactive TypeScript rename apply stale ranges in another affected file after its provider result has been computed? The initiating editor stays unchanged. The diagnostic observes the normal provider, native conversion, source admission, durable receipt, and mounted bytes. It never injects a WorkspaceEdit, changes a provider result, supplies missing versions, splits a batch, or substitutes a public execute-provider command for the native action.

The actual service outcome may be a protected rejection, a correctly accepted rename that preserves the peer edit, or an incorrectly accepted stale-range result. Classify only after retaining the actual result and authoritative bytes. A setup failure or an unreached pause cannot establish any of those outcomes.

## Frozen source seam and native path

The observation interface is commit `532e91a33765b71cfa5955fb3b8dc8029b441afc`. Its private existing configuration must have proof instrumentation enabled. Arm exactly `{kind:'workspace-edit-admission', mode:'pause'}` with `fileId` omitted. This arm matches only an actual canonical text batch covering at least two existing FileIds. The explicit single-file BUG-060 arm and payload remain unchanged.

The seam is `SourceBulkEditService.apply`, after the real native conversion and immediately before `SourceBulkAdapter.apply`. The same original edit objects and options continue after release. The detached observation contains `fileIds` in first-appearance order, `sourceRevision`, stage `SourceBulkEditService.before-source-admission`, and each actual entry's URI, FileId, range, text, optional EOL, actual versionId or null, modelId, and modelVersion. There is no representative FileId/model. The actual adapter result is recorded as returned/isApplied/sourceRevision or rejected/code/message/sourceRevision; the same error is rethrown.

Use the real focused editor's F2 binding for `editor.action.rename`. The pinned native command requires a writable editor with a rename provider. Fill the actual visible input with aria-label `Rename input. Type new name and press Enter to commit.`, verify its old name first, then press Enter. Do not request preview. The pinned controller passes the real provider result to the bulk service. Its cancellation watches the initiating editor; this source fact alone is not a runtime defect claim.

## Fixture and provider identity

Choose a fresh hexadecimal nonce and create exactly two new LF, UTF-8, no-BOM files through the existing real public WorkspaceEdit fixture command. Never write the projection directly. The existing tsconfig includes `src/**/*.ts`.

`src/qa-r01-<nonce>-definition.ts`:

```ts
export function qRenameOriginal_<nonce>(value: number): number {
  return value + 1;
}
```

`src/qa-r01-<nonce>-consumer.ts`:

```ts
import { qRenameOriginal_<nonce> } from "./qa-r01-<nonce>-definition";
export const qRenameUse_<nonce> = qRenameOriginal_<nonce>(41);
```

The independent intended-result oracle changes only the three complete symbol occurrences. It does not derive success from applying the provider's own ranges. It separately applies captured ranges to immutable text copies as a diagnostic counterfactual, never to the product.

Open both files in Alice and Bob through native Quick Open by unique basename. Require public plugin documents to report languageId `typescript`, live native/plugin text and versions to agree, no pending/draft/fault, exact durable source FileIds/versions, and a ready projection with matching source and Theia mounted hashes. Focus Alice's declaration at line 1, column 18 using the native Go to Line/Column UI; confirm the actual active URI before F2.

Bind the actual final image IDs/source context and build manifest. Read only the owned Theia image's installed extension/runtime package manifests and entrypoint hashes. Require `vscode.typescript-language-features` 1.108.2 and TypeScript 5.9.3, matching the checksum-pinned inventory (VSIX SHA-256 `616bdc301fd96b060081f5d9c303b39ee032dbd00b89b55c212dffe3e68807a9`). Record real tsserver process IDs, start times, parent IDs, and exact executable script paths, without environment dumps or unrelated command arguments. Retain the installed plugin inventory and successful actual two-file native rename as provider provenance.

Attribution limit: the pinned native rename registration discards pluginInfo on its provider object. This gate observes the actual result, not a provider handle/ID. Installed extension identity, real TS runtime processes, the curated inventory, and a semantic cross-file result establish the supported harness path; do not describe them as a captured provider-RPC identity. Do not run the ARCH-01 language command, which assumes a different identity.ts fixture and writes under canonical `.proof`.

## Ordered native protocol

1. **Establish current state.** Capture the initial source snapshot, head/manifest/log/outbox state, ready projection, both mounted files, actual native/plugin document tuples, and actual Y.Text/doc/history object identities. Create/open only the two diagnostic files and bind their actual receipts. Register existing native and plugin callback observers and full pageerror stacks before invoking a rename. Keep all ordinary source delivery paths unchanged.

2. **Current-state positive control.** Arm the multi-file gate. Alice invokes real F2 on `qRenameOriginal_<nonce>` and enters `qRenameCurrent_<nonce>`. Require the real gate to reach before any Alice append. Its affected FileId set must equal exactly the two diagnostic files. Every captured range must select the old symbol in its immutable pre-rename document, and every replacement must be the requested new symbol; all three known occurrences must be covered once without overlap. Retain actual versionId values, including null rather than filling them. ModelId/modelVersion must match the real bound native models. Release without a peer edit. Require a returned/isApplied true result, exactly one source transaction and matching committed receipt covering both files, intended text, unchanged metadata and all unrelated files, consistent native/plugin publication, ready projection, and exact mounted bytes. A failed control stops the race as incomplete.

3. **Capture a second genuine result.** At the positive checkpoint, arm a new multi-file gate. Alice invokes real F2 on `qRenameCurrent_<nonce>` and enters `qRenameRaced_<nonce>`. Require the actual result to cover the same two files with the old symbol selected by every range and the new symbol in every replacement. Record the gate, Alice's initiating model ID/version/text/selection, both files' source and native/plugin versions, observers, and authority/projection checkpoint. There must be no Alice append. Do not force any numeric version expectation: the observed null or number is part of the diagnostic.

4. **Install a peer edit in the other file.** Bob uses the real editor to paste one LF-terminated comment line at the start of the consumer: `// R01_PEER_<nonce>_` followed by 256 `P` characters and `\n`. This moves both consumer symbol occurrences by one line and keeps stale old ranges within valid long lines. Capture the exact new Bob operation body and durable receipt. Wait for that exact operation/revision, its source FileId version, both clients' actual commit/publication trace, native/plugin consumer text and version, ready projection, and both mounted hashes. Require the initiating declaration's text, FileId version, model ID/version, and history state to remain unchanged. Alice receives the peer edit normally; no offline, held-SSE, or fabricated delivery mechanism is used. Re-read the gate and require its payload to remain byte-equivalent to the original observation. Independently prove at least one retained consumer range now selects text other than the old symbol. Persist this checkpoint before releasing.

5. **Observe actual release.** Release once. Await the gate's real adapter outcome and settled source/native/plugin state with a bounded timeout. Capture visible native notifications and full errors without assuming an API false result or a particular toast. In the rejected case, require no Alice append and complete equality with the peer-only authority/projection/native/history checkpoint. In any accepted case, retain the exact Alice request/receipt, the request's actual source preconditions, resulting source/head/manifest/log/outbox, all affected and unrelated file hashes, ready projection and both mounted bytes, and native/plugin callback states. Compare authoritative text both to the independent intended rename plus intact prefix and to the separately computed stale-range counterfactual. A receipt alone is never success.

6. **Fresh current-state control, only after a safe result.** If the race was rejected without effect, invoke fresh F2 from `qRenameCurrent_<nonce>`; if it was correctly accepted, invoke it from `qRenameRaced_<nonce>`. Rename to `qRenameRecovered_<nonce>` while Bob is idle. Capture the actual new two-file result with a new pause and verify current ranges, then release. Require exactly one correct committed transaction, preserved peer comment, source/native/plugin/byte agreement, and no unrelated file changes. Do not perform this mutation after incorrect/partial accepted output, an unexpected source mutation, an authority disagreement, or an unresolved failure.

## Result classification and stop rules

| Observed result | Required evidence | Disposition |
|---|---|---|
| Rejected with no source/native effect | Genuine two-file result; exact peer installation; real rejected outcome; no Alice append; all peer-only state preserved; fresh control succeeds | Protected at this tested boundary; broader provider safety remains unproved. |
| Accepted with correct complete intent | Actual receipt and both correct files including untouched peer prefix; no unrelated changes; fresh control succeeds | Correct for this tested interleaving; do not generalize to all providers. |
| Accepted stale/partial/corrupt result | Genuine held ranges and peer barrier; accepted request/receipt; authoritative and mounted bytes differ from independent intended result | Confirmed runtime finding for root triage. Preserve immediately and stop; no repair, Undo, retry, or mutant progression. |
| Timeout, missing provider, wrong gate/affected set, failed positive control, missing capture, or protocol error | Raw state, logs, screenshot, request/response capture and exact stage | Incomplete diagnostic, not a protected pass or product bug by inference. |

Use one recorded attempt. A new attempt needs a separately classified failure and explicit fresh handoff. Final reports keep architectureProofsVerified and release gates empty. This diagnostic neither replaces any of the 17 normal groups nor qualifies any of the nine named mutants or two external scratch regressions.

## Execution placement and evidence

Root must select diagnostic-first or post-positive-baseline order and hand off exact ready resources before execution. Default recommendation is post-baseline on a separately recorded checkpoint of the same clean candidate/none variant, with fresh authenticated browser contexts and unique files. If root chooses diagnostic-first, use its separately owned fresh fixture and keep the subsequent full baseline fresh; diagnostic state is not baseline evidence. One full Theia fixture at a time. No source/image/tag changes.

Preserve a separate directory and execution receipt containing exact argv, runner hash, environment, raw exit, signal, timestamps, source-dirty flags, source/image/context identities, baseline linkage when applicable, and safe flat artifact hashes. Required artifacts are provider provenance, fixture creation requests/receipts, initial and positive states, both captured rename payloads, exact peer request/receipt/install state, pre-release checkpoint, real outcome/visible UI/full errors, all raw Alice requests/responses, final source/projection/mount/native/plugin/history snapshots, counterfactual calculation, and safe recovery evidence when permitted. Record capture omissions explicitly. Never include private state/config/cookies/keys.

The plan and source captures are prepared; no executable R-01 runner is frozen yet. Source/gate review and independent protocol review remain distinct from native verification. Root's explicit runtime authorization, an exact integrated build, and fresh resource handoff remain required.
