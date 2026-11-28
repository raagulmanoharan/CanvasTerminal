# BUG-061 bounded repair design, version 1

Builder: `/root/writer_repair`. Source worktree: `/workspace/canvas-ide-theia-collaboration`, clean base `532e91a33765b71cfa5955fb3b8dc8029b441afc`. This document is a proposal, not approval or verification. No source edits have begun.

## Established defect and scope

The sealed genuine TypeScript R01 evidence is `/tmp/canvas-arch02-3aacd7c-r01-q-evidence/dossier.json`. A native interactive cross-file F2 rename returned real unversioned ranges for definition A and consumer B. Bob changed only B while the unchanged provider result was held before source bulk admission. A's native model/version stayed unchanged. Release durably committed wrong bytes matching the stale-range counterfactual. Current bulk admission had derived B's precondition from the post-peer version, not the provider computation basis.

In scope: native rename, eager code-action WorkspaceEdits, selected lazy code-action WorkspaceEdits, accompanying commands after an edit, plain supported creates/deletes/renames, standalone EOL, native identity/history/publication, and fresh explicit retries. Preserve affected-file concurrency so unrelated peer files can change. Preserve curated formatter, existing public WorkspaceEdit behavior and noncanonical behavior.

Explicitly excluded under the lead's scope lock: command-only actions and arbitrary extension commands that later construct edits. This packet adds no command-context propagation, public RPC fields, source-service schema, dependency, automatic retry, replacement provider result, whole-file overwrite, deployment, or fixture/runtime operation. Builder performs no browser, database, Docker, service, image or live-provider operations.

## Native hooks and cancellation

Patch only three additional pinned Monaco 1.108.201 JavaScript files through the maintained manifest generator:

1. `esm/vs/editor/contrib/rename/browser/rename.js`: in `RenameSkeleton._provideRenameEdits`, use `this.model.canvasSourceAdapter` to begin a source capture immediately before each actual `provider.provideRenameEdits`. Check the existing cancellation token after async setup and before calling the provider. Wrap only an accepted result; retain existing no-result/rejectReason fallback and pass the original provider, model, position, name and token. This covers plugin-backed and optional native providers without touching their RPC DTOs.
2. `esm/vs/editor/contrib/codeAction/browser/codeAction.js`: in each provider branch of `getCodeActions`, begin a capture immediately before actual `provider.provideCodeActions`. Check `cts.token` after async setup. A canceled branch must clear its existing timeout and return the native empty response; a returned canceled list is disposed exactly as before. Bind each constructed `CodeActionItem` to the provider branch's discovery capture. Retain the original list disposal and registry-listener lifecycle.
3. `esm/vs/editor/contrib/codeAction/common/types.js`: in `CodeActionItem.resolve`, perform private canonical guard setup before the actual provider resolve, outside the existing provider-error catch. Call `provider.resolveCodeAction` with the original candidate object and token. Wrap the returned edit with both discovery and pre-resolve captures before installing it on the per-call action projection. `CancellationToken.None` does not bypass these checks. Ordinary provider exceptions retain native handling; source guard exceptions propagate.

No additional native cancellation subscriptions are proposed. Existing initiating/query-model cancellation remains. Async source setup adds flush/publication latency; automatic code-action requests can be canceled while waiting. Check cancellation before real provider work, release the same existing native disposables, and never retry automatically. Do not claim a performance bound without meaningful measurement. Component tests verify canceled branches and timeout/list cleanup.

Noncanonical models have no source adapter and execute the stock path. If a noncanonical initiation nevertheless returns a canonical edit for native rename/code-action application, canonical bulk admission must reject missing guard context rather than reinterpret it under current source state.

## Source ownership and compute-time capture

Add a small internal `SourceProviderEdits` helper in `src/browser/provider-edits.js`, owned by the existing singleton `SourceBulkAdapter`. Expose only private `beginWorkspaceEdit`, `guardWorkspaceEdit` and `guardCodeAction` hooks from `SourceBinding` through the existing native `model.canvasSourceAdapter`.

At begin:

