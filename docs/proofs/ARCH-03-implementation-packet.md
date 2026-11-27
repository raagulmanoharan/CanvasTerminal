# ARCH-03 implementation packet: durable source recovery and exact checkpoints

Status: **planning only, revision 2; ready for the lead's next-milestone assignment**. Baseline inspected: `a3813c53a80096cf5e3636afb21b2eb9fc6dd49d`. Source service, shared runtime, frozen contracts and the referenced source/ARCH-03 documents are unchanged at the current integrated `366910d97fc32729c9cea0b5834a3032fa5a6743`; the latter includes the separately reviewed BUG-048 adapter encoder repair. ARCH-02 remains unaccepted at preparation time. This packet authorizes no implementation, database migration, container operation, or fault run until the lead accepts ARCH-02 and assigns bounded worktrees. The source inventory and SHA-256 digests are in `sources.json` beside this file; `CHANGELOG.md` records the independent planning-review repairs, and the original packet remains as `.v1.md`. All preparation output is in `/tmp`. Before implementation, compare these scoped hashes with the finally accepted ARCH-02 commit and resolve any changed premise.

The result is a local, real PostgreSQL/process-crash proof with immutable checkpoints of exact committed revisions. It does not add execution workspaces, provider orchestration, canvas features, production identity, multi-host leadership, blob garbage collection, or host power-loss claims.

## 1. Decisions and ownership

Retain Node 24.22.1, PostgreSQL 18.7, pg 8.23.1, Yjs 13.6.33, Hocuspocus 4.9.0, the existing service, one physical Yjs constructor, the flat private CAS, and the supervised singleton projector. No ORM, job framework, object-storage emulator, new collaborative protocol, or new error vocabulary is needed. Local persistent CAS is the real object-storage boundary for this proof.

Proposed packet ownership, to be assigned by the lead after the prerequisite passes:

| Role | Bounded work | Handoff |
| --- | --- | --- |
| F | `services/source/` and `packages/source-runtime/`: checkpoint codecs, additive migration, exact revision replay, publication, startup validation, internal lifecycle/fault seams, and real component tests. | Committed candidate, exact dependency/image provenance, positive checks, retained failures. |
| L | New `proofs/source-durability/` and `scripts/proofs/source-durability*`: owned-resource orchestration, private controller/worker entrypoint, PostgreSQL wire fault proxy, independent SQL/filesystem/client ledgers, and qualification wiring. Reuse ownership/build mechanisms already proved by ARCH-02. | Reproducible positive and mutant commands with safe artifacts and cleanup. |
| I | Reuse the accepted Theia adapter and observability for the browser recovery checks. Change adapter code only if a reproduced recovery defect requires a separately bounded repair. | Browser reconnect, duplicate/gap/final-event-loss, unknown-save-state evidence. No new checkpoint UI. |
| V / Q | V independently reviews the exact integrated implementation and fault validity; Q independently runs positive cases and controls. | Acceptance or concrete failed assertions against one exact integrated revision. Builders cannot self-accept. |

The board currently lists I as ARCH-03 owner; this table is an implementation split, not a board edit or reassignment. L alone changes canonical delivery state.

### Existing behavior to reuse

- Authorization binds contexts privately to server sessions; source/blob admission serializes workspace, membership, and session locks and rechecks `clock_timestamp()` after waits. Preserve role-downgrade read access and irreversible revocation epochs.
- Source append already uses a single checked-out connection, workspace lock, post-lock idempotency lookup, `head + 1`, trusted fencing, one atomic commit/receipt/outbox transaction, and COMMIT command-tag validation. Preserve the frozen source logical hash and all existing error/retry behavior.
- CAS already writes a private temporary file, syncs it, publishes by immutable hard link, verifies EEXIST, unlinks the temporary name, and syncs the directory. Reuse this implementation for checkpoint manifests; never hard-link CAS content into writable restoration/projection directories.
- The committed publisher, read-only Hocuspocus mirror, replay pages, source cookie/Origin validation, projection byte/mode verification, and internal acknowledgment checks already exist. Their ordinary behavior remains unchanged; crash behavior is what this proof adds.
- The accepted byte/layout helpers, full live manifests per commit, retained Yjs updates/tombstones, and actual Theia source queue are the existing scaffold. Do not introduce alternate validators, DTOs, editor models, or source authority.

## 2. Minimal checkpoint interface

### HTTP and shared runtime

Add only these two source routes. The existing gateway forwards `/api/v1/` to source, so it needs an allow/deny regression, not a new routing architecture.

