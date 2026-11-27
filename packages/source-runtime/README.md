# Shared source runtime

Browser-safe ESM `@canvas/source-runtime`, exported from `index.js` with declarations in `index.d.ts`. Peers are Yjs13.6.33 and the private type-only `@canvas/contracts` package. Install local packages with npm `install-links=true` (packed copies), with direct application dependencies on both peers. Verify Hocuspocus and the shared package resolve the same physical Yjs installation. The named `Y` export is the exact namespace used by the helpers. No Node module or provider harness is imported.

`createSourceDoc`, `ROOT_MANIFEST`, `ROOT_TOMBSTONES`, `fileTypeName`, `getFileText`, `readManifest`, and `cloneSourceDoc` implement the locked layout. Create server-owned Y.Text roots with `doc.getText(fileTypeName(id))`; clients only read admitted roots with `getFileText`. `gc:false` retains inspectable history. Creating a document or decoding a shape does not authorize an update.

`decodeSubmission/Snapshot/Commit/CommitPage/Projection/Saved/Error/SessionInfo` parse unknown JSON into accepted application shapes; update fields are decoded bytes. `encodeSubmission/Snapshot/Commit/CommitPage` produce the source-v2 wire shapes. `decodeResult(value, decoder)` handles JSON success/error envelopes. SSE commit data uses `decodeCommit` directly. All fields are strict; malformed input throws `SourceProtocolError`. These shape decoders do not verify manifest hashes or authenticate scopes; consumers must verify evidence against their authorized workspace. `encodeUpdate/decodeUpdate` enforce canonical padded base64.

`logicalRequestJson/Hash` and `manifestJson/Hash` share canonicalization; hashes use browser/Node WebCrypto. `importUtf8`, `renderText`, `normalizeInsertedText`, and `validateLogicalText` preserve the bounded logical-LF/UTF-16 format policy. Import failures can be explicitly classified as opaque binary by an importer; they are never normalized silently. `LIMITS` is the one proof-limit table.

`npm ci && npm test` runs real codecs, hashes, byte fixtures and Yjs layout tests. The service separately validates full CRDT structures, authorization, storage and projection; this package does not simulate those boundaries.
