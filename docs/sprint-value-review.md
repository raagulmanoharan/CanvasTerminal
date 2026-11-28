# Sprint value review

Every sprint review must answer the user's three questions:

1. **Is this going to be a truly helpful tool for collaboration?**
2. **Is UX easy enough for people to use over Cursor or VSCode?**
3. **Is it truly enabling multiplayer development?**

The lead records a conclusion for each question, with reasons, evidence and limitations. Technical checks and completed cards alone cannot pass a sprint. A recorded `convincing` verdict is an accountable judgment backed by review reports; the validator cannot determine whether a product is useful or its UX is good.

## Evidence needed for a convincing answer

Use the same three questions at every stage. Choose evidence appropriate to the increment being reviewed, and state what has actually been observed. A proposal, inspection, technical proof and observed user task support different claims.

| Question | Early architecture and design review | Working product review |
| --- | --- | --- |
| Collaboration | Name a real development need and its source, such as the user's request, a supplied workflow or an observed task. Walk through how two collaborators would complete that task, which dependency the increment addresses, and what remains unproved. | Observe a shared task from intent to result. Record how people share context, coordinate work, review changes and recover when something goes wrong. Show which concrete difficulty the tool resolves. |
| UX compared with Cursor or VSCode | Walk through the same relevant task using the proposed workflow and Cursor or VSCode. Account for setup, switching between tools and contexts, finding the right source/run, understanding roles and permissions, and the mental load of new concepts. Identify the basis for each comparison and every unobserved interaction. | Observe people attempting the same or comparable tasks. Record completion, confusion, mistakes, recovery, switching costs and the burden of understanding source, execution, context and agent sessions. Explain why the observed benefit could justify choosing this tool over their existing editor workflow. |
| Multiplayer development | Show an actual two-person work dependency, handoff or concurrent task the design must support. Trace shared source and each person's responsibility through it, including the unresolved concurrency and authorization boundaries. | Run a working two-person journey with a dependency, handoff or concurrent task. Show source changes, attribution, synchronization and review or recovery as relevant to the task. Record the result and remaining limitations. |

An early walkthrough can support a bounded design judgment. It cannot establish that people have used the product successfully or will switch editors. If the unobserved parts leave any answer unproven, record `stop`. The stage of the project does not turn missing evidence into a convincing answer.

Presence indicators and two visible cursors alone do not demonstrate multiplayer development. Two browser sessions or scripted actors can establish technical behavior; they do not establish human ease of use or willingness to adopt. Identify whether each observation involved people, verification actors, scripted sessions or inspection. Do not invent customers, study participants, interviews, task results, retention figures or adoption data.

## Stop and resume

At an actual sprint review, any missing, unconvincing or unproven answer requires the lead to:

1. Record `valueReview.decision: "stop"`, preserve the available reports and state the unresolved reason for each affected answer. Keep the sprint gate unpassed.
2. Explicitly flag the stop to the user: name the question, explain why the evidence is not convincing, describe the effect on the plan and identify what could resolve it.
3. Pause the affected build and next sprint. Read-only investigation, evidence preservation and review preparation can continue. Resume affected implementation only after the user steers a revised plan or convincing evidence permits a reviewed resumption; record that basis.

Do not silently fall back to a weaker goal. Elapsed time, a mock, a successful fixture test or the absence of a reply is not an answer or an approval. A convincing review does not create a separate approval request unless another applicable instruction requires one.

A pending future review is different from an actual review that concluded `stop`. A `null` or absent `valueReview` on an unpassed gate does not halt necessary work within the sprint. Prerequisite gates still prevent dependent sprint implementation. In particular, unfinished S0 architecture repairs may continue while its review is pending.

## Canonical record and enforcement

Only the lead edits `delivery/board.json`. The optional `gate.valueReview` becomes mandatory when a gate has `status: "passed"`. A passing record has this shape; the placeholders below are a template, not evidence:

