# ARCH-02 Theia adapter launch contract

This is an in-progress real Theia adapter, not an ARCH-02 acceptance result. The initial checkpoint covers app wiring, pinned patches, source-client/binding code and real-library regression checks. It has not passed the integrated browser/authority, formatter, lifecycle, history, recovery or OS-mount tests.

The image retains the existing pinned Theia app and curated VS Code TypeScript extensions. Its entrypoint is `node /opt/canvas/theia/source-entrypoint.mjs`. Set `CANVAS_COLLABORATIVE_SOURCE=1` for the source proof. That mode starts Theia on internal port 3001 with workspace `/workspace/repo` and does not seed, chmod, or write the workspace. Without the flag it delegates to the unchanged ARCH-01 routing entrypoint.

Mount the source projector's populated volume at `/workspace/repo:ro`. The image runs as `node` (UID/GID 1000); projected files need readable modes (0644 or 0755 for executable files), parent directories 0755, and no writable alias/CAS/projector credentials. `/home/node` remains writable for ordinary Theia/plugin state outside canonical source. Publish no backend ports; the proof gateway authenticates HTTP/WebSocket traffic. The backend `/__canvas-source/config` only advertises the feature flag and canonical root. Source identities come exclusively from authenticated `GET /__source-proof/session` through the gateway; no credentials or actor identity are supplied to the Theia image.

Build context includes `apps/theia`, `packages/theia-source`, `packages/source-runtime`, `packages/contracts`, `proofs/workspace-routing`, and this adapter directory. The app uses repository-local `file:` dependencies with `install-links=true`: npm packs them into its own installation, avoiding their development node_modules. The app directly installs the private type-only `@canvas/contracts` package; shared declarations import that package. The custom esbuild configuration aliases Yjs and Monaco to the app's single pinned installed copies and records the bundle input graph for duplicate-runtime checking. Do not infer constructor identity from package versions alone.

Patch application: `node packages/theia-source/patches/apply.mjs --node-modules=apps/theia/node_modules`; verify with the same command plus `--verify`. Each upstream file is accepted only at its pinned original or patched SHA-256, with exact package versions. The patch manifest modifies the existing native TextModel content-event deferral and plugin document RPC/mirror install phases; it does not add another editor or source authority. Regeneration is explicit and requires the inspected published package source directory.

For a clean install, run library checks from the actual packed app package: `node --test --test-isolation=none apps/theia/node_modules/@canvas/theia-source/test/*.test.mjs`. This needs no development node_modules link. Repack local file dependencies after every source change and verify the installed source hashes before build/qualification. These checks include the actual installed Theia plugin document classes and stock-path negative controls. They do not qualify PostgreSQL, native browser/formatter behavior, mount isolation, or a release gate; those require the integrated independent proof.

The ordered committed application replica, optimistic local replica, and Hocuspocus raw mirror are separate objects. Commit validation uses only an exact clone of the first; it verifies the manifest and UTF-8 rendered-byte hashes before updating the editor replica. A dedicated regression includes pending local text and a raw mirror ahead of the application cursor. Source saves retain a watermark over already-issued operations, including receipts that arrived before manual Save. The native command/formatter path still requires a real browser observation after those receipts clear the durability dirty state.

Semantic text batches capture the update event from one private staged Yjs transaction, including all affected files. They do not encode a state-vector difference of the whole history: that also includes historical deletion sets for server-owned metadata (BUG-048). A no-op bulk text group emits no source edit, and a no-op local capture uses a fresh empty Yjs update. The service's plain-text/root/deletion admission rules remain unchanged.

Before/after evidence for the native `Position` validation regression lives in `evidence/`. The failed run is retained with its actual patched-file hashes; it is not a live runtime or release result.

Canonical whole-document formatting reports failures through the real Theia MessageService at the native provider boundary, then rethrows. Begin/provider/response/minimal-edit/cancellation/apply failures all dispose their native cancellation source. Notification dismissal is not awaited, and a rejection cannot become a successful format or format-on-save. BUG-046's original native stale-format UI failure is retained; component checks do not substitute for repeating that actual UI flow.

