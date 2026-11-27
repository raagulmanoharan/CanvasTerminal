# ARCH-02 shared runtime packet

This locks the bounded F/I implementation interface after CID-005 acceptance at `8974faf771a18393bbee69cd738af6bed4ce49c2`. It does not pass ARCH-02. The [source protocol](../source-protocol-v2.md) owns semantics; the [adapter packet](ARCH-02-implementation-packet.md) owns the actual Theia seams. Real PostgreSQL, filesystem, Hocuspocus and browser observations are required. Live provider acceptance remains blocked.

## Ownership and integration

- F owns `services/source/` and `packages/source-runtime/`: shared runtime codecs/layout helpers, the source authority, PostgreSQL migrations/repository, CAS, authenticated proof transport, committed publication and projector. F may use the pinned dependencies in the dependency inventory; no new framework, ORM or persistence substitute.
- I owns `packages/theia-source/`, Theia app registration/build changes, and adapter fixtures/instrumentation in `proofs/source-collaboration/adapter/`. The existing Theia application is reused. Version-pinned upstream patches have preimage/postimage checks and licenses.
- L owns the integrated proof orchestration/gateway under `proofs/source-collaboration/gateway/`, `scripts/proofs/source-collaboration*`, top-level check wiring, documentation and board. Q independently executes the final proof; V independently reviews it. Builders do not qualify their own work.
- F first commits the shared layout/codec exports and service transport README. I uses those exact helpers; do not duplicate validators or invent a parallel wire DTO. Implementation may proceed in parallel within this packet, but adapter qualification uses the actual F service. No source-v2 type changes without a new reviewed amendment.

## Shared Y.Doc layout and byte codec

Use Yjs 13.6.33 with one logical document per workspace and `gc: false` in this bounded proof so deleted structures remain inspectable. Server-owned root `manifest` is a Y.Map keyed by stable FileId with plain JSON `ManifestFileV2` values. Server-owned root `tombstones` is a Y.Map keyed by FileId with plain JSON `{ id, path, version, deletedAt }`, where `deletedAt` is a SourceRevisionId. Each admitted UTF-8 file has one top-level Y.Text named `file:<fileId>`. Retain tombstoned text/identity history; it is no longer writable. Binary files have no editable text type. No additional root types, embedded objects, text formatting attributes or nested shared types are admitted through an edit update.

The shared package exports the root/type-name helpers, strict wire decoders/encoders for the accepted v2 shapes, logical-request and manifest canonicalization/hash helpers, and LF/rendered-byte format helpers. Reuse the same implementation in source service and Theia frontend where applicable; browser helpers cannot import Node-only modules. Type imports reference the accepted contract. Package/build details may follow existing tooling, but there must be only one Yjs instance in the Theia browser bundle and no second Monaco registry.

Validate the complete CRDT operation, including new/deleted structs and their resolved parent type, not merely before/after visible strings. Same-value metadata writes and latent deleted structures are still unauthorized. Reject unresolved pending structs/deletions, undeclared file types, manifest/tombstone mutation and embedded/format content. Pin any low-level inspection to the exact Yjs version and test it with actual encoded updates. Do not let a client-created root or metadata item become effective in a later update. Candidate validation runs against the locked committed head; no candidate is published before storage commits.

## HTTP and committed notifications

The proof gateway serves one shared Theia backend and proxies the following source routes unchanged. The service resolves the full scope from workspace ID and current membership; a request body never selects authorization. JSON success/failure envelopes are `SourceResultV2<T>` with the declared wire types. No caller supplies an AuthorizedContext, writer fence, logical hash or projection acknowledgment.

| Method and route | Request | Successful value |
| --- | --- | --- |
| GET `/api/v1/workspaces/:workspaceId/source/snapshot` | None | SourceWireSnapshotV2 |
| POST `.../source/append` | SourceWireSubmissionV2 | SavedAcknowledgment |
| GET `.../source/commits?afterSequence=N` | Safe nonnegative integer cursor | SourceWireCommitPageV2 |
| GET `.../source/events` | Authenticated subscription | SSE `commit` events containing SourceWireCommitV2 |
| GET `.../source/projection` | None | ProjectionStatusV2 |
| POST `.../source/blobs` | `application/octet-stream`; required `X-Content-SHA256` | `{ blob: Sha256, bytes: number }` |
| GET `.../source/blobs/:sha256` | Authorized workspace blob reference | Exact octet-stream bytes |

Every JSON response uses `application/json`; successful raw blob reads use `application/octet-stream`, while failures remain JSON error envelopes. Blob upload recomputes the supplied digest, makes the bytes durable, and records workspace admission before returning. An existing CAS digest alone grants no cross-workspace read. Upload requires source edit permission; reads require current read permission. Reject noncanonical hashes, unknown JSON fields, invalid scope nesting and unsupported schema versions before applying any update.

SSE `commit` data is the committed envelope itself; `source-error` data is SourceErrorV2, after which the stream closes. Comments may keep the connection alive. A stream is a convenience, not a log cursor or save receipt. The adapter buffers before snapshot, repairs gaps through commits, and reconciles at least once per second while connected. Detach closes the subscription only. Lost/ambiguous append responses preserve the original operation ID/body and block dependent resends until reconciled; deterministic rejection quarantines dependent optimistic updates according to v2.