1. Record initiating binding, native model reference, native version and source path before any await. Assert writable.
2. Await `session.flush()` so provider-visible optimistic text is durably reflected in authoritative file versions. An own acknowledgement does not itself change native content version.
3. Retain the current `session.files` Map, then await `session.publication.settled()` so the plugin host sees the same confirmed source basis.
4. Reject setup if the retained Map was replaced while publication was pending, any local pending record remains, or initiating binding/model/version/path changed or was disposed. This rejects rather than silently refreshing a computation already being prepared. A new explicit request may retry.
5. Record the retained Map and initiating identity as the capture. Cache its path index in a private WeakMap keyed by manifest Map. Capture versions/identity/metadata only; do not copy full text or take new freshness at result time.

Immutability audit of all current production adapter writers: `session.js` assigns `this.files` only in constructor, bootstrap and synchronous commit install. Commit install builds a fresh Map from decoded fresh descriptors. There are no production `session.files.set/delete/clear` calls or mutations of its descriptors. `bulk.js` constructs `{...file, original:true}` path descriptors before mutating staged paths. The proposal therefore retains authoritative Map references without copying texts. Tests must exercise the immutable production assignment pattern, not assume a mutable test map proves it. If review finds another production writer, capture explicit descriptor copies instead of asserting immutability.

This stable-reference check matters: merely awaiting the old publication tail and then sampling a newer manifest could label old plugin-visible content with a newer source version. Map replacement during the await must reject. Subsequent source changes after capture remain guarded at admission.

## Per-invocation identity and projections

Provider-owned WorkspaceEdit, action, edit-array or raw edit objects must never be WeakMap registry keys. Providers can reuse them across calls. A new registration must not replace an older held invocation's freshness.

Create a fresh native WorkspaceEdit projection and fresh edit array per invocation. Materialize the supported interface fields by reading the original object, including inherited/prototype getters; do not rely on object spread alone. Preserve enumerable additional native transport fields. WorkspaceEdit reads `edits` and `rejectReason`. Text-edit records read `resource`, `versionId`, `metadata`, and `textEdit`; their textEdit and range records materialize the documented text/range/EOL/snippet/whitespace and four range coordinates. File-edit records read old/new URI, options and metadata; recognized options are materialized, preserving the actual contents Promise. Preserve metadata and URI objects as values. Do not invent ranges, text, file contents or versions.

For actions, create a fresh action projection with explicit reads of every pinned native CodeAction field: `title`, `command`, `edit`, `diagnostics`, `kind`, `isPreferred`, `isAI`, `disabled`, `ranges`, plus enumerable extras such as plugin `cacheId`. Materialize eager edit through the per-call WorkspaceEdit wrapper. Keep the actual original candidate privately and always pass it to the real lazy provider, preserving identity-dependent provider caches and prototype behavior. Do not wrap or substitute the provider object.

The private guard descriptor is nonenumerable on `CodeActionItem`, not a public action/RPC field. It retains original candidate identity, discovery capture and lazy begin/wrap callbacks. Native consumers read the per-call action projection. The normal native rule that lazy resolution installs only returned `edit` is preserved. Reusing or mutating the provider's candidate or array in a later request cannot relabel an old per-call wrapper.

A private WeakMap registers only the fresh WorkspaceEdit wrapper and its fresh array. `SourceBulkAdapter.convert(input)` uses actual `ResourceEdit.convert` and transfers registered context to its newly converted array. `SourceBulkEditService` and `SourceWorkspace` use this conversion before the existing proof gate and actual admission. They pass the same guarded array onward.

For canonical native applications identified by `options.code` `undoredo.rename` or `undoredo.codeAction`, an unregistered input fails closed before effects. Mixed/concatenated arrays assembled from different registered results are unregistered and reject; never choose one token or resample current state. Every resource of a legitimate returned provider batch uses its one call capture (plus discovery/resolve captures for lazy). Ordinary public WorkspaceEdit calls retain existing behavior and defined native version guards.

## Eager and lazy freshness

Eager edits carry the discovery capture through menu waiting and actual bulk admission. Lazy actions retain the original discovery capture even if no edit existed yet. Immediately before selected resolution, capture again after source setup. Both captures remain attached to the resolved WorkspaceEdit; neither replaces the other.

Validate initiating identity from discovery before real lazy resolve and again at admission. Actual affected resources are unknown until resolution, so admission checks every resulting endpoint against both discovery and resolve. A change to B between discovery and selection or during resolve rejects even when A never changed and native controller supplied `None`. Unrelated C changes remain acceptable. No all-workspace version precondition is emitted.

