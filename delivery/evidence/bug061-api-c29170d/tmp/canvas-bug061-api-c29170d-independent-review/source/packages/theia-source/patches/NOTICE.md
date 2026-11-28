# Maintained harness patches

Theia framework 1.77.0 is published from gitHead `9c6d81590b559ee8a78a7808203674f3127411f1`. Its source headers license the patched plugin/Monaco integration and reference collection files under **EPL-2.0 OR GPL-2.0-only WITH Classpath-exception-2.0**. Those headers remain intact. These changes do not relicense Theia under this adapter package's MIT license.

The Monaco editor core 1.108.201 files retain Microsoft's MIT headers and their upstream `LICENSE` and `ThirdPartyNotices.txt` in the installed package. The narrow changes expose synchronous content/lifecycle event deferral, route guarded native formatting, and block source EOL/native undo bypasses. The bundle still uses the existing Theia Monaco registry.

`manifest.json` records every upstream package/version/path and exact before/after SHA-256, together with readable unique replacement fragments. `apply.mjs` rejects unknown preimages, unknown package versions, or unexpected postimages. Regenerating the manifest is an explicit review action against the inspected published packages; it is not an automatic upgrade mechanism.

The plugin patch introduces an internal presentation batch RPC, validates all touched document mirrors before installation, defers lifecycle callbacks, and preserves actual dirty state on a completed save. The source-scoped reference disposal guard prevents an old wrapper from deleting a later model under a reused URI key. Noncanonical disposal retains stock behavior. Source transaction semantics and persistence remain in the independently owned source service.

The native MonacoEditor creation patch invokes the canonical adapter before its second model-reference acquisition and disposes the actual partially constructed editor on a canonical initialization failure. The private proof gate holds that genuine interval; the adapter rejects a renamed, deleted or disposed binding before reacquiring its old URI. Ordinary editors keep the original initialization path. The surrounding source-scoped provider also releases the initial reference and scoped context after failed construction.

Yjs 13.6.33, y-protocols 1.0.7, and Hocuspocus provider 4.9.0 are MIT-licensed dependencies. The adapter uses the shared source-runtime LF/byte codec and a small custom binding to the native model; it does not bundle the standalone Monaco dependency from y-monaco. Original y-monaco 0.1.6 informed the inspected transaction/relative-selection seams but is not copied or included as a runtime dependency.
