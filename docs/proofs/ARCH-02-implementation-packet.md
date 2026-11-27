# ARCH-02 bounded implementation packet — source-inspection proposal

Status: design only, 2026-11-27. Do not begin this packet until ARCH-01 is independently accepted and the contract amendment below is accepted. No runtime result is claimed. Keep ARCH-03 crash/checkpoint qualification and live provider gates separate.

## 1. Contract prerequisite

Create a distinct packages/contracts/src/source-v2.ts module and a versioned source-v2 protocol/architecture amendment. Preserve the frozen v1 module, tests and history unchanged. Reuse v1 identity brands, Scope, AuthorizedContext and SavedAcknowledgment; do not revise unrelated provider/runtime contracts. SourceTransactionV2 and wire snapshot/commit envelopes declare schemaVersion:2. Retain the accepted source identity, durable-first, idempotency-before-stale-check and one-logical-Y.Doc-per-workspace rules. Browser replicas are instances of that logical document; a committed provider mirror and an optimistic editor replica do not introduce a second authority.

### Required EOL amendment

Use logical LF newlines inside each file-ID-keyed Y.Text. Store authoritative file format metadata separately in the workspace manifest. Do not bind raw CRLF offsets directly to LF Y.Text.

```ts
type TextEol = 'lf' | 'crlf';
type SourceCreateBaseV2 = Omit<Extract<SourceOperation, {kind:'create'}>, 'encoding'>;
type SourceOperationV2 = Exclude<SourceOperation, {kind:'create'}>
  | (SourceCreateBaseV2 & {encoding:'utf8'; eol:TextEol})
  | (SourceCreateBaseV2 & {encoding:'binary'; eol?:never})
  | {kind:'set_eol'; fileId:FileId; expectedVersion:FileVersion;
     expectedEolRevision:SourceRevisionId; eol:TextEol};
type ExactFilePreconditionV2 = {fileId:FileId; expectedVersion:FileVersion};
type SourceTransactionV2 = Omit<SourceTransaction, 'operations'> & {
  schemaVersion:2;
  operations:readonly [SourceOperationV2, ...SourceOperationV2[]];
  preconditions?:readonly ExactFilePreconditionV2[];
};
type ManifestFileV2 = Omit<ManifestFile, 'encoding'> & (
  {encoding:'utf8'; eol:TextEol; eolRevision:SourceRevisionId; utf8Bom:boolean}
  | {encoding:'binary'; eol?:never; eolRevision?:never; utf8Bom?:never}
);
```

The logical document schema is versioned: a server-owned manifest map keyed by stable FileId, retained tombstones, and one named Y.Text per FileId. Manifest records carry path/encoding/format/version/hash metadata. Ordinary client edit updates may mutate only already-admitted declared Y.Text values; no new named types, manifest records, tombstones or format fields.

Create validates uploaded bytes against declared encoding/EOL, imports logical LF text without a leading UTF-8 BOM, derives utf8Bom from the actual uploaded bytes, and sets eolRevision to the creation commit. utf8Bom is server-derived immutable format metadata in this packet; create callers do not choose it independently of their blob. Files with no newline default to LF unless create explicitly declares CRLF. A successful set_eol validates membership, file identity, UTF-8 encoding, current file version and EOL revision against pre-transaction state. It updates metadata only; it never replaces the Y.Text. It increments the file version once per committed transaction and sets eolRevision to that commit, including an explicit same-value format command. Ordinary text edits cannot change format metadata.

Render blobs, projection and checkpoints from logical text plus committed EOL, prefixing the UTF-8 BOM exactly once when utf8Bom is true. The editor model has no BOM in its logical text; initial loading may use the ordinary Monaco BOM representation, but the binding reads value without a BOM and the projector uses authoritative metadata. UTF-8 encoding and hashing apply to rendered bytes, not logical LF bytes. A text-only CRDT delta cannot record the global format policy for concurrent/newly inserted newlines. The stock binding also cannot faithfully deliver conversion: Monaco emits a whole-document change for setEOL and normalizes incoming inserted newlines to its current EOL. An isolated conversion may appear correct while peers disagree or later offsets diverge. This is a binding/schema incompatibility, not proof that text-based conversion is impossible in all architectures.