| Route | Input | Result and permission |
| --- | --- | --- |
| `POST /api/v1/workspaces/:workspaceId/source/checkpoints` | Exact JSON `{ schemaVersion: 2, scope, operationId, sourceRevision }`. `sourceRevision` is a named committed revision ID, never `latest`. | HTTP 200 `SourceResultV2<CheckpointV2>` for a new or identical prior publication. Requires current `edit_source` permission, including on retries. |
| `GET /api/v1/workspaces/:workspaceId/source/checkpoints/:checkpointId` | No request body or query parameters. | HTTP 200 `SourceResultV2<CheckpointV2>`. Requires current source-read permission. |

Reuse the exact proof cookie, Origin policy, bounded JSON reader, response/error envelope, workspace resolution, and membership checks. POST remains a source metadata mutation; it does **not** allocate a source sequence, change the head, publish a source outbox event, or return SavedAcknowledgment. Checkpoint creation is synchronous and bounded. There is no job, cancellation, listing, “latest checkpoint,” or user-supplied restore path in this packet. Disconnect does not cancel a committed publication.

Add browser-safe shared-runtime exports:

- `CheckpointSubmissionV2 = Omit<CheckpointRequestV2, 'requestHash'> & { readonly requestHash?: never; readonly writerEpoch?: never }`, importing the frozen trusted request type rather than duplicating its fields.
- `decodeCheckpointSubmission(unknown): CheckpointSubmissionV2` and `encodeCheckpointSubmission(CheckpointSubmissionV2): CheckpointSubmissionV2` (there are no byte fields to transform).
- `decodeCheckpoint(unknown): CheckpointV2` and `encodeCheckpoint(CheckpointV2): CheckpointV2`.
- `checkpointRequestJson(submission): string` and `checkpointRequestHash(submission): Promise<Sha256>`.

Reject unknown/missing fields, version 1, caller `requestHash`, `writerEpoch`, checkpoint ID, files, result state, or manifest hash. Reuse existing identity, scope, path, file-count, byte, EOL/BOM, and manifest validators. The synchronous result codec validates shape and discriminants; the authority/consumer verifies the canonical manifest hash asynchronously before trusting content.

The trusted hash is SHA-256 of UTF-8 RFC 8785 canonical JSON:

```text
{ mutationKind: "source_checkpoint", schemaVersion: 2,
  scope, operationId, sourceRevision }
```

No actor, session, connection, current head, writer epoch, generated checkpoint ID, or transport field enters this hash. Existing source-append hashes remain byte-for-byte unchanged. Trusted `Authority.checkpoint(context, request: CheckpointRequestV2)` recomputes and checks this hash; HTTP constructs that request after authorization. Writer ownership comes from the service's active epoch, not a new caller field.

Use the frozen `CheckpointV2` result unchanged: `{schemaVersion:2,id,scope,sourceRevision,manifestHash,files,state:'published'}`. `manifestHash` is the **existing source manifest hash**, computed from canonical `{schemaVersion:2,scope,files}`. The CAS manifest object contains exactly those canonical UTF-8 bytes. It deliberately does not contain checkpoint ID or source revision; two revisions with identical manifests may share that object. The immutable SQL publication separately binds the exact source revision and generated checkpoint identity.

### Errors and retry rules

- Missing/expired authentication: existing HTTP 401 with `forbidden`; unauthorized scope/write capability: 403 `forbidden`; revoked membership: 403 `revoked`.
- Invalid wire input: 422 `invalid_source_update`. Unknown target revision, unavailable legacy genesis, or missing checkpoint within the authorized scope: 409 `stale_source`, `retryable:false`. A valid identifier in another scope is indistinguishable from a missing identifier in this scoped lookup; never perform a global probe that discloses it.
- Reused operation ID with changed body **or different mutation kind**: 409 `idempotency_conflict`, `retryable:false`.
- New work from a fenced service: 409 `stale_writer`, `retryable:true`; the service must reconcile ownership. Identical authorized committed results are returned before new-operation fence checks.
- Missing/corrupt required blob, manifest, or stored publication; failed filesystem/SQL operation; uncertain COMMIT: 503 `storage_unavailable`. Corruption does not auto-repair from projection. Stored committed publication rows are retained even when current reads fail verification.
- An uncertain checkpoint response retains the original operation ID and target revision. The same request either returns the original checkpoint or publishes it once if absent. Advancing source head never retargets the request. Changing the target requires a new operation ID.

No frozen contract change is required for this bounded interface. The transport alias is derived in the shared runtime, as existing codecs are. A future public restore API, asynchronous job, historical-genesis repair/import API, or retention error would require its own reviewed contract; none is smuggled into this packet.

## 3. Additive persistence and exact historical replay

### Migration and operation identities

