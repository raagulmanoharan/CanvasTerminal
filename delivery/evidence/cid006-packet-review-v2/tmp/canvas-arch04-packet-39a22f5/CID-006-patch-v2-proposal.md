# Proposed CID-006: versioned patch format and acceptance contract

Status: **planning-only proposal, revision 2, for independent contract review**, not an assigned or implemented card. The lead may commission a type/spec-only CID-006 after review; doing so does not authorize ARCH-03/04 runtime implementation. Frozen v1 and source-v2 remain unchanged. The original proposal and handoff remain as `.v1` artifacts; `CHANGELOG.md` records the two wording repairs.

Sources: frozen contracts and specifications at main `6afa8d5dd2cb09e0c93a2c84df918a7f152d1672`; actual source service/shared runtime at `39a22f5a543c89a1972574bd86530177a6b80a8f`; ARCH-03 planning revision 2, SHA-256 `757cf8b29f120e514cae6b022235451d20c00ca105b43ec176492a108fa1289d`. Main contains planning/accepted contracts; the source runtime is the separate component candidate, not an accepted ARCH-02 gate. Reconfirm the eventual accepted runtime baseline before its dependent implementation.

## 1. Exact gaps and bounded response

| Existing boundary | Concrete gap | Proposed response |
| --- | --- | --- |
| `FileChange.create` | Has path/blob/executable but no encoding or EOL. Identical empty/no-newline bytes can represent LF or CRLF intent. | Derive the source-v2 create format distributively, omitting FileId: explicit encoding and text EOL, derived BOM with caller BOM forbidden. Allocate the source FileId only in the one acceptance transaction. |
| `FileChange.update` | before/after blob hashes alone cannot express an empty-file EOL change or a same-value EOL intent. Arbitrarily interpreting every afterBlob would imply unsupported existing-file encoding/BOM conversion. | Keep byte update shape; add an explicit EOL-intent change. Reject unsupported encoding/BOM conversion instead of silently replacing identity or stripping bytes. |
| `PatchService` returns v1 `Result` | Its error union has stale_review but cannot represent storage_unavailable. `SourceResultV2` has storage errors but intentionally excludes stale_review. | Add a patch-specific versioned Result using existing `SourceErrorCodeV2` plus stale_review. No new error strings. |
| `PatchAcceptance` | Extends trusted Mutation with requestHash and has no separate untrusted client shape. | Preserve a trusted v2 request and derive a client submission that forbids the trusted hash/fence and review evidence. Server reconstructs authority. |
| Unversioned proposal/review/acceptance | Adding format interpretation to v1 would silently change existing meaning. | New direct-import `patch-v2.ts`; required schemaVersion 2 on new shapes. No index.ts rewrite or silent v1 upgrade. |

These are the only proposed public additions. No new contribution ID, execution-capture guarantee, partial-hunk API, merge engine, job state machine, provider result, or source revision field is added.

## 2. Exact proposed type-only module

If assigned, add `packages/contracts/src/patch-v2.ts` with the following declarations. This code block is a proposal, not an implementation file or compiled evidence.