## Admission, path and EOL semantics

After the existing admission flush and before cloning/range staging or first upload, validate all captured affected endpoint associations. Extract canonical `resource`, `oldResource` and `newResource` paths. For every unique endpoint and every capture, compare captured versus current presence, immutable file ID, version, path, encoding, EOL, EOL revision and BOM metadata. Validate initiating binding/native identity too. Any local pending record touching a guarded existing endpoint is stale even before authoritative acknowledgement.

Text endpoints must still name the captured existing file. Create/rename destination absence must remain absent. Deletion/recreation under one URI, or rename away/back with changed version/identity, rejects. Existing ordered supported batch semantics remain: create-then-text, rename-then-text and delete/create are checked against the initial endpoint associations, then staged by the existing adapter. Do not expand overwrite/copy/recursive/ignore support. Explicit native `versionId` checks remain; an unbound target can still be protected by source identity/version without a native model.

Derive semantic preconditions only for actually affected existing file IDs and use compute-time captured versions. Do not derive freshness from post-provider current files. Discovery and resolve must agree for each affected endpoint. Retain explicit formatter `expectedVersions`; validate these before effects without weakening native model checks. No full-workspace precondition blocks unrelated edits.

Revalidate guard context, relevant local pending and native version IDs after asynchronous contents waits, before each upload, and immediately before semantic enqueue. Server CAS/path validation closes a peer race after the final synchronous check. A result already stale before first upload/append has zero source effects. If a peer changes during an in-flight upload, later validation prevents append; do not claim an already-started blob transfer can be undone.

Standalone EOL keeps `FileHistory.changeEol`. Add an optional internal freshness callback to `changeEol` and a final optional callback parameter to `session.setEol`. Call it after each nested flush, immediately before building/enqueueing the guarded EOL intent. This carries compute-time identity/version/EOL checks through the history route; current values are only used after equality is established. Ordinary history/commands omit the callback. No source wire change or history replacement.

## Rejection visibility and accompanying commands

RenameController already shows native errors for compute and bulk rejection. CodeActionController has only a `finally`, so it does not establish visible rejection. In the already touched native `applyCodeAction`, catch/rethrow private canonical guard setup/resolve and bulk-admission failures, sending `asMessage(error)` through its existing `INotificationService.error`. Both error scopes are before `action.command`; a rejected edit must never run its accompanying command. Keep ordinary provider handling unchanged. Component tests verify the notification and command boundary; Q establishes genuine UI behavior.

## Bounded files and checks

Source: new `provider-edits.js`; `bulk.js`, `model.js`, `frontend-module.js`, `history.js`, `session.js`. Maintained patches: `generate.mjs`, `manifest.json`, `NOTICE.md`, adding only the three native paths listed above and retaining all existing postimages. Tests: focused provider-freshness component suite and necessary existing fixture forwarding adjustments. No board edits or dependency changes.

Apply the generated manifest only in a private package/source test copy while independent review uses the stable shared `apps/theia/node_modules`. Verify all before/after digests. Tests use exact patched native functions/classes, controlled provider/model/transport inputs, real ResourceEdit conversion, adapter and Yjs; they are component evidence, not live provider/durability claims.

Required behavior checks: unchanged initiator/changed second consumer rejects; fresh retry commits one intended semantic submission; unrelated peer accepted; own pending flush/ack; publication Map replacement/setup failure; canceled discovery cleanup; eager waiting; lazy change before and during resolve with `None`; original provider/candidate identity and inherited interface fields; accompanying command halted and visible error; reused results/actions/arrays cannot refresh held guard; lost/mixed conversion context fails closed; structural destination and remove/recreate identity; delayed contents rejection before upload; standalone EOL nested-flush guard; existing formatter/public EOL/public version/history/publication/source suite.

Required mutants: remove compute capture; omit second affected file; overwrite freshness for shared identity; omit lazy discovery capture; swallow lazy guard; drop conversion transfer. Each must fail a behavioral assertion. Independent V/Q review and genuine integrated R01 rejected-old-result/fresh-retry evidence remain gates after exact source candidate. Builder cannot approve its own change.