Run an explicit transactional migration under a database advisory transaction lock before service readiness. Record migration key `arch03-checkpoints-v1` in `source_migrations(migration_key text primary key, applied_at timestamptz not null)`. Use the advisory key derived from the fixed server-owned name `canvas-source-schema`, never a caller value. Deployment stops old binaries first; do not support mixed old/new writers during this migration. The migration is repeatable and all-or-nothing. Do not recreate/reset existing source, receipts, memberships, sessions, or CAS. The new result-table foreign keys make an accidentally restarted old append implementation fail closed instead of bypassing the operation registry; supporting downgrade is outside this proof.

Add three durable structures:

1. `source_history_origins`: one row per workspace, containing `origin_kind` (`persisted_genesis` or `legacy_empty_v2`), nullable full `genesis_revision`, immutable empty-layout `snapshot`, and empty `manifest`/`manifest_hash`. The nullability and kind must agree. A new workspace writes its workspace row and persisted genesis row in one transaction. Full genesis revision has sequence 0, original epoch 0, and the same scope; retain its original ID forever.
2. `source_operations`: `(workspace_id, operation_id)` primary key, trusted `mutation_kind` constrained to `source_append` or `source_checkpoint`, and `request_hash`. Add a composite uniqueness constraint covering those four fields for result-table foreign keys. Backfill from retained source commits without recomputing or changing their accepted hashes. Validate complete one-to-one backfill before recording migration success.
3. `source_checkpoints`: workspace/checkpoint ID primary key; workspace/operation ID unique; trusted kind fixed to `source_checkpoint`; request hash; full target source revision and target sequence; manifest hash; and the exact `CheckpointV2` result JSON. It contains only committed publications—no staged/publicly readable states. Reference `source_operations` by workspace, operation, kind and hash. Add the same composite foreign key from existing source commits to the operation table. Source append inserts its operation-key row in the same existing transaction before its commit row. Checkpoint inserts both key and publication in its final transaction.

The registry creates one mutation namespace per workspace. It prevents source append and checkpoint publication from independently succeeding with the same operation ID. Early and post-lock lookups inspect the kind before loading its result. A kind/hash mismatch returns idempotency_conflict; a registry key without its corresponding durable result is stored corruption, not a new request. No committed registry key expires separately from history.

### Historical genesis migration boundary

At a3813c5, the only sequence-0 revision lives in mutable `source_workspaces.head_revision`; the first append replaces it. `source_commits` explicitly starts above sequence 0. The original genesis ID therefore cannot be recovered from a populated old database alone. This is a deferred checkpoint persistence/migration gap, not a frozen-type gap or a new ARCH-02 defect.

- Existing workspace still at head sequence 0: backfill its exact current revision and snapshot as `persisted_genesis`. Do not generate another ID or use the current writer epoch as historical provenance.
- Existing populated workspace with the known a3813c5 layout: preserve every later revision and receipt. Verify its retained contiguous log from the documented empty v2 document through its current snapshot, then store `legacy_empty_v2` with the deterministic empty-layout snapshot and **null genesis revision**. This stores a reconstruction origin, not an invented historical identity.
- Every target revision at sequence 1 or later remains available by its actual recorded ID. An unknown old genesis ID returns `stale_source` with bounded message `Requested source revision is unavailable`; no implicit latest/head substitution. The service can remain ready for supported history. Expose the legacy-origin condition only in private migration diagnostics, without source contents.
- If replay does not prove that a populated database has this supported empty-origin v2 history, migration fails visibly and leaves all existing data intact. Do not silently reseed, import external evidence as authority, or discard the database.
- New ARCH-03 fault fixtures initialize once using the new schema and persisted genesis, then reuse those same volumes through crashes. Include separate real migration fixtures for empty old state, populated old state, and a deliberately inconsistent log. Never confuse creation of a new test fixture with recovery of an existing one.

### Named-revision reconstruction

Implement one internal `loadRevision(scope, sourceRevisionId)` path shared by checkpoint construction and startup/recovery validation. It never reads projection, an editor replica, or the mutable head as a substitute for the requested revision.