```ts
import type {
  AuthorizedContext, BoundaryError, BoundaryErrorCode, FileChange, FileId,
  PatchAcceptance, PatchId, PatchProposal, PatchReview, SavedAcknowledgment,
  Scope, Sha256,
} from './index.js';
import type {
  SourceCreateV2, SourceErrorCodeV2, TextEolV2,
} from './source-v2.js';

type ExistingPatchChangeV2 = Exclude<FileChange, { kind: 'create' }> & {
  /** Existing-file format intent is separate, never smuggled into byte updates. */
  readonly encoding?: never;
  readonly eol?: never;
  readonly utf8Bom?: never;
  readonly beforeEol?: never;
  readonly afterEol?: never;
};

/** Distribute over the source union so text-required/binary-forbidden EOL survives. */
type WithoutFileId<T> = T extends { readonly fileId: FileId }
  ? Omit<T, 'fileId'> & { readonly fileId?: never }
  : never;
export type PatchCreateV2 = WithoutFileId<SourceCreateV2>;

export interface PatchEolChangeV2 {
  readonly kind: 'set_eol';
  readonly fileId: FileId;
  readonly beforeBlob: Sha256;
  readonly beforeEol: TextEolV2;
  readonly afterEol: TextEolV2;
  /** BOM/encoding changes are outside the existing-file source envelope. */
  readonly encoding?: never;
  readonly utf8Bom?: never;
}

export type PatchFileChangeV2 =
  | ExistingPatchChangeV2
  | PatchCreateV2
  | PatchEolChangeV2;

/** Immutable, server-validated proposal; not an authorization credential. */
export interface PatchProposalV2 extends Omit<PatchProposal, 'changes'> {
  readonly schemaVersion: 2;
  readonly changes: readonly [PatchFileChangeV2, ...PatchFileChangeV2[]];
}

export interface PatchReviewRequestV2 {
  readonly schemaVersion: 2;
  readonly scope: Scope;
  readonly patchId: PatchId;
}

export interface PatchReviewV2 extends PatchReview {
  readonly schemaVersion: 2;
}

/** Trusted service input. The HTTP boundary derives requestHash after authorization. */
export interface PatchAcceptanceV2 extends PatchAcceptance {
  readonly schemaVersion: 2;
}

/** Client input cannot supply service hash, writer fence, or review evidence. */
export interface PatchAcceptanceSubmissionV2
  extends Omit<PatchAcceptanceV2, 'requestHash'> {
  readonly requestHash?: never;
  readonly writerEpoch?: never;
  readonly proposalHash?: never;
  readonly reviewedVersions?: never;
  readonly destinationPaths?: never;
  readonly expiresAt?: never;
}

export type PatchErrorCodeV2 =
  | SourceErrorCodeV2
  | Extract<BoundaryErrorCode, 'stale_review'>;

export interface PatchErrorV2 extends Omit<BoundaryError, 'code'> {
  readonly code: PatchErrorCodeV2;
}
export type PatchResultV2<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: PatchErrorV2 };

export interface PatchServiceV2 {
  review(
    context: AuthorizedContext,
    request: PatchReviewRequestV2,
  ): Promise<PatchResultV2<PatchReviewV2>>;
  accept(
    context: AuthorizedContext,
    request: PatchAcceptanceV2,
  ): Promise<PatchResultV2<SavedAcknowledgment>>;
}
```

The `SourceCreateV2` format union is reused without weakening its text-required/binary-forbidden EOL discrimination. utf8Bom is forbidden even on structurally assigned values and is derived from admitted bytes. Patch creates intentionally retain v1's lack of a caller FileId: after post-lock receipt and proposal checks, the authority allocates a fresh FileId inside the one acceptance transaction. Once committed, that identity is preserved by the original receipt and source manifest; identical retries return it without new allocation. An aborted/unpublished attempt has no committed new-file identity to preserve. Proposed-file preview resources use patch ID plus normalized change index/path rather than pretending a source FileId already exists. A type cannot prove allocation or scope ownership; runtime records and validators must.

Do not add wire-byte aliases: patch changes carry blob hashes, not CRDT bytes. Do not add a public trusted proposal-submission endpoint in CID-006. The immutable proposal type is the validated stored object; untrusted production execution capture/publication requires its later producer boundary.

## 3. Identity, hashing and format semantics

### Four identities stay distinct

- `baseCheckpoint` must resolve to a validated, published immutable **CheckpointV2**, including its exact source revision and explicit file-format metadata. Checkpoint IDs share a brand across versions; the ID alone does not prove v2. Never infer absent v1 EOL/BOM metadata or silently upgrade a v1 checkpoint.
- `producerAttemptId` identifies who/what produced a contribution; `executionRevision` identifies that immutable proposed filesystem result. Resolve both through server-owned provenance in the same permitted scope. Neither a Git SHA nor a mutable worktree path substitutes for either identity.
- `PatchId` plus `proposalHash` identifies the immutable normalized set of proposed complete-file changes. A new resolution/rebase is a new proposal/hash and review, never mutation under an existing review token.
- `OperationId` plus returned `SourceRevision` identifies one accepted source transaction. An accepted contribution is the linked proposal and receipt; no additional brand is necessary. A proposal is not source merely because it was published, reviewed, connected on the canvas, or rendered in a diff.