Unsupported writers fail visibly. The stock disk provider is wrapped for canonical writes, descriptor writes, rename/copy/delete/mkdir, and upload overwrite. The read-only OS mount is a separate required boundary against plugin Node/shell/Git writes. Its effectiveness must be observed in the real runtime.

Rename keeps FileId/Y.Text/history and replaces the URI-bound native model. The pinned registry hook reserves old/new URIs, waits for existing factories, fences later opens, and adopts the replacement with a counted reference. Clean deletion removes its native model; deletion with pending local work preserves an explicitly unsaved, read-only draft. Ordered source publication waits for document-mirror and native file-operation notifications; asynchronous view reopening is separate and retains a model reference on failure. Real pending-open, repeated-rename/delete, callback-time lifecycle and failed-reopen scenarios remain required browser checks. The new library tests exercise the exact installed registry hooks with real reference counting and minimal disposable values; they do not qualify native view behavior.

## Native proof command interface

The ordinary generated Theia frontend already exports `window.theia.container`. The adapter binds `Symbol.for('canvas.source.command-service.v1')` as an alias of its real `CommandRegistry`. A verifier can invoke `window.theia.container.get(Symbol.for('canvas.source.command-service.v1')).executeCommand(id, ...args)`. This calls the native command service; it is not a synthetic editor or alternate model API. Use native UI for actual typing, format, Ctrl+S, EOL and undo tests.

The installed VS Code proof extension activates only in collaborative mode. Its command IDs are prefixed `canvasSourceProof.`:

| Command | Argument | Observed result |
| --- | --- | --- |
| `snapshot` | Relative-path array | Real plugin documents' text, EOL, version, dirty/closed state and open URI set |
| `observe` | `{paths,nonce}` | Registers synchronous native change/save/open/close and file-operation listeners; missing future paths may be included |
| `observations` | Nonce string | Returns callback-time snapshots plus frontend state; also writes `/home/node/canvas-source-proof/<nonce>.json` |
| `apply` | `{operations}` | Calls real `vscode.workspace.applyEdit`; returns its result and document snapshot |
| `save` / `format` | Relative path | Calls the real document save/native formatter; supplements rather than replaces UI tests |
| `writeProbe` | `{path,kind,text}`, kind `vscode-fs` or `node-fs` | Attempts the actual writer and reports its result; independent checks must verify source/projected bytes |
| `task` | `{nonce,script}` with a verifier-owned harmless Node script | Runs actual `vscode.tasks.executeTask(ShellExecution)`; records native start PID/end exit code and `/home/node/canvas-source-proof/<nonce>-task.json` |
| `frontend` | `{command,args}` | Invokes a `canvas.source.*` command through the real VS Code command bridge |

WorkspaceEdit operations use `kind:'text'` with zero-based `startLine,startCharacter,endLine,endCharacter,text`; `create`/`delete` with `path`; `rename` with `path,newPath`; or `eol` with the VS Code EndOfLine enum. Unsupported options must not be represented as successful changes.

Compound WorkspaceEdits combining an existing file's EOL change with text/structural operations are explicitly unsupported in this bounded envelope. They fail before blob admission or source append; no edit is split into a successful prefix. Independent verification must invoke the actual WorkspaceEdit and show unchanged authoritative revision, SQL manifest and projected bytes. Standalone EOL conversion remains supported through the guarded history dispatcher.

For deterministic races, set the private container environment `CANVAS_SOURCE_PROOF_INSTRUMENTATION=1`. `canvas.source.proof.arm({kind,mode,fileId?})` returns a gate ID; `kind` is `save-barrier`, `formatter-response`, `eol-receipt` or `widget-before-init`, and `mode` is `pause` or `fail` (EOL and widget gates accept pause only). `canvas.source.proof.inspect` records reached gates with exact operation IDs, EOL receipts, actual curated formatter result identity or native model identity. `canvas.source.proof.release(id)` resumes a reached pause. A save pause occurs after capturing its genuine operation watermark, before awaiting/announcing completion; it cannot fabricate a receipt or dirty state. A formatter pause/failure occurs after the real provider returned and before stale-result validation/application. An EOL pause occurs after its genuine durable receipt and reconciliation, before the local history continuation; peer source commits can still arrive during the pause. Unarmed gates leave the ordinary path unchanged.