Concurrency outcomes are explicit. If peer typing commits before a version-checked conversion, stale_source rejects the conversion. If conversion commits first, an already-issued ordinary LF text delta may merge afterward and is rendered using the new EOL. There is no byte-level CRLF/LF mixing from those operations. Concurrent conversions are serialized; stale versions reject. Replay includes metadata and text in the same commit update.

EOL undo is an explicit inverse set_eol, outside Y.UndoManager's text scope. It uses a freshly read current file version and the entry's current guarded EOL revision, initially the original local conversion's revision. After an exact local inverse/redo receipt commits, advance an adjacent eligible undo/redo guard only through proved local lineage restoration; never copy the current head merely because its EOL value matches. A foreign EOL operation, including the same user in another tab or same-value/ABA changes, breaks that lineage. Follow the complete history rules and examples in [source protocol v2](../source-protocol-v2.md). Thus peer text survives, successive local undo/redo works, and intervening peer format intent remains guarded. Failure preserves guards and history position. Rename preserves format metadata and file identity; deletion blocks later EOL commands.

The editable-text envelope is valid UTF-8 with uniform LF or CRLF, with or without a leading UTF-8 BOM. Empty and no-newline text uses the declared create eol; import defaults to LF. Preserve a leading BOM via utf8Bom, including BOM-only files. Reject attempts to add/remove BOM through ordinary text/encoding commands in this packet; no hidden metadata change is allowed. Mixed LF/CRLF or lone-CR inputs cannot be represented losslessly by one eol scalar: retain their original bytes as explicitly unsupported read-only/opaque blobs (encoding:'binary') and show that classification; if the caller insists on UTF-8 editable admission, return invalid_source_update before creating that record. Never normalize those inputs silently. Record this bounded editing envelope; import byte retention is still exact.

### Other transport/error additions

The frozen CollaborativeSource currently exposes only append/checkpoint. Add the following V2 source transport interfaces in the new module; do not invent independent client/backend variants:

```ts
interface SourceSubmissionV2 { // untrusted browser request
  schemaVersion:2; scope:Scope; operationId:OperationId;
  operations:SourceTransactionV2['operations'];
  preconditions?:readonly ExactFilePreconditionV2[];
}
interface SourceSnapshotV2 {
  schemaVersion:2; scope:Scope; revision:SourceRevision;
  update:Uint8Array; files:readonly ManifestFileV2[];
}
interface SourceCommitV2 {
  schemaVersion:2; receipt:SavedAcknowledgment; update:Uint8Array;
  files:readonly ManifestFileV2[]; // full manifest for this bounded proof
}
type CheckpointV2 = Omit<Checkpoint, 'files'> & {
  schemaVersion:2; files:readonly ManifestFileV2[];
};
interface SourceCommitPageV2 {
  schemaVersion:2; scope:Scope; afterSequence:number; throughSequence:number;
  commits:readonly SourceCommitV2[];
}
interface ProjectionAcknowledgmentV2 {
  schemaVersion:2; scope:Scope; revision:SourceRevision;
  manifestHash:Sha256; state:'projected';
}
interface ProjectionStatusV2 {
  schemaVersion:2; scope:Scope; sourceRevision:SourceRevision;
  acknowledgment:ProjectionAcknowledgmentV2 | null;
  state:'pending' | 'ready' | 'failed';
}
```

SourceSubmissionV2 carries schemaVersion:2 and omits trusted writerEpoch and caller-supplied requestHash. The server authenticates, resolves scope, chooses its current fence and computes the canonical logical hash before calling the accepted append boundary. Binary update transport uses one declared base64 encoding and decodes to the existing Uint8Array type; this is serialization, not a contract substitute. A separately uploaded immutable blob is content-addressed and authorized before create uses it.