For ARCH-04 only, the acceptance catalog permits a **fixed agent proposal**. Its trusted private fixture importer may register a clearly labeled fixed-fixture producer/execution reference backed by an actual owned Git worktree and immutable captured bytes. It must not fabricate a successful provider attempt or an `ExecutionRevision.capturedBy` claim. Real runtime capture remains ARCH-05; provider lifecycle remains separately blocked. All source/checkpoint/PG/Git/browser acceptance boundaries are real.

### Immutable canonical hashes

Proposal hash: SHA-256 over UTF-8 RFC 8785 canonical JSON `{schemaVersion:2,id,scope,producerAttemptId,baseCheckpoint,executionRevision,changes}`. The stored normalized changes array is ordered and immutable; exclude proposalHash itself, review state, timestamps, actor/session and current source head. Runtime validates all identities, hashes, paths and inapplicable fields before hashing.

Normalize one change group per stable existing FileId and one create per final destination path. An existing file may have at most one update, rename, mode and EOL intent. Delete is exclusive of other changes for that ID; create has final content/format and no follow-on edit. Sort existing groups by FileId UTF-8 byte order and changes within a group by `update`, `mode`, `set_eol`, `rename`, `delete`; append creates sorted by destination path in UTF-8 byte order. Duplicate/ambiguous commands fail, rather than selecting the last one. This ordering defines the hashed proposal, not separate observable partial commits.

Acceptance logical hash: SHA-256 over canonical `{mutationKind:'patch_accept',schemaVersion:2,scope,operationId,patchId,reviewId}`. It excludes trusted requestHash, current actor/session, writer fence, current head, mutable review status, generated create FileIds and generated source operations. The review ID is server-bound to the immutable proposal/hash and its guard records. A new reviewId is a changed body requiring a new operation key. Existing source-append and checkpoint hashes remain unchanged. Widening ARCH-03's trusted operation-kind/result foreign-key constraints to include patch_accept is future ARCH-04 runtime work, not CID-006 implementation.

### Complete-file and EOL behavior

All beforeBlob/beforePath/beforeExecutable/beforeEol fields must agree with the resolved and validated CheckpointV2 and stable FileId. Proposal imports validate the base schema/version, manifest hash and applicable EOL/BOM fields as well as referenced bytes and the complete intended result before publication. A missing base, a v1 checkpoint without v2 format metadata, or inconsistent producer/proposal data is rejected; none is treated as a request to infer format, silently upgrade, or guess a base. This adds no checkpoint migration API.

- Text updates use logical LF text and preserve existing encoding and BOM. Without an explicit set_eol change, afterBlob must render byte-for-byte using the base EOL/BOM. An EOL mismatch cannot silently become a whole-file replacement.
- For a combined update plus set_eol, decode **the update change's afterBlob** using afterEol, preserve BOM, and use its logical text for the text update; EOL remains a separate metadata command. If logical text is unchanged, omit the text edit and retain only EOL intent.
- A standalone set_eol has **no afterBlob field**. Derive its expected rendered bytes from the verified base logical text and preserved BOM plus afterEol, then submit metadata only. Do not invent an afterBlob field, replace the Y.Text, or manufacture a text update for conversion. Empty, no-newline and BOM-only files still carry their explicit format even when the rendered bytes cannot distinguish EOL.
- Same-value set_eol is permitted as explicit intent and advances source eolRevision on acceptance. Every EOL operation also advances FileVersion, so the existing reviewed file-version guard detects same-value/ABA intent after review. Only after that guard matches, derive SourceSetEol's required expectedEolRevision from the locked matching manifest. Do not refresh past a stale file version or add a client-selected EOL guard.
- Existing UTF-8↔binary conversion and BOM add/remove are unsupported and fail visibly. This includes proposed mixed/lone-CR/repeated-leading-BOM bytes for an existing editable file. An explicitly reviewed delete plus create under a **new** FileId may replace a file; it is not disguised as an update or resurrection of a tombstone.
- Binary update is a guarded immutable blob replacement. New binary/opaque files carry encoding binary without text format fields. New text imports preserve their derived BOM and declared EOL using the source-v2 byte rules.
- Rename preserves FileId/history; executable mode remains explicit. A move plus content/mode/EOL change may be one atomic proposal. Validate final occupancy across the full batch, including swaps, destination ancestors and descendants. No temporary path becomes canonical source.
- Ordinary redundant update/mode changes are omitted during normalization; an empty normalized proposal is rejected. An explicit same-value EOL intent is not discarded as byte-identical.

