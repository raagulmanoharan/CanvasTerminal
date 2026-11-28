# Collaborative source feasibility: inspected extension points

Investigation date: 2026-11-27. Author: source-feasibility agent; retained by lead.

This is a source inspection, not an implementation or passing architecture proof. ARCH-02 remains dependent on accepted ARCH-01. No live provider, sandbox, durability, security, or recovery acceptance is supplied by this document.

The inspected scaffold is feasible enough to proceed with the planned proof. Reusing Theia, Yjs, and Hocuspocus still requires explicit adapters for source authority; their default behavior does not establish the accepted source contract. The primary early risks are whole-model replacement, partial bulk edits, unversioned writers, runtime identity, and treating transport synchronization as durable save.

## Inspected versions and provenance

The source inventory and SHA-512 package integrities are retained in [source-inspection.json](../../delivery/evidence/source-feasibility/source-inspection.json). Theia packages are **1.77.0**, editor-core **1.108.201**, Hocuspocus server/provider **4.9.0**, and y-monaco **0.1.6**. These numbers describe different components and are not assumed to be interchangeable.

Published Theia packages identify commit `9c6d81590b559ee8a78a7808203674f3127411f1`; release tag 1.77.0 resolves to `17288a24d401a0ff8d72c11be75c39f1651d3320`. Comparing both directions finds changelog, README, and package-version differences, with no `.ts` or `.js` implementation changes in the returned file lists. The inspected editor-model file is byte-identical in the package and both revisions. Both identities are retained rather than silently substituting the release tag for the published source. Hocuspocus packages identify `1293c71cd7d06567662cd8ea5bf75d20c09a8a8e`.

Source links below pin the published revision. Line references describe this inspected version only.

## Existing capabilities and required adapters

