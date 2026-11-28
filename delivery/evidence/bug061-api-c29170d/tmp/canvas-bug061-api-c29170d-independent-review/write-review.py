import datetime,hashlib,json,pathlib
root=pathlib.Path(__file__).parent
sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
post=json.loads((root/'post-checks.json').read_text())
review={
 'schemaVersion':1,'role':'V','reviewer':'/root/independent_review','kind':'independent_dormant_API_component_review',
 'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'candidate':'c29170d3f73f5bf4d9651aeb5275eaa83fc61cdc','base':'532e91a33765b71cfa5955fb3b8dc8029b441afc',
 'disposition':'Approve bounded dormant helper/API checkpoint for separately authorized independent probe preparation. No blocker found in exact source/component scope. Native caller hooks and native missing-context enforcement are deliberately inactive; this does not accept BUG061 repair, final source/native composition, a probe, actual provider timing, runtime or any gate.',
 'API':{'path':'/tmp/canvas-bug061-builder-api-v1.md','sha256':'72c087c53bba41cbaa4cdd6e3e3c11d5beec2726880e69febf80e78580b610a9'},
 'providerHelper':{'path':'packages/theia-source/src/browser/provider-edits.js','sha256':'565c6511dc1d68b2e16617d35d7e6f5f4605cf74e6755bbbd0fa99ec8f3f773c'},
 'reviewMethod':'Exact Git7-file diff plus full helper/test source review; archive only exact c291 packages into private /tmp tree; private exact source-runtime/contracts with read-only external installed dependencies; execute the new19 behavioral cases; inspect author20file regression evidence and37path before/after hashes. No source or shared install mutation.',
 'independentExecution':{'commandRecord':'10-command.json','stdout':'10-stdout.txt','stderr':'10-stderr.txt','actualExitCode':0,'tests':19,'pass':19,'fail':0,
   'boundary':'Actual SourceProviderEdits/SourceBulkAdapter/ResourceEdit conversion/FileHistory/SourceWorkspaceSession.setEol and Yjs; provider/model/session flush/publication/transport/semantic observers are controlled. Does not establish actual native provider call timing, durable receipt/SQL, browser UI or full atomic publication.'},
 'sourceReview':[
  'begin records initiating native binding/model/version/path before awaits, flushes own pending work, waits publication, rejects setup Map/identity changes and retains the immutable source Map basis.',
  'Fresh WorkspaceEdit/edit-array/text/range/options projections and private WeakMap contexts preserve earlier per-invocation captures through actual conversion. Actual provider versions remain optional and unmanufactured.',
  'Action ownership is separate from freshness, invalidates old reused owners and checks observable fields/cache/command/range/edit data. Per-call command and argument-array containers are fresh; opaque nested values retain native contracts.',
  'Legitimate lazy resolver setting and returning originalCandidate.edit can update payload observation while retaining discovery and resolve source captures.',
  'assertFresh checks initiating identity, every resulting initial endpoint association/format/version, local affected pending FileIds and create/rename destination paths. Virtual ordered create/rename-then-text semantics remain supported.',
  'Adapter validates after admission flush, after contents await, before uploads and semantic enqueue; preconditions use earliest computation versions. Existing explicit native/formatter versions still validate.',
  'Guarded EOL validates after each nested flush before history installation. Stale callback leaves undo/redo unchanged; installed history followed by synchronous enqueue failure retains a barrier.',
  'SourceBinding hooks are exposed internally, but no native provider caller is wired in this commit. Bulk deliberately omits options when calling assertFresh, so missing native context enforcement is not active at c291.'
 ],
 'behavioralCoverage':['Changed second affected file with unchanged initiator; unchanged fresh result and affected-only preconditions','Unrelated peer update accepted and preserved','Own pending acknowledgment before capture; setup model/Map/pending rejection','Reused mutable result/range cannot refresh or alter old wrapper','Actual ResourceEdit conversion carries context; direct guard rejects lost native context','Original action cache/edit mutation; same-source reused action invalidation; legitimate same-candidate lazy resolve','Inherited getters and held command containers','Pending absent create/rename destinations and valid virtual structural/text staging','Contents-await staleness before upload/semantic effect','Nested EOL freshness history preservation and synchronous enqueue barrier'],
 'authorEvidence':{'checks':'/tmp/canvas-bug061-builder-module1/checks.json','inspection':post['authorCommandsInspected'],
   'attribution':'Author targeted19 and all20 default isolated source-file checks inspected; V ran only new19 relevant cases, not the unchanged full source suite.'},
 'integrity':{'privateSetup':'private-setup.json','postChecks':'post-checks.json','archiveSha256':sha(root/'api-source.tar'),
   'sharedPinnedPaths':37,'sharedBeforeAfterAndCurrentMatch':post['sharedBeforeAfterEqual'] and post['sharedAllCurrentlyMatch'],'privateSourceAndSelectedDependencyHashesUnchanged':post['privateAllUnchanged']},
 'findings':[],
 'retainedFailuresAndLimits':[
  {'record':'author-initial-failure-capture-limit.json','classification':'Author initial controlled test-fixture failure; no original raw log files. Explicitly retained tool attribution/limit, not independently reproduced or disguised as a pass.'},
  {'record':'exploratory-tool-lookups.json','classification':'Reviewer exploratory rg exit2 for two nonexistent guessed helper paths; actual source/test archive then inspected. Not a product execution failure.'},
  'No actual native provider invocation exists in this intermediate; helper-only component passes cannot prove the earlier native computation boundary.',
  'No generation/native activation or maintained postimage review belongs to this c291 checkpoint. The later20b checkpoint needs separate exact review; unchanged helper continuity may reuse this19case evidence.',
  'Context/internal hooks are private source APIs, not new RPC or public contract fields. No application/dependency/service/image/fixture mutation by V.',
  'No performance, runtime durability, recovery, multiplayer UX or external live-provider acceptance is inferred.'
 ],
 'requiredNext':'Review exact later native wiring/activation and private generated native postimages; independently review Q probe source/extraction/assertions before qualified execution; later real exact-image regression remains separate.',
 'APIComponentCheckpointApproved':True,'finalRepairApproved':False,'probeApproved':False,'runtimeExecuted':False,
 'architectureProofsVerified':[],'productReleaseGatesPassed':[],'normalGroupsQualified':[],'mutantsQualified':[],'scratchQualified':[],
 'commands':{'path':str(root/'command-index.json'),'hashBinding':'Flat relative-path manifest covers final complete stdout/stderr/actual-exit records. Exploratory combined-stream capture limit is explicit.'}
}
assert sha(root/'04-stdout.txt')==review['providerHelper']['sha256']
(root/'review.json').write_text(json.dumps(review,indent=2)+'\n')
print(json.dumps({'path':str(root/'review.json'),'sha256':sha(root/'review.json'),'disposition':review['disposition']}))