## 4. Review and acceptance semantics to lock with the types

Review requires current accept_patch capability and current scoped provenance. A read-only viewer may inspect immutable proposal/diff content but cannot create an acceptance-capable review or accept. Reviews are workspace-scoped and shareable among currently authorized editors; review IDs are not bearer permissions. Record reviewed_by and accepted_by internally for audit.

Review compares every affected existing file's live identity, path, bytes, encoding, executable mode and EOL/BOM with the proposal's base state. A difference is an explicit conflict—even if edits are on different lines in the same file. No automatic within-file merge is promised. A higher current file version with identical complete relevant state may be reviewed; capture that **current** version. New EOL intent guards the then-current eolRevision. Tombstoned/missing targets conflict. A human resolution creates a new proposal against an explicit new checkpoint and requires a new review.

The server captures all affected existing file versions and destination occupancy from one consistent source state. destinationPaths includes destination names and relevant ancestor guards; final validation also checks namespace-prefix/descendant conflicts. These are optimistic guards, not locks that stop colleagues editing. Keep the exact reviewed source revision/blob references internally with review-owned immutable preview resources; no new public review field is necessary. Source head may advance in unrelated files without invalidating the review. Never compare the current global head to the internal captured revision as an acceptance precondition.

Store the review and its prepared source transformation immutably. Expiry is ten minutes from the database's real clock. Recheck affected versions/occupancy before storing a review if preparation happened outside the workspace lock; concurrent affected changes make the review stale. Do not store a token that describes a mixture of source states.

Acceptance ordering is mandatory:

1. Authenticate and resolve scope, patch and review ownership; authorize current accept_patch capability. Compute the validated acceptance logical hash.
2. Consult the workspace-wide operation registry, including source_append/source_checkpoint/patch_accept kinds. An authorized identical **committed patch acceptance** returns its original receipt before expiry, current source version or writer-fence checks. Changed body/kind conflicts. Revocation never reveals the old result.
3. Begin one checked-out SQL transaction and use the source workspace lock; recheck current membership/session after waits and repeat the receipt lookup. Lock the proposal/review in deterministic order after workspace→membership→session. Require matching immutable proposal hash, unexpired stored review, active source writer, live/tombstone versions, EOL guards and destination occupancy.
4. Apply only the prepared affected-file operations to the **locked current source**. Preserve unrelated changes. Source guards/candidate validation remain authoritative. Acceptance row, consumed proposal/review state, operation identity, source commit/head and outbox commit atomically. There is one new source revision and one receipt, not one transaction per changed file.
5. Return SavedAcknowledgment only after confirmed durable COMMIT or independent recovery of its original committed result. Unknown outcomes retry the identical operation/body. The ordinary source feed publishes the one atomic commit; the patch UI must not separately overwrite native models.

**Explicit lead-approved v2 decision, not a preexisting frozen-v1 guarantee:** one proposal can be accepted once. The product specification's Journey E/status model treats proposals as accepted and reverting as a new inverse proposal. A consumed-proposal record also prevents re-reviewing and repeatedly accepting an already accepted same-value EOL proposal whose bytes remain equal to its base. Two different acceptance IDs racing that proposal produce one committed acceptance; the loser receives stale_review (`Proposal already accepted`), never another operation's receipt under the losing key. A retry of the winning ID/body returns its receipt after current authorization and before consumed-proposal, expiry, file or fence checks—even after expiry/takeover. A changed review ID under that winning operation ID is idempotency_conflict. Ordinary version/occupancy guards remain necessary and independently tested. The lead's decision does not authorize runtime implementation or add a public lifecycle API.

At the patch boundary, stale affected files, EOL intent, tombstones, destination conflicts or expired/consumed review map to stale_review with no subset. Invalid schema/proposal evidence uses the existing invalid_source_update vocabulary; an unsupported transformation uses unsupported_writer. Storage/transport uncertainty uses storage_unavailable, never provider_unavailable or a fabricated stale review. Internal source stale_source/path_conflict during guarded candidate preparation are mapped to stale_review. Forbidden/revoked/idempotency_conflict/stale_writer retain their existing meanings. Messages remain bounded and contain no inaccessible content.