| Boundary | Observed source behavior | Required proof implementation |
| --- | --- | --- |
| Existing editor model | [MonacoTextModelService](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/monaco/src/browser/monaco-text-model-service.ts#L33) selects a model factory by URI scheme. | Supply one `file` model factory that delegates ordinary paths and creates collaborative models for canonical paths. Bind the existing Theia model; prove a single Monaco model/service registry. |
| Projection reload | [MonacoEditorModel.doSync](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/monaco/src/browser/monaco-editor-model.ts#L418) reads a resource and updates the whole model. | Canonical models receive committed collaborative changes. Projection watcher events cannot overwrite their content. |
| Saved status | [doSave](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/monaco/src/browser/monaco-editor-model.ts#L553) awaits resource save before marking the editor clean. | Connect this boundary to the source authority's durable receipt. Filesystem write completion and transport `synced` do not qualify. |
| Save participants | [runSaveParticipants](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/monaco/src/browser/monaco-editor-provider.ts#L518) applies a snapshot after failure/cancellation. `applySnapshot` calls `setValue`. | Avoid full-model replacement during ordinary collaborative save. Preserve current formatter cancellation protections and local undo history. |
| Bulk edits | [MonacoWorkspace.applyBulkEdit](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/monaco/src/browser/monaco-workspace.ts#L236) performs structural operations before concurrent per-file text operations, without atomic rollback. | Stage and authorize the complete WorkspaceEdit as one SourceTransaction. Intercepting each individual write does not make the operation atomic. |
| Structural participants | [FileService.move](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/filesystem/src/browser/file-service.ts#L1105), create, delete and copy run participants before the operation; [plugin will-events](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/plugin-ext/src/plugin/file-system-event-service-ext-impl.ts#L254) apply participant edits immediately. Stock WorkspaceEdit structural operations use these same methods. | Aggregate participant edits and the structural operation with an explicit correlation identity. The current participant hook has no correlation token; FileService creates its event correlation ID afterward. This is a missing aggregation seam. Never use a process-global “current transaction” under concurrent callbacks. |
| Plugin filesystem writes | [FileSystemMainImpl.$writeFile](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/plugin-ext/src/main/browser/file-system-main-impl.ts#L116) provides a whole blob without an expected source version. | Initially reject canonical `workspace.fs.writeFile` visibly as an unsupported writer. Model edits and the adapted WorkspaceEdit path remain supported. |
| Backend bypasses | [NodeFileUploadService](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/filesystem/src/node/upload/node-file-upload-service.ts#L70) calls filesystem move/overwrite directly. | Mount canonical projection read-only in Theia, plugin hosts, tasks, and shells; only a separate projector can write it. Imports use staging. Browser interception alone is insufficient. |
| File provider | The remote contribution registers `file`; [registerProvider](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/filesystem/src/browser/file-service.ts#L372) rejects duplicates. | Wrap or rebind the existing provider. Do not register a second provider for the same scheme. |
| Monaco binding identity | Published y-monaco imports standalone `monaco-editor`; Theia uses `@theia/monaco-editor-core`. | Audit a small import adaptation against Theia's existing runtime and test identity. Installing a second Monaco package is not a compatibility proof. |
| EOL and local undo | Editor-core `setEOL` emits a whole-document change; y-monaco translates changes to delete/insert. Receivers normalize inserted newlines to their current EOL. y-monaco does not itself add Y.UndoManager. | Synchronize EOL metadata/conversion explicitly and integrate undo scoped to the local origin. CRLF typing alone does not establish conversion or local-only undo. |

**Precision about formatter failure:** `createSnapshot` reads the current model lazily. This inspection does **not** establish that formatter cancellation restores stale text. It does establish that `setValue` clears history/decorations and emits a full replacement. Editor-core already checks model/editor-state cancellation before applying document formatting; preserve and test that behavior with a delayed formatter and a peer edit.

Theia's built-in collaboration package is useful reference code. Its [model update path](https://github.com/eclipse-theia/theia/blob/9c6d81590b559ee8a78a7808203674f3127411f1/packages/collaboration/src/browser/collaboration-instance.ts#L691) uses path-keyed text and debounced whole-model resynchronization. It is not the accepted stable file-ID/tombstone authority without adaptation.

## Transport decision for the proof

Hocuspocus has a usable pre-apply seam: [MessageReceiver.beforeSync](https://github.com/ueberdosis/hocuspocus/blob/1293c71cd7d06567662cd8ea5bf75d20c09a8a8e/packages/server/src/MessageReceiver.ts#L318) is awaited before both SyncStep2 and Update application. It would be incorrect to claim that no pre-apply hook exists.

However, [Connection.processMessages](https://github.com/ueberdosis/hocuspocus/blob/1293c71cd7d06567662cd8ea5bf75d20c09a8a8e/packages/server/src/Connection.ts#L244) serializes one connection, not a workspace. [Document.handleUpdate](https://github.com/ueberdosis/hocuspocus/blob/1293c71cd7d06567662cd8ea5bf75d20c09a8a8e/packages/server/src/Document.ts#L392) broadcasts independently of storage completion. The provider automatically forwards local document changes; stock frames do not contain our operation identity, declared affected files, or ordered structural commands. A provider can become `synced` after receiving SyncStep2.

For ARCH-02, use the accepted explicit SourceTransaction authority interface for writes. Reuse Hocuspocus as a **read-only feed of committed state and presence**:

1. Keep the provider attached to a committed mirror, separate from the optimistic editor replica. Pending editor changes cannot leak through the provider as a second write path.
2. Authenticate every connection, authorize its workspace, and enforce read-only source updates on network connections. Presence remains a separately limited capability. These checks do not cover server-local `DirectConnection.transact`, which directly mutates a document. Permit that capability only to the publisher of already-committed updates; ordinary request handlers cannot use it as a persistence bypass.
3. Serialize accepted source operations per workspace and fence the authority writer durably.
4. Commit the source update, manifest effects, operation result, and outbox entry in PostgreSQL before publishing committed changes.
5. Send ordered application commit notifications containing revision/sequence and update. They are the single publication path into the optimistic editor replica; provider raw-sync updates populate the committed mirror. Hocuspocus stateless messages may carry notifications; durable replay remains the outbox's responsibility. Test duplicate/reordered delivery and reconnect catch-up so the channels cannot independently drive save status or UI publication.
6. Clear pending/saved UI only from a durable receipt. On reconnect, replay commits and reconcile rejected or still-pending local operations explicitly.

The read-only handshake, committed mirror, reconciliation, publication ordering, and publisher takeover remain **unproved**. This selection narrows the proof implementation; it does not declare Hocuspocus a complete persistence service.

## Supported writer envelope and known gap

The first proof supports typing, paste, ordinary editor edits, curated TypeScript formatting, code actions and symbol refactors represented as WorkspaceEdits, explicit file create/rename/delete, and local-origin undo/redo.

Canonical raw filesystem writes, unsupported mixed notebook operations, direct shell/Git/task mutations, and unadapted upload writes must fail visibly. Execution checkouts remain the route for agents and tools that need an ordinary writable filesystem.

For the smallest honest structural proof, disable automatic file-operation participant edits at **every canonical structural entry point**, including create/delete, Navigator rename, and structural WorkspaceEdits. Copy remains unsupported until explicitly adapted. Disabling Navigator rename alone leaves other partial-effect paths open. Expose this limitation and test a plain file rename and a multi-file symbol rename separately. Automatic import updates coupled to a file rename require a subsequent correlated participant collector so all effects commit together. The inspected plugin hook forwards operation, paths, timeout and cancellation, but no transaction identity; it applies edits immediately instead of returning an inert proposal. Full aggregation therefore requires a hook/RPC adaptation. Retaining the stock partial-write behavior silently is unacceptable. Full supported-extension compatibility remains a later gate, not something this reduced writer envelope can claim.

## Runtime proof sequence and rejection criteria

After ARCH-01 is independently accepted, run two real browser clients against the same logical workspace, actual PostgreSQL and Hocuspocus, and a separate source projector. Both Theia backends see read-only canonical source. Retain the exact TypeScript extension inventory from ARCH-01.

| Scenario | Required observation |
| --- | --- |
| Model identity and normal editing | One Monaco registry and existing Theia model; both clients converge; accepted source and projection hashes agree. |
| Save failure or database outage | Pending/failed persistence is visible; no clean/saved status before durable receipt. |
| Format while peer edits | Peer edits survive; stale formatter output cancels or is rejected; no ordinary-save full replacement. |
| Formatter cancellation/failure | History, local undo, and peer state remain correct. |
| Multi-file refactor or code action | Complete operation commits atomically or no authoritative effect occurs. |
| File create/rename/delete | Stable file ID survives rename; collision and delete-versus-edit outcomes are explicit; open editors stay coherent. |
| Unicode and EOL | Emoji, combining characters, CRLF preservation, explicit LF↔CRLF conversion, close/reopen, and projection bytes remain correct. |
| Local undo after remote edit | Undo removes the actor's change and preserves the peer's change. |
| Disconnect and rejected optimistic changes | Reconnect replays committed state and reconciles pending operations without discarding or silently accepting them. |
| Unsupported writer paths | Real plugin writeFile, Node fs, upload, and terminal writes fail visibly; authoritative state and projection remain unchanged. |

Each negative control must trigger the corresponding behavioral assertion: whole-file watcher replacement, stock partial bulk edit, global undo, a second standalone Monaco binding, memory-only saved acknowledgment, and a writable canonical mount. Merely checking that an adapter exists is insufficient.

ARCH-03 retains this integration and adds a real local object store. Inject process deaths before commit, after commit before acknowledgment, after acknowledgment before projection, during projection, and before/after checkpoint publication. Recover from the source log/outbox and verify byte-identical checkpoint manifests. Test identical retry, changed-body idempotency conflict, stale writer epochs, and simultaneous takeover. No incomplete checkpoint may appear published; every acknowledged source operation must survive.

No runtime outcome in this sequence has been observed by this source review. Runtime compatibility, EOL conversion, local undo, open-editor rename, rejected-operation reconciliation, atomic participant aggregation, and crash recovery remain named proof obligations.

## Pending proof: provider computation freshness

Read-only review of the pinned native rename and code-action paths establishes cancellation tied to the initiating or queried model. It does not establish a computation-start version for every returned affected file. Selected lazy code-action resolution receives the default non-cancellable token, and canonical bulk admission otherwise samples current versions after flushing. The formatter’s separate captured-version guard does not establish the behavior of these provider routes.

This remains R-01, an unproved risk. Optional versions alone are not a reproduced defect, and provider-specific TypeScript/tsserver safeguards have not been ruled out. A genuine cross-file TypeScript rename diagnostic must preserve the actual provider result while a peer changes another affected file, then inspect rejection or the exact accepted intent and source bytes. Lazy-resolution freshness remains explicit until separately resolved. The private batch pause is observation instrumentation only. See the [retained source trace](../../delivery/evidence/provider-freshness-r01/tmp/canvas-provider-freshness-review/review.json).
