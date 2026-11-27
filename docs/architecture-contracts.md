# CID-004: architecture contracts v1

Status: contract candidate, not a runtime implementation or passed architecture proof. The interfaces live in `packages/contracts/src/index.ts`. The audit, delivery policy, and controlled CSV oracle were independently accepted before this packet started. Live E2B/Claude/Codex proofs remain blocked by the user's choice.

## Product boundary and reuse

Build the shared development control plane around the pinned Eclipse Theia browser scaffold. Use Theia's file, editor, language-tool and terminal extension points; React Flow will provide the canvas; Yjs provides collaborative data types. Hocuspocus is a candidate transport and presence host, not the transaction authority. Reuse the native Claude Agent SDK and Codex app-server lifecycle rather than inventing an agent loop. E2B owns runtime isolation once proved. PostgreSQL owns durable metadata, ordered source updates, idempotency and audit; content-addressed object storage owns immutable blobs and manifests.

Theia source projection, execution filesystem, provider session and canvas document are different systems. A terminal card binds to a specific execution workspace, runtime generation and PTY. Changing focus, moving a card, connecting an edge or closing a browser cannot change that binding or start/stop execution. A source card binds to a workspace and file identity. A context edge points to a pinned context revision, never a mutable “latest file.”

Cross-workspace edges are central to the product: a file or execution artifact from workspace A can become pinned context for a run in workspace B in the same room. The context service independently authorizes reads in A and context creation/execution in B, verifies the producer manifest/hash, and retains both scopes in provenance. Source authority and execution targets remain separate; the data edge cannot retarget B's writes into A. v1 rejects cross-room and cross-tenant edges. Revocation is checked again when starting a run; an immutable hash is not an ongoing access grant. Runtime adapters resolve every referenced ID and nested target against server scope records rather than trusting a caller's outer scope field.

## Identities and ownership

| Identity | Meaning and authority |
| --- | --- |
| Tenant / room / workspace | Explicit scope on every API and adapter operation; membership is resolved server-side. |
| Source revision | An ordered, durably committed collaborative workspace transaction. An editor buffer is not a source revision. |
| Checkpoint | Published immutable manifest of one committed source revision, with file identities, paths, versions, exact byte hashes and executable bits. |
| Execution workspace / runtime generation | A mutable isolated checkout materialized from a checkpoint; runtime generation prevents a stale handle targeting its replacement. |
| Execution revision | Immutable result captured from a quiesced process tree or a proved atomic provider snapshot. It can differ from source. |
| Context revision | An ordered, immutable manifest of authorized checkpoint files and producer artifacts supplied to a run. |
| Provider session | Platform identity plus the provider's native opaque session ID and the exact execution target. It contains no credential. |
| Attempt | One requested execution, with its own idempotency, initiator, state/version, pinned inputs and durable event sequence. |
| Patch / review | Immutable proposed changes plus a server-stored review of exact affected file versions. A proposal never edits source by itself. |

TypeScript brands prevent accidental interchange in compiled adapters. They do not authenticate a string or validate a network request. All wire input needs runtime schema validation, scope lookup and server authorization in the production services. Paths are NFC workspace-relative POSIX paths; reject traversal, empty segments, drive/URL syntax, backslashes, control characters and `.git` components. v1 imports regular files and directories only; symlinks, devices and hard-link tricks must fail import explicitly. Host filesystem access must still use containment-safe operations, not rely on string validation. Preserve UTF-8 contents, Unicode and CRLF byte-for-byte unless a user-requested edit changes them. Binary files are immutable blobs, not Y.Text.

## Source commit and checkpoint protocol

