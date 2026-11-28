import datetime,hashlib,json,pathlib
root=pathlib.Path(__file__).parent
p=pathlib.Path('/tmp/canvas-bug061-q-after-plan-v1/plan.json')
m=pathlib.Path('/tmp/canvas-bug061-q-after-plan-v1/manifest.json')
sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
review={
 'schemaVersion':1,'role':'V','reviewer':'/root/independent_review','kind':'independent_Q_plan_preparation_review',
 'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'input':{'path':str(p),'sha256':sha(p),'bytes':p.stat().st_size,'manifestPath':str(m),'manifestSha256':sha(m)},
 'disposition':'Approve bounded preparation direction with the listed requirements for later probe approval. This is not approval of a probe, source implementation, runtime execution, repaired behavior or any product gate.',
 'artifactChecks':{'planSha256Matches':sha(p)=='bcd195aff2a806d39239572ff261792d42c238d99bf9f2abfedacf898f05fdee',
                   'manifestSha256Matches':sha(m)=='c29e233dda47418fa9efd7f7d6260ea341fdd4e0fd00ea761594b0ee31551a65',
                   'entriesVerified':1,'record':'input-checks.json'},
 'soundPreparationBoundaries':[
  'Controlled provider deferred inside the actual patched native invocation; capture and durable setup must precede provider entry and target mutation. No proof gate stands in for compute origin.',
  'Exact immutable candidate guard/native functions and ResourceEdit conversion are the subject. Record any extraction/transformation; do not reimplement the guard/control flow under test.',
  'Separate own pending durable flush/setup rejection from allowed unrelated-file changes after capture. No blanket source-head guard.',
  'Lazy discovery and pre-resolve captures remain distinct and immutable; original provider and candidate identity reach the real resolver; edit+command failures must notify and stop the command.',
  'Ten bounded component groups and six temporary verifier controls do not replace full seventeen normal, nine actual mutant or two scratch requirements.',
  'Original unsafe evidence and original851/e0d87 runners remain immutable. A later exact source-pin/attribution-only851 successor needs exact diff and independent approval after candidate freeze.',
  'A genuine repaired native diagnostic must observe protected old-result rejection and fresh explicit current-state success before BUG061 can resolve. Actual alternative outcomes remain honestly classified, preserved and unqualified.',
  'No probe authoring or execution before exact source interface freeze and independent probe review; no browser/DB/container/service/provider operation authorized by this plan.'
 ],
 'additionalRequiredProbeAssertions':[
  {'id':'Q61-V-1','requirement':'Exercise reused and mutated original lazy action identity while source versions remain unchanged. Old owner must invalidate/reject and fresh registration remain usable. Changing B in every reuse case can mask a missing ownership guard.'},
  {'id':'Q61-V-2','requirement':'Mutate observed candidate/cache/edit/command fields, including mutation before later registration and after resolve. Confirm fresh per-call known-field/command/argument-array containers preserve the selected invocation and old captures cannot refresh; original candidate is still passed to actual resolver.'},
  {'id':'Q61-V-3','requirement':'Retain separately reviewed structural checks for pending create/rename destination paths even when initially absent, and valid virtual create/rename-then-text batch behavior.'},
  {'id':'Q61-V-4','requirement':'Retain separately reviewed nested guarded EOL stale callback after inner flush: no enqueue, undo/redo unchanged. Distinguish this from an actual admitted/rejected EOL intent barrier policy.'},
  {'id':'Q61-V-5','requirement':'State upload side-effect timing precisely. A stale result already observable at a guard before upload must start no new upload/enqueue; a change during an already started async upload may leave a blob transfer but must prevent semantic append.'}
 ],
 'probeReviewStillRequired':[
  'Exact final implementation interface, candidate/source/native postimages and dependency hashes.',
  'Actual extraction/import provenance of non-exported native functions, with exact diffs and no shadow implementation.',
  'Deterministic event trace proving capture before provider invocation/mutation and meaningful negative-control failures.',
  'Independent assertions over effects/preconditions/identity/history/notification/command ordering, with every failure retained.',
  'Any unavailable actual native seam recorded as a gap rather than replaced by an invented equivalent.'
 ],
 'limits':['Reviewer only read plan and manifest; no probe authored or executed.','No source or frozen runner was modified.','E2B/Anthropic/OpenAI live acceptance remains blocked.'],
 'probeApproved':False,'sourceApproved':False,'runtimeExecuted':False,
 'architectureProofsVerified':[],'productReleaseGatesPassed':[],'normalGroupsQualified':[],'mutantsQualified':[],'scratchQualified':[],
 'commands':{'path':str(root/'command-index.json'),'hashBinding':'Flat manifest covers final bytes of complete stdout/stderr/actual-exit command metadata.'}
}
(root/'review.json').write_text(json.dumps(review,indent=2)+'\n')
print(json.dumps({'path':str(root/'review.json'),'sha256':sha(root/'review.json'),'disposition':review['disposition']}))