### Source/undo integration limits

Prepared text transformations preserve Y.Text identity and unchanged spans. Capture only actual transaction-local Yjs updates; never use a state-vector encoding that carries cumulative historical metadata DeleteSets (BUG-048). New-file text is already collapsed into final create blobs. All existing source struct/root/delete admission remains strict.

Reuse the existing source transaction builder and persistence path; patch acceptance must not call an independent append transaction and then update patch state afterward. Its trusted mutation-kind/hash is patch_accept; do not misrepresent that hash as the canonical hash of a SourceSubmissionV2. The later runtime packet must factor an internal atomic commit primitive while leaving the public append hash/shape unchanged.

Accepted patches are external committed source events, excluded from ordinary local Y.UndoManager origins. The accepting tab inserts a focused-file history barrier for affected files only after acceptance is durably established; native Ctrl+Z cannot partly reverse a multi-file contribution or skip the barrier. Other users' ordinary text undo retains its existing remote-edit behavior. Revert is a new inverse proposal reviewed against current source; it never resets the workspace, resurrects a tombstoned identity, or erases later human changes. Full inverse-proposal UI remains CID-503, not this type amendment.

## 5. Compatibility and exact type/spec-only validation

If CID-006 is assigned, its bounded scope is the new module, `packages/contracts/type-tests/patch-v2.ts`, a focused patch-protocol-v2 document, and the private package's type-only export entry `"./patch-v2.js": { "types": "./src/patch-v2.ts" }`. The lead owns the package metadata change if needed. Do not edit v1 index.ts, source-v2.ts, old type fixtures/tests, source runtime, services, Theia, board, provider code or runtime locks. No runtime test is warranted for a module containing only type declarations; runtime assertions remain ARCH-04.

Required positive compiler examples: every retained v1 patch operation/service use; UTF-8 LF/CRLF and binary creates; empty-file and same-value EOL intent; compound update/rename/mode/EOL proposal; trusted versus client acceptance; retained review version/destination guards; stale_review and storage_unavailable results; shared SavedAcknowledgment and identity brands.

Required negative examples: missing/wrong schema version; text create without EOL (including a variable, guarding against non-distributive Omit); binary create with format; caller BOM or caller FileId on a preexisting variable; unsupported existing-file encoding/BOM fields on both literals and variables; EOL change with missing beforeBlob/beforeEol; empty proposal; untrusted acceptance carrying requestHash, writerEpoch or review evidence on variables; client submission passed to trusted accept; cross-brand checkpoint/source/execution/patch IDs; success/error envelope confusion; provider-only errors assigned as patch errors; v1 proposal/review/request assigned directly to the corresponding v2 shape. Keep the unchanged v1/source-v2 suites passing and compare their frozen file hashes.

TypeScript is structural: an object with additional v2 fields can still fit a narrower v1 structural type in some expressions. Do not claim a universal nominal separation that the frozen v1 shape cannot provide. Required schemaVersion, distinct v2 imports and strict endpoint decoders prevent silent runtime upgrade. No v1 endpoint is relabeled as v2. Native identity brands prevent accidental domain interchange, not forged runtime credentials.

The package remains type-only; the root index does not re-export v2. Use explicit `.js` type imports under existing NodeNext/TypeScript 5.9 settings. Run the existing root check, the new compile fixtures, independent negative compiler programs, frozen-file digests and packed type-only import validation. Builder compilation does not independently accept the amendment.

## 6. ARCH-04 runtime obligations carried by the amendment

These are required later real proofs, not a claim CID-006 executes them. ARCH-04 remains dependent on accepted ARCH-03 and accepted patch-v2 semantics. Reuse the accepted Theia diff/resource facilities and ordinary source publication; real Git produces/inspects a fixed contribution in an owned isolated worktree. Git is not the source commit authority or a sandbox.

