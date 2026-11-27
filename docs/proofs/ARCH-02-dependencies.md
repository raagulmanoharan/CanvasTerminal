# ARCH02 dependency recommendation (metadata/source only)

Use official `docker.io/library/postgres:18.7-bookworm@sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763` with `platform: linux/amd64`. The multiarch index is `sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35`. Registry index, manifest and config hashes were independently verified; no layers were downloaded and no image/container was run. The official support page lists PostgreSQL18.7 as supported through November14,2030.

The image contains `PG_VERSION=18.7-1.pgdg12+5`, `PGDATA=/var/lib/postgresql/18/docker`, and declares the persistent volume at **`/var/lib/postgresql`**. Do not copy a pre18 `/var/lib/postgresql/data` mount layout into this proof.

Pin `pg@8.23.1` (MIT; Node>=16) with `@types/pg@8.23.1` (MIT; TypeScript5.6 minimum) and `@types/node@24.19.4` (MIT; TypeScript5.6 minimum). Reuse Node24.22.1 and TypeScript5.9.3. Exact registry URLs, SHA512 integrities, archive verification, license-file hashes and a 16-package candidate graph are in `inventory.json`. No native pg addon is required. The isolated Node service may omit optional pg-cloudflare; do not globally omit optional dependencies from the existing Theia tree. This metadata graph is not an installed lockfile: the implementation must record the actual lockfile and use immutable installs.

Keep the already-audited direct runtime pins `@hocuspocus/server@4.9.0`, `yjs@13.6.33`, `y-protocols@1.0.7`. Hocuspocus requires the latter two as peers, so declare them explicitly even without direct imports. Node builtins cover HTTP, hashing, files, paths, timers and cancellation. No new web framework, ORM, Redis, queue framework or object-store SDK is needed for this bounded proof.

Use one checked-out pg client across each SQL transaction. The source commit, ordered log, receipt and outbox must commit together with ordinary logged tables and PostgreSQL durability settings enabled. Verify those settings and persistence later against this real server; no runtime compatibility or durability claim is made here.

ARCH02 may use local content-addressed blobs, but these must be actual persistent files. Hash and validate bytes, fsync a temporary file, publish an immutable name without overwriting changed bytes, and fsync its directory before committing references in PostgreSQL. Publish blobs first; orphaned unreferenced files after interruption are tolerable, missing committed blobs are not. Surface write/fsync/commit failure as storage_unavailable without a durable-success receipt. Avoid eager blob garbage collection. Object storage and checkpoint crash qualification can wait for ARCH03; this does not defer ARCH02's real database/blob persistence.

Evidence status: **runtime not_run**. This work used registry metadata, small npm source archives and official support/source pages only. No image pull, container operation, workspace install or tracked-file edit was performed.
