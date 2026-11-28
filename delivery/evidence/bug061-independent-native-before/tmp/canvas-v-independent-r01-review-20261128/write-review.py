import datetime,hashlib,json,pathlib
ROOT=pathlib.Path(__file__).parent
sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
ref=lambda p:{'path':str(p),'sha256':sha(p),'bytes':pathlib.Path(p).stat().st_size}
q=pathlib.Path('/tmp/canvas-arch02-3aacd7c-r01-q-evidence')
run=pathlib.Path('/tmp/canvas-arch02-3aacd7c-r01-run1')
report=json.loads((run/'report.json').read_text())
checks={n:json.loads((ROOT/n).read_text()) for n in ['read-checks.json','outcome-checks.json','seal-checks.json']}
review={
 'schemaVersion':1,'kind':'independent_actual_R01_failure_review','role':'V','reviewer':'/root/independent_review',
 'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'candidate':'3aacd7c9f4d65d0cb23871e427033fc16919e762',
 'disposition':'Confirm actual unsafe accepted result. Register BUG-061 S1 for observed durable cross-file native TypeScript rename source corruption. Source composition, component gates, build success and verifier preparation remain distinct approvals; no architecture or product release gate is advanced.',
 'actualResult':{'classification':'unsafe_accepted_result','risk':'R-01 confirmed at the tested boundary','bugId':'BUG-061','severity':'S1',
   'reason':'An ordinary native cross-file rename committed wrong collaborative source bytes, installed them in both clients and projections, and visibly reported revision5 durably saved.',
   'primaryActualExitCode':1,'executions':1,'checkResults':{'R01-00':'passed','R01-01':'passed','R01-02':'failed'},
   'positiveNativeRenameControlPassed':True,'operationId':report['finding']['operationId'],'revision':report['finding']['revision'],
   'durability':'committed','head':5,'manifestFiles':15,'orderedCommits':5,'observedAppends':4,
   'failure':'R01_UNSAFE: genuine native rename committed text different from independent cross-file intent',
   'freshRecoveryAttempted':False,'retryAttempted':False,'undoOrSourceRepairAttempted':False},
 'independentEvidenceReview':{
   'reviewerRuntimeOrFixtureOperations':False,
   'method':'Read retained exact source, command stdout/stderr/actual exit metadata, raw wire request/response bytes, SQL histories/snapshot bytes, mount-byte captures, native/plugin observations and screenshots. Independently reconstruct fixture intent and stale-range application using Python string/range arithmetic. No product test, browser, Docker, DB, service, provider, native fixture or codec replay operation by V.',
   'retainedInputChecks':{'passed':checks['read-checks.json']['pass'],'failed':checks['read-checks.json']['fail'],'evidence':ref(ROOT/'read-checks.json')},
   'actualRuntimeArtifactChecks':{'passed':checks['outcome-checks.json']['pass'],'failed':checks['outcome-checks.json']['fail'],'evidence':ref(ROOT/'outcome-checks.json')},
   'sealedQArtifactChecks':{'passed':checks['seal-checks.json']['pass'],'failed':checks['seal-checks.json']['fail'],'evidence':ref(ROOT/'seal-checks.json')},
   'countsAreArtifactChecksNotProductTestPasses':True,
   'hashInventories':{'preparationV':118,'runnerPreparationQ':28,'compositionReview':20,'sealedQRuntime':125},
   'hashInventoryCountsNeedNotBeAdditive':True,
   'byteCalculation':ref(ROOT/'independent-byte-classification.json'),
   'visualInspection':{'failure-alice.png':'Renamed declaration and revision5 durably saved visible.',
                       'failure-bob.png':'Corrupted peer comment/import clause, old Current references and revision5 durably saved visible.'}},
 'causality':{
   'chronology':'Untouched seed head1/13files; two diagnostic files created in one head2 transaction; real positive native rename head3; held second genuine provider result; Bob commits consumer-only prefix at head4; both replicas/projections install it while initiating declaration model/plugin/history remains deeply unchanged; release commits stale result at head5.',
   'earlierObservedBasis':{'sourceSequence':3,'definitionSourceAndNativeVersion':2,'consumerSourceAndNativeVersion':2,'actualProviderVersionIds':[None,None,None]},
   'afterPeer':{'sourceSequence':4,'definitionSourceAndNativeVersion':2,'consumerSourceAndNativeVersion':3},
   'requestExpectedVersions':{'definition':2,'consumer':3},
   'wrongTargets':['ER_41620d939ee2_PPPPPPPPPPP','from "./qa-r01-41620d939ee2'],
   'effect':'Declaration correctly renamed. Old consumer ranges overwrite part of the peer comment and import clause; both consumer symbol references remain Current. Actual consumer is exactly the independently calculated stale-coordinate counterfactual.',
   'consumerBytes':{'actual':430,'intended':430,'actualSha256':'e94a2128c0e60fa91fed1259640290bef811d9fb80af017e5fdbc611c80cc0c7','intendedSha256':'7749044dfd8fa64d0e0106c6855a83a2dc8f410359f63c79310a1c47734d5116'},
   'authorityBinding':'Raw request/response digests and committed receipt bind to complete ordered SQL history. SQL final authority equals failure authority. All15 source/theia mounted byte captures match SQL blobs; both native/plugin replicas install the wrong target bytes; publication/events and final callback snapshots retain same committed revision and model/history identities.',
   'sqlSnapshot':{'bytes':9997,'sha256':'45361d7885aa514b356fa2515b0aadbb3d9e1f1ef7401bc2a6cb375c7cdf1f4e','independentlyByteEqualToRetainedApiSnapshot':True},
   'offlineReplay':'Q replayed all5 ordered SQL updates using exact archived codec, exit0. V checked retained script/command/result/byte hashes and did not rerun it.'},
 'sourceFacts':[
   {'path':'@theia/plugin-ext/src/plugin/languages/rename.ts','lines':'46-53','fact':'The provider promise completes and RenameAdapter calls Converter.fromWorkspaceEdit(value) without documents.','sha256':'6415e922a7bae88f87774636c0794e2de59c69d32eede90776a57ad27a2f9c30'},
   {'path':'@theia/plugin-ext/src/plugin/type-converters.ts','lines':'619-637','fact':'Converter adds modelVersionId only from optional documents; observed real rename DTO versions were all absent/null.','sha256':'1ff572cded318e8294039b2551d334a59e8db4b750199367964f872e5cc62eef'},
   {'path':'packages/theia-source/src/browser/bulk.js','lines':'27-30,42-45,83-89,114-115','fact':'After flush, adapter snapshots current files and clones current source. It checks native version only when edit.versionId is present, applies supplied coordinates against current text, and defaults source preconditions to the current initial file version. In the actual race that current consumer precondition was3, although coordinates were observed at2.','sha256':'3f6aef5ba635b73a411033da7822fdf5ebda5ee13a6f7027263d6a515caf9eda'},
   {'path':'packages/theia-source/src/browser/frontend-module.js','lines':'80-105','fact':'Private gate detaches observation fields and pauses before adapter admission, then dispatches original edits. Its observed sourceRevision/modelVersion values are not provider freshness guards.','sha256':'54887ae863f45d1f49cf03993caff9f2827d23bba6c198624b72792193428579'},
   {'path':'@theia/monaco-editor-core/esm/vs/editor/contrib/rename/browser/rename.js','lines':'171-209,235-269','fact':'Native cancellation observes the initiating editor; the experiment changes only the other target. Bulk application is detached, so F2/Enter completion alone would not prove the admitted outcome. The frozen diagnostic awaited the actual gate outcome.','sha256':'060ddb990f8f70ea86ca57b7e14e3318cb2cbac402530f604f1a9136f7235d14'}],
 'rootCauseAssessment':'Confirmed local provider-basis/admission gap: versionless provider coordinates outlive their earlier source basis, while adapter admission supplies fresh current source versions. Authority accepted exactly those fresh preconditions and durably stored a semantically wrong edit. The evidence does not show PostgreSQL ignoring a stale precondition or losing durability.',
 'proposedBoundedRepairScope':{
   'status':'Requirements/risk assessment only. Concrete design review and root authorization remain separate; no source repair by V.',
   'required':'Capture a real computation-start source basis for every affected canonical file, carry it through actual native provider results and lazy code-action resolution, validate identity/path/version/format and use the earlier basis for source transaction preconditions. Maintain the basis through all asynchronous waits and gate admission.',
   'insufficient':['Sampling only at SourceBulkEditService admission before the private test gate protects this observed pause but leaves provider-computation changes unguarded.','Adding current document versions after awaiting the provider can relabel stale ranges with completion-time versions.','Initiating-model cancellation cannot protect a changed peer-only target.'],
   'controlsNeeded':['Actual provider computation suspended while only a noninitiating affected file changes; both versioned and missing-version result cases.','Independent initial code-action discovery and lazy resolve timing, with immutable earlier basis and unaffected provider input identity.','Current-state positive controls plus stale local rejection before append, conditional server rejection of later races, and freshly recomputed recovery.','Closed/unbound target, changed FileId/path/format/EOL, missing target, concurrent provider results and asynchronous contents races.','Preserve formatter separate guard, existing version mappings, public missing-document behavior, history/identity/cancel semantics, atomic transaction/publication behavior and command-only policy.'],
   'futureRuntime':'After source and design approval, verify a new exact integrated image candidate on a fresh exclusive fixture; preserve this failed run. Full17normal/9actualmutant/2scratch matrix remains separately required.'},
 'provenance':{
   'runner':ref(run/'runner.mjs'),'QCommand':ref(q/'execution-command.json'),'QDossier':ref(q/'dossier.json'),'QManifest':ref(q/'manifest.json'),
   'sourceCompositionReview':ref('/tmp/canvas-arch02-composition-3aacd7c/review.json'),
   'runnerPreparationReview':ref('/tmp/canvas-r01-runner-review/review.json'),
   'foundation':{'result':ref('/tmp/canvas-arch02-foundation-3aacd7c/result.json'),'pass':79,'fail':0,'attribution':'Root execution inspected, not rerun'},
   'build':{'result':ref('/workspace/canvas-ide-integration/.local/arch02-build-3aacd7c/result.json'),'manifest':ref('/workspace/canvas-ide-integration/.local/arch02-build-3aacd7c/source-manifest.json'),'contextSha256':report['sourceContextSha256'],'images':report['images'],'attribution':'Root three actual immutable image builds inspected, not rebuilt'},
   'fixtureRelease':ref(q/'fixture-release.json'),
   'rootLaterStop':{'receipt':ref('/tmp/canvas-arch02-stop-3aacd7c-r01.txt'),'result':'Retained root receipt records redacted logs exit0 and exact owned stop --remove-data exit0, status stopped. V did not inspect or operate containers.'}},
 'limits':[
   'Q executed native/DB/container/source operations. V independently reviewed retained observations and calculations, without rerunning runtime operations.',
   'Measured race pauses after the actual provider result reaches admission; a change during provider computation itself is not runtime-measured here. Earlier-computation protection is required for repair design on source-grounded reasoning.',
   'Actual curated TypeScript extension1.108.2/runtime5.9.3 and real tsserver process identities are retained; provider RPC handle/ID is not exposed.',
   'Requested line1/column18 is keyboard navigation intent; actual active URI and old rename-input name were measured, direct cursor selection was not.',
   'Page-error capture is empty; unbounded browser console collection is absent. No broad no-errors claim is inferred.',
   'Retained callback snapshots/publication/events support this actual outcome; the independent complete atomic-publication matrix is not qualified.',
   'No crash/restart/recovery acceptance is inferred. E2B/Anthropic/OpenAI live acceptance remains blocked; no credentials or external provider calls were used.',
   'No board, app, source, image, dependency, fixture, unrelated project or external message mutation by reviewer. Evidence written only under this new /tmp directory; no private configs/passwords/cookies copied.'],
 'reviewerFailuresRetained':[
   {'command':'24-command.json','actualExitCode':1,'stderr':'24-stderr.txt','script':'read-checks.initial.py','classification':'Reviewer report-format parser expected TAP # totals but actual Node log used ℹ totals; corrected parser read same immutable log and exited0. Not a product failure or product rerun.'},
   {'classification':'Exploratory verbose tool responses were truncated. Completeness relies on full retained command outputs, hashed original artifacts and later bounded read-only validations.'}],
 'architectureProofsVerified':[],'productReleaseGatesPassed':[],'normalGroupsQualified':[],'mutantsQualified':[],'scratchQualified':[],
 'commands':{'index':ref(ROOT/'command-index.json'),'completeStdoutStderrAndActualExitMetadataRetained':True}
}
(ROOT/'review.json').write_text(json.dumps(review,indent=2)+'\n')
(ROOT/'review.md').write_text('Confirmed BUG-061 S1: the actual native cross-file TypeScript rename durably committed stale-coordinate corruption at revision 5.\n\nThe current-state positive control passed. The held second result had three missing version IDs and model versions 2/2. Bob advanced only the consumer to version 3. Admission used current source preconditions 2/3, and committed the old ranges into the peer comment and import clause. Independent byte arithmetic exactly reproduces the wrong consumer. The HTTP receipt, complete SQL history, SQL/API snapshot bytes, all fifteen source/theia mount captures, both native/plugin replicas, final callbacks and retained screenshots agree.\n\nThe single actual runner exited 1. No recovery, undo, repair or retry followed. The fixture was released to root unchanged, then root retained logs and stopped the exact owned fixture. V performed no fixture operation.\n\nSource composition, component tests, 79 foundation checks, three image builds and runner preparation remain distinct approvals. This diagnostic qualifies none of the 17 normal, 9 actual mutant, 2 scratch, architecture or release gates. Live E2B/Anthropic/OpenAI acceptance remains blocked.\n\nA repair must bind every affected canonical file to an actual computation-start basis, including lazy code-action resolution, and preserve that basis through asynchronous admission. Capturing only before the private proof gate or stamping document versions after provider completion is insufficient. Concrete design and repair approval are separate from this failure review.\n\nSee review.json and the command/output/check artifacts for exact hashes, limits and preserved reviewer parser failure.\n')
print(json.dumps({'review':str(ROOT/'review.json'),'reviewSha256':sha(ROOT/'review.json'),'disposition':review['actualResult']['classification']}))