1. Authorize and resolve the workspace. Resolve the requested ID to the immutable genesis record or one source-commit record in that workspace. Unknown IDs fail before staging work.
2. Use a repeatable-read read-only transaction to capture the history origin, exact target record, and contiguous update/receipt/manifest records through that sequence. Read in batches of 128; no compaction exists. Later appends may proceed. Keep one target fixed; do not reread “latest” between pages.
3. Apply updates to a fresh `gc:false` Y.Doc using the accepted manifest/tombstone/file roots. Reuse/factor the service's stored-layout validation, not the client text-only update validator. Check contiguous sequence, unique operation/revision identities, exact scopes, receipt/row agreement, no pending Yjs dependencies, allowed roots, full live manifest agreement and canonical hash after each commit. Preserve deleted structures/tombstones, file versions, EOL revisions, BOM metadata and executable bits. After each replay step enforce the existing bound **`Y.encodeStateAsUpdate(doc).byteLength <= LIMITS.snapshotBytes` (64 MiB of decoded binary full-state snapshot)**. This is not a bound on base64 wire length or the sum of retained `source_commits.update` byte lengths. Cumulative log bytes can validly exceed 64 MiB because retained updates can repeat deletion-set/history information; do not introduce a new cumulative-log cap that rejects previously admitted history.
4. At the target, independently render every live text file through the existing LF/EOL/BOM helper and compare length and SHA-256 to its stored manifest. Binary/opaque files retain their original bytes. Read each referenced CAS object with the existing no-follow regular-file/digest checks and compare exact length and, for text, rendered bytes. Missing or corrupt objects fail; do not recreate them from projection or hide corruption by rewriting them.
5. Return the exact full target revision, reconstructed doc, sorted manifest and hash. An empty/no-newline CRLF file retains format metadata even when its bytes cannot distinguish EOL. Deleted files are absent from checkpoint files but remain in source history/tombstones. Recreating those identities later remains prohibited.

Startup also replays the retained history and compares its full resulting Yjs state to the persisted head snapshot and manifest; the head snapshot is a cache of the same durable source, not a substitute for log validation. Validate all retained historical/checkpoint blob references, not only live head files, because named historical checkpoints must remain reconstructible. Stream retained rows in batches and keep only the bounded reconstructed snapshot plus current validation state; do not aggregate/cap the whole log in memory. Corruption fails source readiness with sanitized diagnostics; no silent repair, skipped gap, or dropped tail. D12 must exercise this startup policy with historical-only file blobs and checkpoint manifest objects. This deliberately favors correctness over startup speed in the bounded proof; optimization/compaction is out of scope.

## 4. Checkpoint publication ordering

Use a staging phase outside the workspace write lock so a checkpoint of R can finish after R+1 commits. Do not hold that lock at `checkpoint.target_loaded` or while reading/syncing the CAS manifest.

1. Authenticate, authorize current edit permission, validate the submission and compute the trusted checkpoint hash. Look up the unified operation key. An authorized identical published result is verified and returned; cross-kind/body reuse conflicts. No target/fence/head check overrides an existing identical result.
2. Reconstruct the named revision using the path above. Close the read transaction once its immutable target state is loaded. Emit `checkpoint.target_loaded` with target ID/sequence/hash. Subsequent head movement does not alter that state.
3. Verify every required file blob and its existing durable CAS provenance; retain orphans and all historical references. Emit `checkpoint.blobs_durable`. Serialize the exact canonical source manifest bytes, verify their hash equals the target's stored manifest hash, and pass them to the existing durable CAS put. The manifest fits the existing blob bound; reject any unexpected bound violation before publication. Emit `checkpoint.manifest_durable` only after the real directory-sync completion. The manifest CAS object is internal; it need not gain a user blob-upload admission record.
4. Begin one checked-out SQL transaction. Lock workspace, then current membership, then backing session; revalidate current version/capability, revocation epoch, session existence and real wall-clock expiry. Recheck the operation key under the workspace lock. If another identical request committed during staging, return that verified original result. Otherwise verify this worker still owns the current writer epoch and that the immutable target identity/hash still matches its stored record. **Do not require target to equal current head.**
5. Generate the checkpoint ID once for this successful publication attempt. Insert the operation key and complete publication row in the same transaction. Emit `checkpoint.before_publish_commit` after DML and before real COMMIT. Accept only the COMMIT tag. An uncertain connection is discarded and reconciled by the unchanged request; no rollback inference from a lost response.
6. Emit `checkpoint.publish_confirmed`, then `checkpoint.before_response`; return the immutable stored result. A later response/control/publication failure cannot erase the committed pointer or generate another ID on retry. There is no checkpoint event required for this proof.

Checkpoint GET and duplicate POST revalidate their stored result, canonical manifest object, exact target identity and required blobs before a successful response. If storage was externally damaged after publication, keep the publication/idempotency rows and return storage_unavailable. A failed validation does not republish under another ID.

The proof restores through the public checkpoint and authorized blob-read routes into a fresh, harness-owned directory. It copies bytes (no CAS hard links), creates only validated regular-file paths and directories, applies executable modes, and independently verifies every fixture byte, path, ID, version, EOL/BOM field and hash before declaring restoration successful. It is a verification client, not a new public server restore API or execution workspace. A partial restore directory is retained as failed evidence and never advertised as complete.

