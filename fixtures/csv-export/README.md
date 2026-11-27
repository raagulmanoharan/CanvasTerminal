# CSV export evaluation fixture v1

This is a deterministic, dependency-free JavaScript task repository and an independent behavior oracle. It is **not** a Canvas IDE implementation or a product acceptance result.

## Layout and visibility

- `workspace/`: agent-visible starter repository; the existing JSON endpoint works and CSV is intentionally absent.
- `instruction.md`: task contract given to the agent.
- `reference/`: known-good solution used only to self-check the oracle. Never copy it into the task workspace.
- `verifier/`: independent assertions and CSV parser. Expected rows are literal oracle data, not computed by candidate filter/escaping functions.
- `tests/`: harness self-tests, including rejection of known-bad candidates.
- `task.json`: versioned task manifest and packaging boundaries.

## Commands

From the Canvas IDE repository root:

```sh
node --test fixtures/csv-export/workspace/test/*.test.mjs fixtures/csv-export/tests/*.test.mjs
node fixtures/csv-export/verifier/verify.mjs fixtures/csv-export/reference/solution.mjs
node fixtures/csv-export/verifier/verify.mjs fixtures/csv-export/workspace/src/app.mjs
```

The reference verifier exits 0. The starter verifier is **expected to exit 1** because CSV has not been implemented; its JSON-preservation check still passes. A loader/configuration error exits 2 and is not an expected task failure.

The self-test rejects authorization bypass, unnecessarily requiring read permission for export, ignored filters, malformed quoting, eager buffering, and record consumption between header fragments. Valid quoted headers and headers split across transport chunks are accepted. All self-test successes mean the fixture/oracle behaves as intended. They verify no ARCH or D product scenarios.

## Evaluation isolation

The local verifier imports candidates into its own Node process for controlled fixture self-tests. It is not an adversarial-code security boundary. Production evaluation must execute untrusted candidates in an isolated runtime, keep the verifier and reference outside the agent's accessible filesystem, impose external time/output limits, and send captured artifacts to an independent verifier. Passing this local fixture does not prove that isolation exists.

Only copy `workspace/` and the instruction into an agent task. Give every trial a fresh workspace. Preserve this committed baseline and compare native versus product-integrated harnesses on the same task and runtime versions. Do not upload private task results to a public leaderboard by default.