BoundaryErrorCodeV2 extends the frozen source error vocabulary with stale_source, invalid_source_update and storage_unavailable; ResultV2 wraps it. Stale_source covers existing-file and EOL-revision precondition conflicts; invalid_source_update covers schema, encoding, CRDT dependency and forbidden metadata failures; storage_unavailable returns no saved receipt. Do not relabel a stale file as stale_writer or stale_review. Scope/auth failures retain their existing semantics.

Add optional transaction preconditions to SourceTransactionV2 itself and its logical request hash, not only the HTTP DTO. Semantic WorkspaceEdits supply an exact expectedVersion for every affected existing file; ordinary typing omits preconditions and remains freely mergeable. Check every supplied precondition against the pre-transaction manifest under the authority lock; one failure rejects the entire transaction. Structural-operation expectedVersion checks remain in force. Reject duplicate precondition file IDs and cross-scope references. The present v1 types cannot express that condition. Do not synthesize no-op mode changes to smuggle version checks.

The V2 service exposes snapshot(context,scope), append(context,SourceTransactionV2), commitsAfter(context,{scope,afterSequence}), subscribeCommits(context,scope), projectionStatus(context,scope), and the future checkpoint(context,request) returning CheckpointV2. Checkpoint creation/recovery remains ARCH-03; the V2 format must retain EOL/BOM metadata now so an empty/no-newline file does not lose its format policy on restore. CommitsAfter is a durable ordered page with an explicit throughSequence; a subscription is only a wakeup/live delivery convenience and can be repaired through commitsAfter. Snapshot and commit responses carry schemaVersion:2 and reject unsupported versions. The service validates projector acknowledgments against the exact committed revision/manifest, accepts duplicate identical acknowledgments, and never treats projection completion as source durability. Projector acknowledgment submission is internal/authenticated; browsers only read status.

## 2. Ownership and build order

F owns the source service, PostgreSQL migrations/repository, immutable blob storage, committed log/outbox, read-only Hocuspocus publication, and filesystem projector. I owns the Theia extension, frontend source-session client, model/resource/save/undo/EOL/bulk adapters, backend provider denial wrapper, canonical file-event handling and real IDE proof instrumentation. Root owns the shared protocol/amendment and integrated runner/evidence policy. Only I changes the reused Theia application package/module registration; only F changes service migrations and projection. Agree the shared transport packet before parallel edits.

F may implement and verify its real PostgreSQL/source boundary while I implements its adapter against the shared types, but adapter qualification waits for the real service. No fake collaboration server or permissive writable source volume may count as acceptance. Both use the accepted Theia 1.77.0/editor-core 1.108.201, Hocuspocus 4.9.0, Yjs 13.6.33, y-protocols 1.0.7, and curated TypeScript extension inventory. The follow-up [dependency inventory](../../delivery/evidence/source-feasibility/arch02-dependencies.json) pins PostgreSQL 18.7-bookworm for linux/amd64 by immutable digest, pg 8.23.1, @types/pg 8.23.1 and @types/node 24.19.4. See [dependency notes](ARCH-02-dependencies.md), including the PostgreSQL 18 volume path. Metadata/archive verification is not runtime acceptance.

## 3. F: authoritative data path

Expose workspace-scoped snapshot, append, commits-after-sequence, blob upload/read and projection-status routes beneath /api/v1/workspaces/:workspaceId/source. The proof uses two distinct authenticated seeded users and one shared workspace, with a second workspace for denied-cross-scope controls. User identity is server-resolved; request body scope is never authorization.

For append: authorize and hash; return an existing authorized identical committed receipt before stale checks; serialize per workspace; clone the committed Y.Doc; apply/validate the complete operation list; check fence and preconditions; in one PostgreSQL transaction persist ordered update, manifest/versions, operation receipt and outbox; commit; then apply/publish. Duplicate deliveries are harmless. Never install a candidate into the live Hocuspocus document before commit. On load rebuild from durable state, not projection.