## 5. Restart readiness, source fencing and projector ownership

Separate source recovery from projection completion. Today `SourceServer.start()` synchronously runs the projector before listening; ARCH-03 must make durable source/checkpoint reads available while projection is withheld or being repaired. Keep `/health` shape `{runId,ready}` unchanged: ready means source storage/history validation, current writer ownership, and database reachability. Projection readiness remains exclusively in `/source/projection`.

Start the listener in not-ready state; reject all member operations/upgrades with a bounded unavailable result until source initialization succeeds. After migration/basic workspace bootstrap, acquire the source writer epoch under the workspace row lock and capture the committed head. With all member mutations still gated, validate that retained history, CAS and checkpoints. Reacquire the workspace lock before becoming ready and require both the active epoch and captured full head identity to be unchanged; a competing takeover fails this startup rather than letting an unvalidated newer head slip through. Initialize the active projector identity/reset acknowledgment before source-ready becomes true. Then run projection asynchronously. If source initialization fails, keep ready false, log the bounded failure, close the listener/pool and exit nonzero; do not leave a partially initialized member endpoint alive. A later projection failure records failed status without pretending source was lost or a save was rolled back. Source can be ready while projection is pending/failed. Existing Theia projection-dependent assertions must continue waiting for exact revision/hash completion.

Split the current combined takeover update into two narrow internal operations:

- Source writer takeover increments `writer_epoch` under the workspace row lock and emits `writer.before_takeover_lock` / `writer.takeover_committed`. It preserves head revision provenance and returns only after a real COMMIT tag. A preexisting locked source transaction can commit before takeover acquires the lock; after takeover commits, old-epoch new work fails. Authorized old receipts still return before fence checks.
- Internal projector activation sets a fresh per-process projector ID and clears acknowledgment/error under a lock. Only the supervised source-with-projector process calls it. Do not infer filesystem ownership from the source SQL epoch.

Normal production entrypoint still starts one source-with-projector process. The private proof worker may construct SourceServer with an internal `projector:false` option solely for two-writer fencing cases; that worker has **no projection volume mount**, does not activate a projector, and cannot create a Projector. This option is not read from a member request or ordinary public configuration. Both writers otherwise use the same actual HTTP/auth/admission/PG code and shared immutable CAS.

For replacement of the writable projector, the supervisor first kills/stops the old owned process and proves it is dead: recorded container/process identity, Running=false/PID absent, exit status, and no other live run-owned writable projection mount. Only then does a replacement receive the volume and activate a new identity. A SIGSTOP process is still alive and must block replacement. Every restart resets projection status pending before any file rewrite; persisted historical acknowledgment alone never makes a partially rewritten volume ready. Validate paths, bytes, lengths and modes before acknowledgment. Late old-identity acknowledgments fail and cannot regress readiness.

Projection remains a rebuildable cache; no fsync or atomic multi-file-read promise is added to it. Both initial and periodic projection use the **same serialized per-process pump** (the current `SourceServer.tick`/`working` boundary or an equivalent single owner). Do not replace startup's awaited projection with an independent `void projector.run()` that can overlap the timer: `Projector.run` itself currently has no mutex. Recover source/checkpoints with projection absent, corrupt or partially written. Source-only worker takeover and sole-projector replacement are separate proofs. The bounded result does not claim overlapping hot projector failover.

## 6. Private deterministic fault controls

Normal `src/main.js` retains a no-op hook and no control listener. A separate proof entrypoint imports the same SourceServer/Authority and injects the hook. The external controller owns a private Unix socket/control directory not mounted into Theia, browsers, or untrusted execution. There is no member HTTP fault route, request flag, trusted forwarded header, or exported credential.

Each arm names run/case/worker, point, and exact operation ID or blob digest as applicable. Hooks send bounded metadata and a unique arrival nonce. The external controller persists and syncs the arrival transcript **outside the worker that will die**, acknowledges that the requested boundary was reached, and waits for an explicit release/kill action. Unarmed points continue; an armed point never silently times out into success. Missing arrival, controller disconnect, wrong worker/operation, missing kill, or deadline expiry fails the case and retains evidence. Default arrival/kill deadlines are 10 seconds and overall case deadline 60 seconds; use larger documented recovery deadlines only for startup/history scans. No sleep substitutes for an observed lock, arrival, death, commit, or readiness condition.

Keep existing points and add only missing lifecycle/checkpoint points:

