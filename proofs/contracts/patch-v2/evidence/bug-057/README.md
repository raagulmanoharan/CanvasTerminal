# BUG-057: isolated compiler tests must reject for the intended reason

The public contract and protocol are unchanged. Independent V/Q review found that imported fixture values annotated as the full `FileChange` union lost the local discriminant narrowing available in the inline fixture. Spreading imported `legacyUpdate` then introduced a hypothetical create branch. The isolated EOL/BOM cases failed because that branch lacked encoding, even when the intended optional-never guard was removed. A builder probe also confirmed this for the before/after-EOL pair. The original inline expected-error fixture correctly detected these weakenings. The encoding-variable control was already mutation-sensitive; it is not classified as another original false signal.

The repair narrows all five exported legacy values with `Extract<FileChange, { kind: ... }>` and regenerates positive/isolated/packed consumers from the fixture. It adds an explicit diagnostic code and relevant message requirements for every one of the 47 named negatives. Some legitimate union diagnostics describe the closest alternate branch rather than the forbidden property, so six cases also require an actual causal weakening control:

| Named case | In-memory weakening | Required observation |
| --- | --- | --- |
| update_eol_variable | Remove only existing-file `eol?: never` | Reject normally; compile when removed |
| update_bom_variable | Remove only existing-file `utf8Bom?: never` | Reject normally; compile when removed |
| update_encoding_variable | Remove only existing-file `encoding?: never` | Reject normally; compile when removed |
| update_eol_pair_variable | Remove only existing-file beforeEol/afterEol optional-never pair | Reject normally; compile when removed |
| update_encoding_literal | Widen only existing-file encoding to optional `'utf8' \| 'binary'` | Reject normally; compile when allowed; removal alone would leave literal excess-property checking |
| binary_create_has_eol_variable | Widen only the binary SourceCreateV2 branch's EOL to optional TextEolV2 | Reject normally; compile when allowed |

The probe uses the actual installed TypeScript 5.9.3 `createProgram`/compiler host and overlays only the selected source text in memory. It never edits a public declaration. Each control also checks that the corresponding inline expected-error directive becomes unused. Syntax/import/support errors, unexpected extra diagnostics and merely failing somewhere are not accepted. Real CLI compiler invocations still run for every isolated program, the full unchanged v1/source-v2 plus new fixture, and the fresh packed consumer.

Reproduce from the repository root with a fresh output path:

```sh
node proofs/contracts/patch-v2/evidence/verify.mjs --output /tmp/cid006-bug057-unique --contracts-only
```

`weakening-probe.mjs before` is for the original broad fixture snapshot; `after` is the current narrowed fixture. The runner uses `after`. Historical before/failure results and original wrong-reason compiler output remain preserved; the follow-up manifest identifies the exact repaired test commit, logs, tarball and hashes. Source and protocol hashes are checked against the original reviewed candidate. No source/SQL/Theia/provider implementation or broad root/runtime acceptance is part of this repair. Independent verification and bug closure belong to the lead and reviewers.