Candidate validation checks the complete schema, affected file IDs, forbidden manifest changes in edit updates, tombstones, path occupancy, encoding/EOL and structural ordering. Yjs 13.6.33 can retain unresolved structs/deletions in doc.store.pendingStructs/pendingDs. Reject a candidate with unresolved dependencies rather than admitting latent unauthorized effects; legitimate client updates are submitted sequentially with stable operation IDs. Pin and test this dependency inspection since it uses a low-level Yjs structure.

Hocuspocus remains read-only to clients for both Update and mutating SyncStep2. Restrict server-local DirectConnection/document mutation to the committed publisher. The provider's raw sync populates only a committed mirror. Publish SourceCommit notifications from the durable outbox; the ordered application stream is the only committed-update path into the optimistic editor replica. Never interpret Hocuspocus synced as SavedAcknowledgment.

The projector is the sole writer of the canonical projection volume. Mount it read-only in Theia/backend/plugin/shell processes. Do not share projector credentials or a writable alias into those processes. Stage each projection update and publish its completed revision/hash only after all required file writes/renames/deletes have finished. Projection can lag; it is not a multi-file atomic authority or a proved language-server snapshot. Tests wait for a matching projection acknowledgment revision before final filesystem/closed-file language assertions. Full crash windows remain ARCH-03.

## 4. I: exact Theia seams and behavior

### DI and model/resource lifecycle

MonacoEditorModelFactory is a contributed symbol with scheme:string and createModel(resource:Resource):MaybePromise<MonacoEditorModel> (monaco-text-model-service.ts:33–40,147–149). Register one file factory, delegating noncanonical resources. Resource.readContents supplies rendered content with its preserved initial BOM; the binding compares getValue with LF and without BOM against logical Y.Text, while the projector alone renders authoritative BOM/EOL bytes. Theia already binds its contribution provider (monaco-frontend-module.ts:137). Do not register a second file filesystem provider.

For canonical files, await SourceWorkspaceSession bootstrap before constructing the model. Wrap the supplied resource with a collaborative Resource whose readContents comes from the authoritative snapshot/replica, whose version identifies the committed file revision, and whose logical readOnly reflects membership, not the read-only OS mount. The base model constructor immediately starts readContents (monaco-editor-model.ts:103–121), so prepare dependencies before super; do not depend on later-initialized subclass fields during that call. Load the existing Theia model, then attach the adapted binding before exposing it to the plugin model service. Reuse the one @theia/monaco-editor-core registry. The adapted y-monaco import and offset/EOL mapping are audited vendor changes, not an extra standalone Monaco runtime.

Override canonical doSync to reconcile committed authority state, never reread projected bytes into the model. Override doSave and save error handling so failures remain visible: the stock run helper catches/logs errors (397–406). Save runs permitted participants, forms a barrier over already-issued local operations and resulting formatter edits, and awaits their durable receipts. New local edits after the barrier leave the model dirty. Remote commits never make a local pending edit clean. Revert/snapshot/encoding changes that would replace source must be explicitly rejected or translated into source operations; they must not fall through to stock whole-resource save/reload.

Rebind MonacoEditorProvider to a subclass overriding runSaveParticipants for canonical models. Use the supported TypeScript formatter path with its existing stale-model cancellation. On failure/cancellation do not invoke applySnapshot/setValue. Report the failure and preserve actual current text/history. Arbitrary save participants are outside the initial supported envelope; the stock pipeline has no proof that an arbitrary participant's side effects can be rolled back.

### Typing, EOL and undo

Each editor change maps Monaco line/column ranges against the pre-event logical LF text, normalizes inserted newlines to LF, and emits one local-origin Yjs transaction with reverse-sorted edits. Do not use raw CRLF rangeOffset as a Y.Text offset. Relative selections also use logical offsets. Applying committed changes maps logical positions back to Monaco positions and never creates local edit submissions. Collect changes from a SourceCommit, update the affected models and EOL under that explicit synchronous commit context, then release buffered plugin/public model notifications after all affected models have their committed state. Do not publish independent per-file fragments or introduce an ambient asynchronous current transaction.