| Case / negative control | Required observation |
| --- | --- |
| P01 exact base/provenance | Published checkpoint, fixed Git contribution and proposal hashes agree; IDs resolve in the same authorized scope; wrong base/execution/patch references fail. No provider/capture success is fabricated. |
| P02 overlap before acceptance | Reviewer sees a proposal; a second actual browser commits to an affected file before accept gets the workspace lock. Entire accept returns stale_review and no source/patch/outbox subset. Removing affected-version checking must fail this assertion. |
| P03 unrelated changes | Second browser edits another file after review. Acceptance succeeds on the new current head and retains those exact bytes/versions. A global-head guard mutant must fail this case; replacing the whole manifest must fail preservation. |
| P04 simultaneous reviewers | Race two reviews/acceptances for one proposal and separate overlapping proposals. One winner per proposal; stale loser is explicit. Same operation/body raced or retried returns one exact receipt. Specifically accept a same-value EOL proposal, then attempt it under a distinct operation/review key: no second EOL intent or source sequence may commit. Bypassing idempotency/consumed state must expose duplicate commits. |
| P05 structural guards | Real rename/delete/mode/create races, tombstones, destination occupancy and prefix collisions; successful rename swaps and combined metadata/content are one atomic source transaction. Disabling occupancy checks must fail. |
| P06 formats | Real bytes include astral Unicode, LF/CRLF, empty/no-newline/BOM-only, binary and opaque files. Explicit EOL changes are metadata-only; same-value and ABA EOL after review make acceptance stale. BOM/encoding conversion is visibly unsupported. No silent normalization. |
| P07 delayed text | Prepare a real ordinary Yjs human update before patch acceptance but deliver it afterward. Retained-span text survives according to ordinary collaborative semantics. A whole-document delete/insert replacement mutant must lose the selected anchor/peer edit and fail. Unseen optimistic text is not falsely claimed to have been part of review. |
| P08 atomic native publication | Two actual Theia sessions, including plugin mirrors, observe one complete multi-file text/structural/EOL source commit. Per-file acceptance or publication mutants must expose partial state and fail. |
| P09 expiry/auth | Ten-minute DB expiry checked with current clock after lock waits; revocation, role downgrade, cross-scope and forged review evidence cannot accept. Winning same-ID receipt still returns after expiry following fresh authorization. |
| P10 real failed storage | Actual PG privilege/storage failure before COMMIT leaves proposal/review unconsumed, no source subset and no saved receipt. A source-then-patch second-transaction mutant must fail the independent SQL join/atomicity oracle. |
| P11 unknown outcome/restart | Reuse ARCH-03's actual selective COMMIT-response loss and process-kill seams. Same-ID recovery returns original patch/source linkage once; changed body conflicts. Restart retains acceptance/audit/outbox; no new execution or new operation ID. |
| P12 undo/inverse | Requester native Ctrl+Z cannot partly undo acceptance or cross its committed barrier. A new inverse proposal encountering later edits conflicts, and an explicit resolved inverse preserves those edits. No canonical Git reset/checkout. |

All cases use independent SQL counts/joins, captured request/receipt identities, source/manifest/blob hashes, actual Git command provenance and separately authenticated browser sessions. The catalog permits a fixed agent proposal only; PG, collaboration, Git and browser behavior cannot be mocked. Failed native requests must retain exact wire/draft evidence, following BUG-048's evidence lesson. Each mutant must fail its intended assertion rather than merely crash or miss a hook.

## 7. Gate and handoff

The independent reviewer should decide the exact type/spec proposal above before implementation. If accepted, the lead may assign type/spec-only CID-006 behind accepted CID-005, preserve frozen v1/source-v2 and commission exact-commit compiler/spec verification. ARCH-03 and ARCH-04 runtime work remain unauthorized until their prerequisite gates and bounded assignments exist.

The broader ARCH-04 implementation packet will reuse this accepted amendment and the finalized ARCH-03 persistence/fault design, with concrete SQL/transport/Theia/Git ownership and commands. It must not invent a second patch engine, bypass source admission, reinterpret unsupported byte formats, or lower the real-boundary acceptance matrix above.

Preparation performed only repository/dependency reads and `/tmp` document creation. No tracked edits, code implementation, Docker/browser/database operation, fixture mutation, live provider call or status advancement occurred.