```json
{
  "decision": "proceed",
  "actor": "<registered gate decision actor>",
  "commit": "<exact full gate decision commit>",
  "answers": {
    "collaboration": {
      "verdict": "convincing",
      "reason": "<evidence-backed conclusion and its limits>",
      "evidenceIds": ["<attached review evidence ID>"]
    },
    "ux": {
      "verdict": "convincing",
      "reason": "<Cursor or VSCode comparison, switching and mental load>",
      "evidenceIds": ["<attached review evidence ID>"]
    },
    "multiplayer": {
      "verdict": "convincing",
      "reason": "<two-person task result and its limits>",
      "evidenceIds": ["<attached review evidence ID>"]
    }
  }
}
```

The policy requires `decision: "proceed"`, a registered actor matching `gate.decision.actor`, and a commit equal to `gate.decision.commit`. All three named answers need exactly the verdict `convincing`, a nonempty reason and at least one evidence ID. `stop`, `unproven`, another verdict, a missing answer or a mismatched actor or commit cannot pass.

Every referenced report must belong to the gate, be attached in `gate.evidence`, have `kind: "review"`, and attest the exact gate decision commit. It must include the check `value_review:<gate.sprint>`; for G0 this is `value_review:S0`. Reports must be usable passing evidence: clean committed source, exit code zero, no signal and explicitly complete output. The boundary must be `local`, `live` or `inspection`, never `mock`. A valid report does not excuse another missing, stale, mocked or unusable report referenced by the same answer. One report may support multiple answers if it actually addresses them.

Existing evidence validation checks the record format, registered report actors and repository-relative artifact digests. Existing `verifyArtifacts` checks artifact existence, content hashes and repository containment for all evidence, including these reports. Use the canonical board CLI, which runs both policy validation and artifact verification:

```sh
node scripts/board.mjs validate
```

These requirements add to the existing technical, dependency, live-boundary, defect and independent review requirements. They do not waive them. A value review check does not replace a gate's required technical checks. An unpassed gate remains an unverified prerequisite, so later sprint work cannot advance through it.

## Review report template

Record a report for the exact candidate commit and identify the reviewer, date, environment, command or review procedure, and observation boundary. Use this structure for each question, either in separate reports or in one report that clearly covers all three:

```text
Sprint / gate:
Exact candidate commit:
Reviewer / date / environment / procedure / boundary:
Question (copy the exact question):
Evidence: task and need source, artifacts, actual observations,
          comparison workflow, and people or verification actors involved.
Conclusion: convincing | not_convincing | unproven, with reasons.
Unresolved: missing observations, failures, assumptions and limitations.
Decision: proceed | stop, with the reason and any scope affected.
User flag if stopped: what was reported to the user and when;
                      affected work paused; proposed next action.
Resumption basis, if applicable: revised user steering or the new evidence
                               and reviewed conclusion.
```

Preserve adverse observations. A report command completing successfully only means the report was recorded successfully; its contents and the lead's reasons still need review. Passing synthetic policy fixtures below proves the enforcement behavior, not a convincing answer about this product.

## Baseline and policy checks

At the implementation baseline `ba962d25fff5f04b7017701d7a60276e2e15918b` (2026-11-28), no sprint gate was passed. The S0 UX comparison was **UNPROVEN**; no observed user comparison or convincing UX conclusion is claimed. R-01's genuine native cross-file rename proof exposed the open S1 defect BUG-061. That technical failure is not evidence of product value. S0 architecture work and repair remained in progress; its value review had not yet passed.

`tests/sprint-value-review.test.mjs` uses explicitly synthetic records to verify blocked technical-only progression, missing or unconvincing answers, exact-commit binding, usable non-mock reports, the later-sprint prerequisite chain, pending in-sprint repair and the existing artifact verifier. Its positive control permits normal progression with all three qualifying recorded answers. None of these fixtures, test verdicts or generated temporary reports is usability evidence.