Intercept the standard Change EOL command through the existing MonacoEditorCommandHandlers.setEol seam (monaco-command.ts:265–289); submit set_eol instead of calling pushEOL optimistically. Standalone bulk EOL edits translate into the same structural command. In this bounded proof, a WorkspaceEdit combining EOL with text or structural changes is visibly rejected before blob admission or source mutation; it is never split into separately committed actions. CID-202 must qualify compound semantic history or retain this explicit limitation in its reviewed support matrix. An extension TextEditor.edit({setEndOfLine}) must be routed at its adapter boundary or explicitly rejected; it must not bypass into a full-document Yjs replacement. Accepted EOL metadata changes call model.setEOL under a suppressed model-to-Yjs listener and preserve selections using relative positions.

Use a focused-file ordered local intent history keyed by stable FileId, with one dispatcher combining text and EOL actions. Use per-file Y.UndoManager text scope (or an equivalent proved grouping), explicit tracked local origins, and no remote/metadata capture. A workspace-wide text stack must not let Ctrl+Z in A undo a later independent edit in B. Stop capture around semantic and EOL operations. Multi-file semantic undo is visibly unsupported in this bounded proof: insert an explicit history barrier so undo cannot silently skip the operation or undo half a refactor. A rejected undo does not consume the entry as successful. Rename preserves identity/history. Intercept actual Monaco UndoCommand/RedoCommand via exported MultiCommand.addImplementation at priority 20000 (native editor priority is 10000), only for canonical focused editor text; these also serve default:undo/default:redo. A canonical rejection still returns handled so native ITextModel.undo cannot run as fallback. Merely overriding MonacoEditorModel.undo is insufficient. Delegate noncanonical editors and input/textarea contexts unchanged. Feed text undo/redo deltas through the same source queue; EOL history uses the guarded inverse protocol above.

### Bulk and structural operations

Rebind MonacoWorkspace.applyBulkEdit (public, ResourceEdit[], IBulkEditOptions -> Promise<IBulkEditResult>). Also adapt MonacoBulkEditService.apply for canonical batches BEFORE its private preview-handler branch: reject unsupported showPreview/needsConfirmation paths there, because the stock branch can return isApplied:true without reaching MonacoWorkspace. Delegate noncanonical batches to the stock router. For canonical edits stage the entire operation, validate every resource/scope/model version, normalize supported text/structural edits, upload new blobs and submit one SourceTransaction. Reject mixed canonical/noncanonical/workspace batches, unsupported snippet/notebook/binary transformations and unsupported preview paths before any side effect. Never run stock performFileEdits then attempt rollback. Collapse create-plus-text-edit of a new file into a create of its final blob: client CRDT updates cannot refer to server-created initial text structs it has never received.

Rebind FileService for canonical create/move/delete entry points so it routes commands directly to authority and bypasses all stock file-operation participants. Its participant hook lacks correlation and immediately applies callback WorkspaceEdits; disable these at every canonical structural entry point, including operations reached from bulk edits. Reject copy until explicitly adapted. Delegate noncanonical paths unchanged.

Handle accepted rename using stable file ID: update manifest/path mapping, reopen/rebind the Theia URI as necessary, restore only view and Yjs-relative selection, and keep the same Y.Text/undo identity. Avoid FileSystemFrontendContribution's dirty snapshot/soft-revert/applySnapshot path (filesystem-frontend-contribution.ts:272–335). Filter canonical projected filesystem events out of its normal editor-update path and emit logical file/tree events only from accepted source commits. A tombstoned open file becomes visibly unavailable/read-only; retained local pending text is a draft, not a recreated file.