| Boundary | Points and required evidence |
| --- | --- |
| Append | Existing before_lock, locked_after_receipt_recheck, candidate_validated, before_commit_send, commit_confirmed, before_receipt_response. Include checked-out pg `processID`, application_name, worker ID, epoch, operation/hash, sequence/revision and manifest hash where known. Never include pg cancel secret key. |
| Writer | Add before_takeover_lock and takeover_committed around real row lock/COMMIT. |
| Publisher/outbox | Reuse claimed, before/after_apply, after_publish_before_progress and progress_committed. A delivered flag is not browser receipt acknowledgment. |
| CAS | Reuse temp_written, file_synced, name_published and directory_synced. Add entry hooks immediately before open/write/file-sync/link/directory-sync only where an actual OS fault case needs them. Select by exact worker+digest; record no bytes. |
| Projection | Reuse before_file, after_file, before_ack and ack_committed. Add required `projection.after_delete` **inside the obsolete-file deletion loop, immediately after each real awaited unlink completes**. Include target revision/hash, active projector identity, worker/scope and the validated relative path (no bytes); the path permits selecting one exact deletion. Add private activation arrival if needed to observe reset-before-write. An all-files-deleted target must still reach deletion hooks even though it never enters the file-write loop. |
| Checkpoint | Add target_loaded, blobs_durable, manifest_durable, before_publish_commit, publish_confirmed and before_response with target revision/hash, operation/hash, generated ID only when allocated, worker and backend PID. |

### Actual uncertain COMMIT

Use a real TCP proxy between one worker and PostgreSQL in the private proof network. Do not fabricate an “after DB commit, before pg knows” callback. Map each proxied connection to its actual backend PID from PostgreSQL BackendKeyData and correlate the selected checked-out client `processID`. Forward authentication and SQL bytes without recording them. Do not record passwords, SCRAM exchanges, cancel secret keys, source SQL parameter payloads, or raw wire buffers. The proof link is local/private and unencrypted; reject an unexpected SSL mode rather than pretend encrypted frames are observable.

At append/checkpoint before_commit, arm server-to-client withholding for that exact connection, then release the worker to send real COMMIT. Continue client-to-server forwarding. A separate direct admin connection waits until the operation/result row is visible, proves the transaction committed, and records only safe identities/hashes. Cut the selected proxied connection before CommandComplete/ReadyForQuery reaches pg. The client must have no saved/published success; recovery on a fresh authorized connection returns the original result exactly once. The proxy fault is real transport instrumentation; PostgreSQL remains the real persistence authority.

### Actual filesystem errors and sync order

Positive CAS/crash cases use the existing persistent disk-backed volume. For EACCES, remove write permission on a dedicated owned CAS directory at the real pre-open boundary and observe the actual syscall error as UID 1000. For ENOSPC, use a separate capped 16 MiB private tmpfs fixture and fill only that mount; this case proves the real OS error/failed admission path, **not persistence**. Never fill a shared host filesystem or claim tmpfs as the positive durable-object boundary. Keep its evidence explicitly separate.

For the missing-fsync control, use actual native syscall tracing rather than assume process death flushes/loses page cache. The observed host capability is strace `6.13+ds-1` at `/usr/bin/strace` (hash in sources.json). Run the exact committed Node 24 worker as the tracer's child against real PostgreSQL and a private disk-backed directory for this trace subcase. Record source/lock/binary hashes and the different host process boundary; the main recovery cases still use the built source image. Trace open/close/write/pwrite/writev/fsync/fdatasync/link/unlink operations with write arguments in **raw pointer/count form**, never decoded source buffers. Match temporary file sync before immutable link publication and directory sync before the SQL-reference boundary. An unavailable actual trace blocks this negative control; an injected throw is not a replacement. No new privileged host mount or storage-controller/power-loss test is implied.

## 7. Required acceptance and negative controls

Every scenario uses an exact source/schema/image/dependency revision, an independent SQL observer that does not call production repository helpers, an external client ledger of responses actually received, and filesystem hashing independent of production projection/checkpoint claims. Fixture content covers astral Unicode, LF, BOM+CRLF, BOM-only, empty/no-newline CRLF metadata, binary/opaque mixed/lone-CR/repeated-BOM bytes, multiple files, renames, deletes and executable modes. Reuse the accepted formatter/undo behavior; do not rebuild ARCH-02's full writer matrix here.

