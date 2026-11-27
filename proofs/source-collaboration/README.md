# Collaborative source architecture proof

This private local proof combines actual PostgreSQL, a durable source authority,
Hocuspocus's read-only committed mirror, a pinned Theia application, and the scoped
gateway. It is a prerequisite experiment, not the infinite-canvas product or a
production authentication service. Live agent/provider acceptance stays blocked.

## Build and run

The candidate must be committed and clean. Run from the repository root with
Node24 and a working Docker daemon:

```sh
node scripts/proofs/source-collaboration-build.mjs .local/arch02-build-unique
node scripts/proofs/source-collaboration.mjs start .local/arch02/state.json
node scripts/proofs/source-collaboration.mjs status .local/arch02/state.json
node scripts/proofs/source-collaboration.mjs logs .local/arch02/state.json .local/arch02/logs
node scripts/proofs/source-collaboration.mjs stop .local/arch02/state.json
```

Use a fresh output/state path for each candidate. The build archives one exact Git
commit, records every context file digest, and labels all three images with that
revision, context digest, and role. Ignored files cannot enter the context. The
optional environment-provided proxy CA is supplied through ephemeral BuildKit
secret mounts; TLS verification stays enabled.

The launcher publishes only the gateway on loopback port4342 (`ARCH02_PORT` may
override it). It prints the unique local origin and keeps private fixture
credentials in a0700 run directory with0400 files. Automated acceptance reads
these files without printing their values. This proof uses local Alice/Bob/Vera
sessions; it has no external credentials and no production account system.

## Boundaries and evidence

- PostgreSQL administrative access is separate from the non-superuser application
  role. A database permission fault can therefore exercise real failed storage.
- Only the source process has writable CAS and source-projection volumes. Theia
  receives the projection read-only and no source/database credentials. Native
  workbench admission is owner/editor-only because its RPC includes process/PTY
  capabilities. Viewers retain source API/sync reads; a product viewer UI is later
  work.
- The seed is13 public byte fixtures committed through the actual HTTP API. Theia
  starts only after the matching durable projection acknowledgment. Seed success
  and backend readiness are setup checks, not collaboration acceptance.
- The private Theia process enables proof instrumentation for native/plugin event
  observations and deterministic save/formatter pauses. These controls use the
  authenticated native command service, cannot synthesize a durable receipt, and
  are not source API mutation routes.
- Logs retain stdout and stderr separately with collection result metadata and
  credential redaction. Review the recorded exit/signal/completeness fields before
  using any log as evidence.
- Resources have fixed run-specific names and ownership labels. Status/logs/stop
  reconcile interrupted state writes without touching unrelated resources.
  Stop retains data volumes by default; append `--remove-data` only when the
  evidence is collected and the task-owned fixture data is no longer needed.
- Starting a second projector against an active projection is unsupported. Stop
  and confirm the old owned process is gone before replacement; crash takeover
  belongs to ARCH-03. Closing a browser does not request process termination.

Acceptance must use two real authenticated browsers and independent source,
projection, plugin/native-event and byte observations on the same committed
candidate. Gateway fixture tests, service author tests, and TypeScript builds
cannot independently pass ARCH-02. The accepted implementation/runtime packets
describe the exact writer envelope and unsupported operations.

`npm run check` retains the foundation/delivery checks. After installing locked
dependencies in the shared runtime, service, and actual Theia app, run
`npm run check:source-components` for the authored component suites in separate
processes. Those tests are additional regression checks; they do not replace
independent real-stack acceptance or the later recovery and provider gates.

Independent verifiers may select a private negative control with `ARCH02_VARIANT`
when starting a fresh fixture. Default `none` is the only baseline. Supported
controls are `native-immediate`, `plugin-per-file`, `saved-clean`,
`whole-file-overwrite`, `partial-bulk`, `wrong-crlf-offset`, `global-undo`,
`premature-save`, and `writable-mount`. Each deliberately breaks a real boundary;
the verifier must observe the corresponding unchanged acceptance assertion fail.
A different startup error does not count. The mode is recorded in private state
and the native environment/mount configuration; there is no public toggle.