Backend FileSystemProvider is currently bound to DiskFileSystemProvider (filesystem-backend-module.ts:55–58). I wraps/rebinds it to reject canonical writeFile, updateFile, open-for-write/write, rename, copy, mkdir, delete and trash entry points with a visible unsupported-writer error; supported operations arrive through the frontend authority client. Delegate reads and noncanonical paths, with OS read-only projection as the independent boundary. Intercept direct HTTP upload before its Node fs.move destination step; use staging or reject canonical destinations.

### Bootstrap/reconnect

Register and buffer commit notifications before requesting a consistent SourceSnapshot at revision R. Load the replica, discard buffered commits <=R, replay missing sequences from durable commits-after, and only enable editing after a contiguous sequence. Provider raw sync is not a second editor-publication path. Deduplicate updates and receipts by operation ID/revision; persist the nonauthoritative pending queue with original update bytes/IDs in browser storage. On reconnect authenticate again, reconcile committed receipts, then resend valid pending operations sequentially. Rejected/deleted/revoked work is retained as an explicit unsaved draft with exportable rendered contents and an operation log. Record local pending-operation dependencies. If an update is rejected, quarantine all later pending updates that were constructed from the rejected state (conservatively all subsequent unacknowledged operations in that replica); do not blindly submit/reapply their CRDT bytes, because they may depend on missing structs or rejected changes. Reconstruct a clean replica from a committed snapshot and only independently valid operations. Converting the retained draft into new source work is an explicit review/rebase step with newly generated deltas and new operation IDs. Never invert arbitrary CRDT updates into the authority or silently label a draft saved.

### Canonical document publication and save bridge

Frontend model buffering alone is insufficient. Theia 1.77 `DocumentsMainImpl.onModelAdded` subscribes directly to `textEditorModel.onDidChangeContent` (`plugin-ext/src/main/browser/documents-main.ts:156–176`); `DocumentsExtImpl.$acceptModelChanged` installs one document and immediately fires its plugin callback (`plugin/documents.ts:184–204`). `main-context.ts:111` and `plugin-context.ts:340` directly construct these objects. An application DI rebind cannot replace both, and there is no existing public batch hook to claim.

I owns a narrow maintained `@theia/plugin-ext@1.77.0` patch under `packages/theia-source/patches`, an internal batch DTO and publication coordinator, app registration/build wiring, and the real adapter fixtures under `proofs/source-collaboration`. Every patch has pinned preimage/postimage hashes and fails the install/build check on a mismatch; retain upstream licenses. `SourceCommitV2` remains the authoritative batch. This bridge only publishes local presentation replicas.

Extend the existing document RPC with one batch method and a default pass-through coordinator wired at the main-context construction seam. Canonical behavior comes from our extension. The plugin receiver validates all document identities/versions before synchronously installing all text, EOL, dirty and relevant add/remove state, then releases normal per-document callbacks. Refactor `EditorsAndDocumentsExtImpl.acceptEditorsAndDocumentsDelta` into install/notify phases; its current lifecycle installation immediately fires events (`plugin/editors-and-documents.ts:52–160`). No asynchronous gap is allowed inside batch installation. Unknown or invalid batches fault the source session and request resnapshot; they cannot report partial success. Delegate noncanonical behavior unchanged.

Native frontend listeners need a separate pin-bound seam. `@theia/monaco-editor-core@1.108.201` keeps `TextModel._eventEmitter` private, exposes its `slowEvent` through `onDidChangeContent`, and has private `beginDeferredEmit/endDeferredEmit` methods. Add a narrowly maintained patch exposing guarded synchronous content-event deferral. Begin deferral on every affected model, install all prepared buffers/EOL/source-aware dirty state, then release. Do not monkey-patch listener registrations or assume wrapper events cover native listeners. Preflight and prepare before entering the synchronous section. Structural URI/model lifecycle events join the coordinator; an unsafe lifecycle seam leaves that scenario failing, even if text batching works.