1. Authenticate the connection and revalidate membership/version for each mutation. Resolve all IDs inside the authorized tenant/room/workspace. Elect one source writer per workspace; increment a durable fencing epoch on takeover.
2. Decode a source update into a candidate Y.Doc state, preserving the current committed in-memory state until storage accepts it. Validate supported files, size limits, file metadata and current writer epoch. Never acknowledge a save based solely on an Hocuspocus hook having received an update.
3. In one PostgreSQL transaction, compare the fencing epoch, reserve the next workspace sequence, record the operation ID and request hash, persist the CRDT update and changed file manifest/version records, and append an outbox event. `(scope, operationId)` is unique. The service recomputes the canonical request hash rather than trusting a caller-supplied digest. A repeated identical request returns its original committed result; a different body with that key returns `idempotency_conflict`.
4. Commit storage before returning `SavedAcknowledgment { durability: 'committed' }` and before broadcasting the authoritative update. The source adapter must delay Hocuspocus's ordinary apply/broadcast path, or use an explicit Yjs transport that does. Failure to intercept every applicable frame blocks ARCH-02/03; a debounced database extension is insufficient.
5. Apply the committed candidate to the live document and project it to the Theia filesystem. Projection is a versioned cache, not the authority. A process may crash after commit and before projection/broadcast: replay the durable log/outbox. Duplicate deliveries are harmless. Never restore the authority from an unverified projection.
6. Checkpoint requests name a committed source revision. Store immutable content blobs first, validate all hashes, then atomically publish the ordered manifest pointer and checkpoint metadata. Orphan blobs can be collected later. A failed upload or unpublished manifest cannot produce a checkpoint success. Replay must produce the same bytes and manifest hash.

Writer adapters must enumerate user editing, format-on-save, code actions, bulk edits, rename/move/delete, search/replace, undo, plugin-host writes, tasks, shell commands and Git operations. Supported writers enter the same durable source transaction. Unsupported direct Node filesystem writes fail visibly or run in an isolated execution checkout and return a patch. A watcher that copies whole-file writes into Y.Text is not an acceptable compatibility fix. Administrative Git checkout/reset never silently replaces active source.

Offline source edits are explicitly pending, not saved. Reconnect authenticates again and resends operation IDs before updating save status. Revocation stops resends. Structural operations use explicit file identities/tombstones so rename/delete is not mistaken for a new unrelated document. Whole-workspace transactions and replay semantics must be proved in ARCH-02/03 before production collaboration starts.

## Patch review and acceptance

An execution run publishes immutable artifacts and an execution revision, then proposes a patch against its exact base checkpoint. v1 reviews complete file changes, not partially selected hunks. A rename preserves file identity; creation checks path occupancy; deletion preserves a tombstone. Patch blobs and proposal hash are immutable. Untrusted paths, objects or artifact instructions cannot select arbitrary source files.

The review service reads the current source and constructs a server-stored review with every affected existing file's version, plus destination-path reservations/absence expectations. It validates the base content and produces the proposed result to display. Diverged content is an explicit conflict; v1 does not guess at automatic within-file merging. An explicit resolution creates a new proposal and new review. Review expires after ten minutes. Its ID is not a bearer authorization token: the service still checks actor membership, scope and `accept_patch` permission.

Acceptance checks the proposal hash, all affected versions, tombstones, destination path occupancy and writer epoch under one source transaction. Any stale affected file rejects the entire acceptance with `stale_review`; unrelated files changed since review remain intact. Translate accepted text changes through the collaborative edit adapter with stable source positions, not a whole-document overwrite. Apply file metadata and content together. Record patch acceptance and idempotency with the durable source commit. A duplicate click returns the same commit; it cannot create a second edit. No partial acceptance is visible. ARCH-04 must test concurrent humans, late retries, overlapping files, unrelated files, deletes and renames against real persistence.

## Execution, agents and recovery

Commands use explicit `argv`, `cwd`, target, context revision, operation ID and request hash. A shell command is explicit (`['/bin/sh','-lc', command]`), not inferred from an output string. Resolve target scope and generation again on the server before attaching any PTY or process. API routes use `/api/v1/workspaces/:workspaceId/...`; an “active workspace” session variable must never select backend state. Backend origins are service configuration and cannot be supplied by a browser to create an arbitrary proxy.

Create an attempt and durable launch intent before calling the runtime/provider. Record a native session handle as soon as it exists. Launch ambiguity is an `unknown` outcome; workers do not repeat a start request blindly after restart. A fresh attempt requires an explicit user action and new operation ID. The adapter reports whether a provider supports safe native session inspection, cancellation, approval and resume; unsupported capabilities stay unavailable rather than being simulated.