The widget gate is inside the pinned native `MonacoEditor.init`, after `MonacoEditorProvider` acquired the first counted model reference and the genuine editor control was constructed, before `init` reacquires its URI and before widget registration. Its reached payload records `fileId`, `requestedUri`, actual `modelId`/`modelVersion`, `sourceRevision`, lifecycle `generation`, and stage `MonacoEditor.init-before-second-model-reference`. Start a real Quick Open, hold this gate, admit a peer rename/delete, then release. A stale/deleted/disposed binding explicitly rejects with `stale_source`; the failed native editor is disposed and its initial model reference/scoped context are released. No synthetic editor is substituted. Open the current renamed path normally afterward. This is anticipated lifecycle coverage from source review; an actual browser failure has not been claimed.

BUG-045 adds a second, synchronous validation after the awaited model-reference acquisition: its result must be the original current wrapper/model. If the URI was recycled or the original was disposed during that await, the newly acquired reference is released before failed-control/provider cleanup. The original exact-method failure and unchanged independent probe output are retained separately; this component failure is not presented as a browser reproduction.

`canvas.source.inspect` includes each bound model's actual `modelId` and `runtimeIdentity.nativeEditors`, the native registry's `{editorId,modelId,uri}` controls. Compare these before and after a rejected open to detect orphan controls or recreated old URIs. `canvas.source.observeNative(paths)` captures callback-time arrays with each stable file ID's current URI, actual model ID/version, text, EOL and dirty state; a removed binding is recorded as `{fileId,absent:true}` instead of reading its disposed model. Re-arm this observer after model replacement. Native pending-widget behavior still requires the independent two-browser test; patch hash checks and component tests do not qualify it.

## Deliberately broken runtime variants

The launcher selects `CANVAS_SOURCE_PROOF_VARIANT` privately on a fresh owned fixture; it defaults to `none`. Every other value requires collaborative mode and `CANVAS_SOURCE_PROOF_INSTRUMENTATION=1`. Invalid values fail startup. There is no public variant-toggle endpoint. These branches change real behavior; the verifier must observe the expected defect through its ordinary native browser/source oracle. Merely returning a variant name is not evidence.

| Variant | Actual changed path | Required failed observation |
| --- | --- | --- |
| `native-immediate` | Omits native model content/lifecycle event deferral | First native callback reads one new and one old affected model |
| `plugin-per-file` | Calls the real stock per-file document RPCs | First plugin callback sees mixed affected document mirrors |
| `saved-clean` | Calls stock `$acceptModelSaved` for the older completion | Plugin saved callback clears dirty while a newer edit is pending |
| `whole-file-overwrite` | Replaces the entire Y.Text from the native model on every local edit | Concurrent native edits violate the expected intent-preserving merged text |
| `partial-bulk` | Applies a multi-edit WorkspaceEdit as separately committed prefixes | Atomicity oracle sees a partial state, including when a later edit fails |
| `wrong-crlf-offset` | Applies raw Monaco CRLF offsets directly to LF Y.Text | Real multi-line edits diverge from expected source/rendered bytes |
| `global-undo` | Native focused Undo/Redo selects the last locally edited file | Ctrl+Z in A changes B after a later independent local edit in B |
| `premature-save` | Emits native Saved and clears model dirty before awaiting durability | Saved occurs while that file's operation has no durable receipt |

The writable-projection negative control belongs to orchestration: mount the isolated candidate projection writable and use the real Node/shell writer probe. The source authority and immutable blobs remain separate. All runtime variants still require independent real-browser execution; library controls alone do not qualify them.