Save needs the same bridge: `DocumentsExtImpl.$acceptModelSaved` unconditionally clears plugin dirty state (`plugin/documents.ts:89–98`), although `MonacoEditorModel.doSave` may emit a completed older barrier while a newer edit remains dirty (`monaco-editor-model.ts:577–585`). Canonical save publication carries barrier completion and the actual current dirty state; bypass the stock unconditional-clear RPC. Capture the pending-operation watermark after the supported formatter completes, await those exact durable receipts, and retain newer pending work as dirty. Projection completion is not part of source durability. Also filter canonical calls through `DocumentsMainImpl`'s independent `onModelWillSave` subscription (`documents-main.ts:108–135`); overriding `runSaveParticipants` alone does not suppress arbitrary plugin save hooks.

Additional negative controls are mandatory: a native listener on the first changed model synchronously reads both models' text/EOL/dirty state; a proof extension's first `onDidChangeTextDocument` callback synchronously reads both plugin mirrors; and an older delayed save completes after a newer edit while both browser and plugin remain dirty. The respective stock immediate-event, per-file-RPC and unconditional-clean paths must fail these assertions. Include create/rename/delete lifecycle callbacks in the multi-file atomicity oracle. These are implementation/proof obligations, not completed patches or runtime evidence.

## 5. Writer envelope and acceptance

Supported: ordinary typing/paste, logical-LF Unicode edits displayed as LF or CRLF, the curated formatter, scoped local text undo/redo, explicit EOL conversion/guarded EOL undo, plain create/rename/delete, and bounded multi-file WorkspaceEdits through the atomic adapter. Theia extension/Node APIs are tested against their actual path; APIs not yet adapted fail visibly.

Rejected: canonical workspace.fs.writeFile and arbitrary Node/shell/Git/task writes; direct upload overwrite; automatic onWillCreate/Rename/Delete participants; copy; unsupported notebook/snippet/encoding/revert/snapshot operations; mixed-source-scope batches; direct Hocuspocus client mutations. Preserve supported UTF-8 BOM metadata and import unsupported mixed/lone-CR files as explicitly read-only/opaque blobs without changing bytes. No general extension compatibility claim.

Minimal real sequence, with two independent browser sessions and actual formatter/TypeScript extension:

1. Bootstrap both clients; assert the same stable file IDs, one runtime/model registry and equal source/projected hashes.
2. Interleave distinct Unicode edits in a LF file and a CRLF file; save; verify peer-preserving convergence and receipt-backed dirty status.
3. Delay a real formatting response while the peer edits. Preserve the peer's text, verify cancellation/rejection, then successfully format/save after stabilization. Exercise formatter failure without full replacement.
4. Run a two-file symbol refactor, then a deliberately failing structural+text batch. The latter produces no authoritative subset. Exercise create, open-editor rename, collision and delete-versus-edit.
5. Convert LF to CRLF while a peer types (both commit orders), reverse conversion, reconnect, and compare rendered bytes/hashes; include empty, no-newline, BOM-only and BOM-plus-CRLF files. Mixed/lone-CR admission must retain exact bytes and visibly disallow unsupported editing. Undo a local text edit after remote text; undo EOL after peer text; reject EOL undo after a peer EOL operation.
6. Attempt real plugin writeFile, Node fs, upload and terminal writes. Each fails visibly and authority/projection are unchanged. Attempt mutating Update and SyncStep2 with a read-only Hocuspocus client.
7. Disconnect one client with a pending edit; reconnect with the same operation ID; prove one committed effect and accurate pending/saved status. Temporarily deny source storage and prove no saved acknowledgment.
8. Run independent negative controls: whole-file overwrite, stock partial bulk path, wrong CRLF offset mapping, global undo, premature saved acknowledgment and a deliberately writable canonical mount. Each must break its named behavioral assertion. Retain exact revisions/images/commands, logs, source/manifest hashes, receipts and independent reviewer/verifier records.

These observations qualify only ARCH-02's local writer envelope. Crash durability, checkpoint publication, fencing takeover and live execution/provider gates stay pending until their own proofs.