| Case | Required execution and observable assertion |
| --- | --- |
| M01 migration/origin | Real migration of empty legacy data preserves its original genesis ID. Populated legacy data preserves every later receipt/head and can checkpoint each recorded later ID; its lost genesis is rejected without reset. Invalid legacy replay rolls back migration. Fresh workspaces retain genesis through later edits/restarts. |
| M02 retained-log size | Build real accepted history using repeated no-visible-text-change edits of one existing file, retaining the server's ordinary metadata versions/deletion sets. Independently measure `sum(octet_length(source_commits.update))` and every reconstructed full snapshot size. Continue until retained update bytes exceed 64 MiB while all reconstructed snapshots remain below 64 MiB; then require migration/replay/restart and an exact historical checkpoint to succeed. Use a separate fixture budget of 8,192 accepted operations / 600 seconds; failure to reach the size premise is an incomplete fixture, not a passing test or permission to weaken the premise. This deliberately tests the cumulative-log versus full-state distinction, without inserting synthetic commits directly into SQL. |
| C01 ordinary checkpoints | Create/get/restore a checkpoint of genesis and a later revision. Current editor can publish; viewer can read only. Invalid fields/scopes/targets fail. Manifest/byte/mode/EOL/BOM identities agree with independent fixture expectations. Checkpoint publication leaves source head/sequence/outbox unchanged. |
| C02 idempotency/auth | Same operation+target returns exact ID after head changes/takeover. Changed target or cross-kind append/checkpoint reuse conflicts in both directions. Two concurrent identical publications produce one registry/result. Revocation/expiry during staging prevents admission; a fresh authorized retry succeeds once. Role downgrade denies publication but preserves GET reads. |
| D01 before source COMMIT | Pause after DML; SIGKILL worker, observe backend end. No received success, committed row, outbox or head advance. Same-ID retry commits at old head+1; no rollback-created gap or peer candidate visibility. |
| D02 commit response lost | Actual selective TCP cut after independent SQL visibility, separately for append and checkpoint. No client success; retry unchanged after restart/takeover yields original exact identity, one row/result only. Changed body conflicts and revoked client cannot retrieve it. |
| D03 acknowledged durability | Record client receipt, SIGKILL source and PostgreSQL, restart same PGDATA/CAS with projection withheld. Every received source result, file version/hash, tombstone, operation/outbox and checkpoint survives. Reconstruct fresh from history; no fixture reseeding. |
| D04 post-commit windows | Separately kill at commit_confirmed, before mirror apply, before source response and before outbox progress. Durable SQL results survive; unknown operations reconcile without new IDs; mirrors recover only committed updates. |
| D05 writer fencing | Two actual source-only workers and real DB row locks. Takeover before W1 lock rejects old-epoch new work. If W1 already holds the row, W2 cannot report takeover until release. Original W1 receipt remains idempotently readable after takeover. |
| D06 in-flight duplicate | W2's early lookup misses W1's uncommitted operation and waits. After W1 commits, post-lock lookup returns original result before obsolete guards/fence. Exactly one operation/result/outbox. Include a checkpoint publication duplicate during staging. |
| D07 publication/replay | Crash before delivery and after delivery/before progress. Replay/outbox remain atomic. Actual Theia browser handles duplicate/gapped replay once; deliberately drop its final SSE commit while keeping stream open and require existing periodic reconciliation to converge without another edit. Raw Hocus sync never marks saved. |
| D08 CAS windows/errors | Separate real kills after temp write, file sync, name publication and directory sync; actual EACCES/ENOSPC cases as bounded above. No successful pointer references missing bytes. Orphans allowed. Trace actual fsync/link order; do not require unsynced data to disappear after a process kill. |
| D09 projection repair | For deletion, start with at least two projected files, commit a target deleting both (including an all-files-deleted target), pause `projection.after_delete` for the first completed obsolete-file unlink, independently prove one old path absent and another still present, then SIGKILL. After confirmed death, restart: observe pending before repair, require every removed path absent and exact target manifest/bytes/modes before ready, and prove source did not change during recovery. Separately use per-file hooks for partial multi-file writes/renames and before/after-ack cases; do not try to interrupt an atomic rename syscall or substitute a sleep. Old identity fails. Live SIGSTOP old writer blocks normal replacement; no second writable alias is granted. |
| D10 exact checkpoint target | Start checkpoint R, pause target_loaded without write lock, commit R+1 containing text/delete/rename/EOL/mode changes, finish R. Its target, files, versions, bytes and manifest hash remain exactly R; restore to a fresh directory. |
| D11 checkpoint crash windows | Kill after file verification, after durable manifest but before SQL pointer, and after pointer COMMIT before response. Before commit no publication; after commit same-ID retry returns same checkpoint. Orphans allowed; published missing/corrupt objects forbidden. Include target R while head has advanced. |
| D12 physical corruption | In isolated owned fixtures physically delete/alter a referenced historic blob or manifest before publication, GET/retry or restoration. Require visible storage failure, no fabricated new publication and no repair from projection. Also run separate restart fixtures for (a) a historical-only blob absent from the current head and (b) a published checkpoint's canonical manifest object. Restart unchanged PGDATA/CAS with projection withheld; readiness must never become true, startup must fail boundedly/nonzero, and independent SQL must show preserved operation/publication/history rows without reseed or repair. Preserve damaged evidence. |

