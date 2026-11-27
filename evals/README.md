# Acceptance definitions

`acceptance.v1.json` specifies ARCH-01..08 and D01..30. It is a versioned contract, **not** a record of passing tests. Every product scenario is `not_run` and its automation is `not_implemented` in this increment. The supplied runnable code checks catalog structure and the separate CSV fixture only.

```sh
node evals/validate-catalog.mjs
node --test evals/*.test.mjs fixtures/csv-export/tests/*.test.mjs fixtures/csv-export/workspace/test/*.test.mjs
```

The JSON Schema documents the shape. The dependency-free validator additionally checks complete ID coverage, unique IDs, required evidence, and live-boundary requirements. Its successful result has `scope: catalog_structure_only` and verifies zero product scenarios.

`gate` names the delivery gate at which the full scenario belongs; earlier partial probes are useful but cannot pass the full scenario. `liveRequirements` names external services, while `requiredBoundaries` also captures real local components such as Theia and PostgreSQL. An empty external-service list does not authorize replacing required local components with mocks.

Results belong in separate immutable evidence artifacts linked from the lead-owned board. Do not change definition statuses to record a run. Change the catalog version when acceptance meaning changes, and retain the tested catalog hash in evidence so historical results remain interpretable. Version 1 defines a fixed set of 38 scenario IDs; adding or removing scenarios requires an explicit contract version update.

See `docs/evaluation-protocol.md` for gate evidence, expected failure classification, and independent board validation.