Use bounded HTTP status mapping: 401 for missing/invalid authentication; 403 for forbidden/revoked; 409 for stale/conflicting identity/version/path/fence; 422 for invalid_source_update or unsupported_writer; 503 for storage_unavailable. No successful HTTP status with a failed save body may be treated as saved. Body/size rejection occurs before expensive allocation; malformed input returns a bounded response without terminating the service. Do not expose SQL parameters, source text or connection strings in errors.

Hocuspocus 4.9.0 runs on the same source service HTTP listener at `/source-sync`. The document name is the workspace ID resolved through server records. Authenticate the session and exact allowed Origin, authorize document scope, and make client connections read-only. Guard mutating Update and SyncStep2 before application. A provider handshake without a mutation remains usable. Only the committed publisher may mutate its mirror. The browser's Hocuspocus document is a separate committed mirror/presence transport; the ordered application commit stream is the only committed path into the optimistic editor replica. No raw sync event can mark work saved.

## Proof identities, configuration and limits

This local proof uses server-issued random session cookies and seeded membership, not production login. `POST /__source-proof/session` accepts exactly `{ principal, proofKey }`; the runner creates a fresh private proof key for its owned run. Principal strings are `alice` (owner), `bob` (editor), and `vera` (viewer) in the shared scope. A second workspace belongs to a different denied scope. Unknown principals, extra fields, malformed/null/array bodies and incorrect keys fail. `GET /__source-proof/session` returns informational authenticated user/scope/role/membership data for the gateway and frontend; it is never accepted back as an authorization credential. Session state remains server-owned.

The cookie is host-only, HttpOnly, SameSite=Strict and Path=/; HTTP is permitted only for the loopback proof. The source server and PostgreSQL are private to the task network. The gateway checks source membership before Theia HTTP/WebSocket forwarding, preserves Theia's native security cookie, and strips untrusted internal proxy headers. Each browser context has its own cookie jar. Require the configured exact Origin for mutations and WebSocket upgrades; do not use wildcard CORS. The proof key/session material stays in ignored, private run state and out of retained logs. This is not production identity/tenant-security qualification.

Explicit proof limits: 256 live files, 8 MiB per admitted blob, 32 MiB total rendered live workspace bytes, 1 MiB decoded edit update, 2 MiB JSON request, and commit pages of at most 128 whole commits or 8 MiB encoded response, whichever comes first. Reject an oversized candidate before commit; never split one source transaction. Limit `Y.encodeStateAsUpdate(doc).byteLength` to 64 MiB before base64, including retained CRDT history; reject further growth visibly rather than dropping history. These are bounded-proof limits, not a product capacity claim. Shared validators/constants expose the same limits to both adapters.

Use generated task-owned identifiers for database/container/network/volume resources; only clean resources with matching run labels. PostgreSQL uses the pinned linux/amd64 image and persistent `/var/lib/postgresql` volume. Keep fsync, synchronous_commit and full_page_writes enabled. Credentials are generated per local proof and held outside tracked source/evidence. Production deployment and hosted resources are not part of this packet.

## Storage and lifecycle requirements

Use the database workspace row as the serialization/fence boundary. Recheck idempotency after acquiring its lock, allocate `head + 1` there, and persist update, manifest, receipt and outbox in one checked-out connection/transaction. A fulfilled pg COMMIT call qualifies only with command tag COMMIT. On uncertain transport failure, discard the connection and reconcile the unchanged operation on a fresh authenticated path. A later publication/projector failure cannot turn a committed source operation into a deterministic rejection.

CAS uses a private flat persistent directory: write and hash a temporary file, sync it, publish the digest name immutably with no replacement of different bytes, and sync the directory before SQL references it. Do not hard-link a writable projection alias to CAS. Preserve orphan data; no garbage collection or compaction in this proof. Bootstrap the source from durable genesis/history, never from projection.

Only the supervised projector can write the canonical volume. Theia, plugin host, upload, shell and Git paths see a read-only mount without another writable alias or source credentials. Start a replacement projector only after the old process is confirmed dead; rotate the internal projector identity and reset readiness pending until exact revision/hash reconstruction completes. Internal acknowledgment validates active service identity, scope, committed revision and manifest hash. Member HTTP routes never expose it.

Preserve private no-op fault/trace hooks for the later crash proof as described in the ARCH-03 preparation note. No fake persistence, public fault flags or fabricated post-commit callbacks. ARCH-02 proves ordinary durable writer behavior and real failed-storage handling; ARCH-03 separately proves process/database crash windows, takeover and checkpoint recovery. The future checkpoint method is visibly unsupported until its own implementation is qualified, never a stub success.

## Required first checkpoints

F runs real PostgreSQL integration checks covering source bootstrap, validation, concurrent text, ordered atomic structural/semantic batches, idempotency/version guards, byte formats, authorization, failed storage, read-only Hocuspocus and projection hashes before handing off the service. Tests independently read SQL/filesystem state rather than trusting only service return values.

I builds the actual pinned Theia application with checked patches, then exercises ordinary local adapter commands against the real F service. Final acceptance follows the full adapter packet, including native and plugin atomic-event oracles, actual formatter failures/races, save barriers, local text/EOL history, offline drafts, unsupported real writers and the deliberately broken negative controls. Passing F checks alone cannot close ARCH-02. Every failure stays in the bug/evidence record; V/Q review and verify the integrated revision before the next dependent architecture build.