Negative controls must break their intended invariant and fail the matching assertion, not merely timeout or miss a hook:

- Return source receipt before real COMMIT: D01/D03 external receipt-versus-SQL ledger fails.
- Remove the SQL fence: D05 records an old-epoch commit after completed takeover and fails.
- Replace head+1 with a real PostgreSQL sequence: D01 rollback/retry exposes a committed sequence gap.
- Move outbox insertion after source COMMIT: D04/D07 independent SQL atomicity assertion finds a committed source without outbox.
- Retry uncertain append/checkpoint under a new operation ID: D02 finds duplicate revisions/publications, even if Yjs visible text is unchanged.
- Publish checkpoint pointer before durable **manifest** CAS creation: D11 crashes in that real interval and finds a pointer naming absent manifest content. Existing source blobs already being durable must not mask this mutant.
- Ignore a missing/corrupt required CAS object: D12 restore/hash assertion fails.
- Allow paused old projector to resume after replacement readiness: dedicated isolated mutant starts the overlapping writer, then exposes actual bytes diverging from the ready acknowledgment. Baseline supervisor must refuse that replacement while old process lives.
- Remove file sync or directory sync separately: D08 native syscall-order assertion fails. Process survival/loss alone is insufficient evidence.

## 8. Build sequence, gates and evidence

Implement in four bounded handoffs, each checked before the next starts:

1. **Prerequisite and interface freeze:** L records ARCH-02 acceptance and assigns worktrees. V confirms this packet's derived transport alias, migration behavior and exact existing error mapping. F adds codecs/migration/reconstruction with real PG migration/replay tests and compile-positive/negative consumer tests. Existing root/service/shared checks remain green. Do not begin fault qualification against an uncommitted draft.
2. **Checkpoint path:** F implements the synchronous stage/commit/get path and startup/projector separation. Pass C01/C02/M01 and D10 with actual PG/CAS; preserve storage failure logs. V reviews exact candidate before L composes the controller/worker/proxy against it. Checkpoint support is not accepted by typecheck or a happy-path response.
3. **Deterministic crash proof:** L implements owned launch/restart without reseeding; private hooks, external ledger and real network fault; D01–D12 and actual sync trace. Source process main suite uses the built non-root image and same persistent volumes across each fault/recovery. Checkpoints and source replay are tested with projection withheld. Failed runs retain owned resources/logs; cleanup requires exact run labels and recorded object identities. No global prune.
4. **Integrated qualification:** Run existing ARCH-02 regressions plus ARCH-03 positives, then each targeted mutant, against one composed commit. V reviews fault credibility/security and Q independently executes. Only then can L accept ARCH-03 and unblock dependent cards. An untriggered mutant, missing assertion, source-dirty run, unclassified failure or stale revision blocks acceptance.

Evidence includes exact Git/source-context/schema/lock hashes, image/platform digests and UID, PG version/data_directory/settings/table persistence, persistent mount identities, process/backend IDs, private-controller arrival/kill/release transcript, actual client receipt ledger, pre/post SQL counts and safe row identities/hashes, checkpoint manifest/CAS/restored byte hashes, source/projector readiness transitions, trace results, and every original failure. Hash safe artifacts; exclude config/cookies/passwords/source text/raw SQL parameters/wire buffers. Logs are checked for secrets before inclusion. The source+PG SIGKILL cases prove process/database crash recovery on persistent storage; the separate ENOSPC fixture and host syscall trace are labeled precisely.

Success is decision-specific: all acknowledged source and published checkpoint identities survive real restart; uncommitted work never gains a success receipt; unknown results reconcile once; stale writers cannot newly commit; target R remains R; every published pointer resolves to verified exact bytes; and replacement projection becomes ready only after independently verified repair. This does not qualify host power failure, storage-controller honesty, remote buckets, multi-host failover, production tenancy or live providers.

### Preparation record

Only read-only repository/dependency inspection and `/tmp` planning artifacts were performed for this packet. Preparation paused for the separately assigned BUG-048 offline diagnosis, then resumed after its adapter repair was independently reviewed; that diagnosis is not ARCH-03 evidence. No code/schema/contracts/board were changed; no Docker or Q fixtures were operated during preparation. One local Node synchronous subprocess attempt to hash source returned a sandbox EPERM despite git output; inventory generation used ordinary read-only shell git/hash commands instead. This was a planning-tool environment issue, not a product failure or executed ARCH-03 test.
