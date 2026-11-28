import datetime,hashlib,json,pathlib
root=pathlib.Path(__file__).parent
sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
source=json.loads((root/'source-identity.json').read_text())
final=json.loads((root/'final-read-only-source-check.json').read_text())
review={
 'schemaVersion':1,'kind':'independent_BUG061_compute_start_design_review','role':'V','reviewer':'/root/independent_review',
 'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'base':'532e91a33765b71cfa5955fb3b8dc8029b441afc',
 'design':{'version':2,'path':'/tmp/canvas-bug061-design-v2.md','sha256':sha(root/'design-v2.md'),'bytes':(root/'design-v2.md').stat().st_size},
 'previousDesign':{'version':1,'path':'/tmp/canvas-bug061-design-v1.md','sha256':'0d51fa16e4a3b7ee1c19614490de6e5eeb99b444afa6777ce35885d0b93357bf'},
 'disposition':'Approve exact V2 design for root-authorized bounded implementation. V1 observations are resolved at design level. This is not approval of an implementation, exact callable source/probe interface, component execution, runtime, BUG061 resolution or a product gate.',
 'designApproved':True,'implementationApproved':False,'probeApproved':False,'runtimeExecuted':False,
 'basis':{
  'actualFailureReview':{'path':'/tmp/canvas-v-independent-r01-review-20261128/review.json','sha256':'5595ae3d356ea134573b40a4b9edadc1f6e257ad9b5d0b78c1f965fccd031fdb'},
  'method':'Read exact frozen V1 and full V1/V2 diff; inspect pinned native provider loops, cancellation/disposal and action application/resolve; audit current source manifest writers, publication, binding, bulk staging and nested EOL enqueue; compare selected Git source bytes and before/after native hashes. No code or fixture operation.',
  'source':source,'finalReadOnlyState':final,
  'gitSourceFilesMatched':7,'sourceAndNativeHashesUnchanged':11,
  'nativePackage':{'name':'@theia/monaco-editor-core','version':'1.108.201'},
  'diff':{'commandRecord':'16-command.json','stdout':'16-stdout.txt','stderr':'16-stderr.txt','actualExitCode':1,'classification':'Expected diff exit1 because V2 includes agreed amendments; not a check failure.'}},
 'reviewedDesignDecisions':[
  {'boundary':'Actual provider computation start','assessment':'Capture immediately before each real RenameSkeleton provider call and each getCodeActions provider branch after durable flush/publication setup. A capture only before the test gate or after the provider would leave the observed source-basis gap.'},
  {'boundary':'Own pending text and setup identity','assessment':'Record initiating native identity/content version before async setup; flush/ack prior optimistic work, wait publication, reject changed retained Map or initiating binding/model/path/content, then invoke provider. Clean unchanged own acknowledgment remains allowed.'},
  {'boundary':'Source Map ownership','assessment':'Current production session assigns files only at constructor/bootstrap/commit install; commit install constructs a fresh Map from fresh decoded descriptors. Bulk mutates staged descriptor copies. Retaining immutable Map references with a WeakMap path index is grounded in this current writer audit; new in-place writers would invalidate that assumption.'},
  {'boundary':'Affected concurrency','assessment':'Use captured existing FileId/path/version/format associations and destination absence for actual endpoints, preserve earlier versions in transaction preconditions, and allow unrelated C changes after capture. No blanket current-head equality guard.'},
  {'boundary':'Lazy actions','assessment':'Retain discovery plus actual pre-resolve basis. Source guard setup/wrapping errors must propagate outside native ordinary-provider swallowing; actual provider receives original provider/candidate identity. Both bases validate resulting endpoints.'},
  {'boundary':'Per-invocation ownership','assessment':'Fresh wrapper/action/array projections prevent provider object reuse from overwriting old freshness. Separate original-candidate ownership invalidates earlier selected invocation on reuse or observable mutation; it never refreshes source captures. Preserve documented inherited/getter fields and enumerable native transport fields.'},
  {'boundary':'Conversion and missing native context','assessment':'Transfer private guard context through actual ResourceEdit.convert and both source workspace/bulk paths; reject unregistered/mixed canonical native rename/codeAction arrays before effects. Ordinary public WorkspaceEdit/defined native version behavior remains separate.'},
  {'boundary':'Structural and asynchronous admission','assessment':'Guard initial endpoint presence/absence and pending destination paths, then preserve existing ordered virtual create/rename-then-text staging. Revalidate after contents waits, before upload and semantic enqueue; source conditional preconditions/path validation close later races. Existing started blob transfers are not represented as undone.'},
  {'boundary':'EOL history','assessment':'Guarded path defers history push/redo clearing until after final nested flush and successful freshness validation, then installs entry and enqueues synchronously with no await. Stale provider check leaves undo/redo unchanged; an installed entry followed by synchronous enqueue failure retains existing rejected-intent barrier policy.'},
  {'boundary':'Commands and visibility','assessment':'Fresh command object and argument-array container preserve selected known command data; opaque arguments retain native value semantics. Actual applyCodeAction notifies/rethrows guard/edit failure before any accompanying command. Command-only/arbitrary command propagation stays excluded.'},
  {'boundary':'Cancellation and lifecycle','assessment':'Check existing native cancellation after async setup, clear existing timeout, dispose canceled returned lists and retain registry/list lifecycles. No extra subscriptions or unproved performance bound.'}],
 'resolvedV1Observations':[
  {'id':'V61-D1','classification':'Design gap, not a new observed product runtime bug','observation':'Inner EOL flush guard could reject before enqueue after current history had already pushed undo/cleared redo.','resolution':'V2 defers guarded history installation and explicitly preserves pre-enqueue stale rejection history.'},
  {'id':'V61-D2','classification':'Design ambiguity','observation':'An old lazy item retained original candidate reference that a later provider call could reuse/mutate. Per-call freshness wrappers alone did not define ownership invalidation.','resolution':'V2 separate ownership tokens plus supported-field/transport/cache snapshots at resolve and admission; original candidate identity still reaches provider.'},
  {'id':'V61-D3','classification':'Design ambiguity','observation':'Initially absent destination can be occupied by pending local create/rename without appearing in current files Map.','resolution':'V2 scans pending operation destination paths as well as existing FileIds.'},
  {'id':'V61-D4','classification':'Design wording ambiguity','observation':'A blanket existing-text-endpoint rule could reject supported create/rename-then-text batches.','resolution':'V2 checks initial associations including absence and leaves virtual identities to existing ordered staging.'},
  {'id':'V61-D5','classification':'Design aliasing risk','observation':'Shallow action.command copy could retain mutable provider command/argument-array containers.','resolution':'V2 fresh known command object and fresh argument-array container; owner/field guard survives conversion/admission.'}],
 'implementationAndProbeReviewRequirements':[
  'First dormant private API must be tested without production native dispatch activation; inspect exact callable interface before independent Q probe authoring.',
  'Native hooks must be before actual provider invocation, not just provider result/proof gate; verify actual source/postimage hashes and all generated native patch preimages/postimages, preserving previously accepted paths.',
  'Test pre-provider delayed actual native functions with second target change, both eager and lazy timing, CancellationToken.None, own pending acknowledgment/setup changes and unrelated-file acceptance.',
  'Exercise same original action reuse and observable candidate/cache/edit/command mutation without any source-version change, so source guards cannot mask missing ownership protection.',
  'Preserve legitimate lazy resolver behavior that mutates originalCandidate.edit and returns that same candidate. The explicitly returned edit may be projected under unchanged discovery/resolve source bases; this must not refresh captures or permit unrelated reused candidate mutation.',
  'Check owner/field guards after converted-array transfer, mixed/unregistered failure, inherited/native getters, fresh command and argument-array containers, visible rejection and zero accompanying command.',
  'Check pending destination collisions, valid virtual ordered targets, delayed contents, nested guarded EOL history preservation, explicit native versions and formatter separate guard.',
  'Preserve native model/history/publication identities, cancellation/list/timeout disposal and public WorkspaceEdit/EOL/version/source regressions; component evidence must state controlled seams and avoid live claims.',
  'No provider/source/dependency public protocol change or command-only expansion is approved; scope changes require lead review.',
  'Exact final source composition, independent component/probe evidence and genuine native regression on fresh exact images remain later gates. Original851 source pins need a separately reviewed attribution/pin-only successor; preserve original failure and all17/9/2 requirements.'
 ],
 'limits':[
  'Design review only; no implementation exists in this packet and no component/native/runtime behavior was exercised.',
  'Current Map immutability is a source invariant backed by inspected current writers, not runtime enforcement or proof against future in-place mutations.',
  'Opaque provider-private nested state/hidden caches and opaque argument values retain native provider contracts; no arbitrary deep-copy guarantee is made.',
  'Automatic code-action capture adds async flush/publication work; no performance improvement or latency bound is established.',
  'Reviewer wrote only this new /tmp evidence directory. No app, board, source, installed dependency, image, container, DB, browser, service, external provider or unrelated project changes.',
  'Live E2B/Anthropic/OpenAI acceptance remains blocked.'
 ],
 'commands':{'path':str(root/'command-index.json'),'hashBinding':'Flat manifest covers final complete stdout/stderr/actual-exit records.'},
 'architectureProofsVerified':[],'productReleaseGatesPassed':[],'normalGroupsQualified':[],'mutantsQualified':[],'scratchQualified':[]
}
assert review['design']['sha256']=='5fccb467fbeaeead67fe43b29607075e4584290972a834b2884f5c71d9614600'
(root/'review.json').write_text(json.dumps(review,indent=2)+'\n')
print(json.dumps({'path':str(root/'review.json'),'sha256':sha(root/'review.json'),'disposition':review['disposition']}))