The durable controller owns runs after every browser disconnects. Events have monotonically increasing per-attempt sequence and stable IDs; clients reconnect using `afterSequence`, deduplicate and fetch a snapshot when retention no longer covers the cursor. Logs are size-bounded, secrets are redacted before persistence, and artifacts have their own scoped download authorization. A disconnected subscriber is not a cancelled attempt.

Ordinary state transitions follow the exported transition table. `unknown` is terminal for ordinary transitions; `reconcile` only inspects an existing native session/runtime and attaches an audited observed outcome. It cannot send a new prompt or restart execution as a probe. Preserve the unknown observation and resolution evidence in history; the UI may display the later confirmed outcome. If native inspection cannot confirm one, retain `unknown`. An observed completion racing cancellation can still be `succeeded`; show both the cancel request and the actual result. Destroyed runtime does not mean successful cancellation without confirmation.

Only the attempt initiator or a room owner may decide approvals or cancel that attempt. Approval binds to one approval ID and expected attempt version; repeat decisions deduplicate, stale decisions fail. Membership must be checked at decision time. Credentials remain server-side or in the minimum provider-required runtime credential channel; no room, GitHub-write or platform administration credential enters an execution filesystem. Raw provider transport is private to its adapter. The common contract carries identity, lifecycle and evidence without replacing native SDK semantics.

A terminal permits many observers and one input lease. Lease lasts 30 seconds and renews every 10 seconds while the holder remains authorized. Inputs carry the lease epoch and exact runtime generation. A stale holder, wrong room, revoked user or runtime replacement cannot write. Disconnect stops renewal; it does not kill the process. Owner takeover is explicit and increments the epoch. Stable capture either quiesces all descendant/background writers and checks the manifest, or uses a proved atomic sandbox snapshot. An unstable capture returns `capture_unstable`, never a guessed execution revision.

## Security and canvas interactions

Owner manages membership and credentials. Editor reads, edits, runs and reviews patches; it cannot manage membership/credentials. Viewer observes authorized source and outputs and never executes or approves. These are capability defaults, not a substitute for resource ownership, initiator restrictions or revocation. WebSocket subscriptions, PTYs, artifacts and previews must enforce the same scope. Membership changes invalidate active connection and input leases through a durable revocation event.

Application previews use a separate deployment origin/site from the canvas and API. Canvas authentication uses host-only secure cookies; preview apps receive no canvas cookies or provider credentials. Preview access tickets are scoped to one runtime generation and port, expire within 60 seconds, and are rechecked on connection. No arbitrary host/port forwarding. Local loopback Theia proofs are not evidence of this production tenant boundary.

The canvas stores geometry, presence, comments, node identity and typed edges. It never stores secrets or acts as the execution authority. File/context/artifact edges convey pinned data; dependency edges convey ordering. Connecting an output does not paste it into a shell, run a prompt, or accept a patch. An explicit Run action freezes the graph revision and input manifests, rejects cycles, then creates idempotent attempts. Editing layout while a run is active changes only layout. A linear list/keyboard route provides every run/review action without spatial navigation.

## Proof requirements and rollout

CID-004 checks type separation, scope equality, capability defaults, logical paths and non-retry lifecycle rules. These checks do not prove durable storage, authorization, isolation or an IDE runtime. No server API is exposed by this package.

ARCH-01 next builds two actual pinned Theia backends and routes operations explicitly, with identical relative file names and application ports. ARCH-02 inventories and exercises source writers. ARCH-03 injects crashes around every durable boundary. ARCH-04 accepts patches concurrently. ARCH-05–08 require live runtime/provider/capacity evidence and remain blocked where credentials are deferred. Every proof keeps logs, exact revisions, negative controls, and an independent review/verification record. G0 can pass only after all eight proofs, including live boundaries; production feature sprints remain gated.

Contract changes are versioned and require the lead, source/runtime owners, reviewer and verifier to acknowledge changed assumptions. No existing product data or API clients exist yet, so there is no production migration in this packet. Interfaces marked v1 must remain compatible through the architecture proofs or receive an explicit v2 amendment before dependent code changes.
