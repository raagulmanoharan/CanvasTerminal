import datetime,hashlib,json,pathlib
root=pathlib.Path(__file__).parent
sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
integrity=json.loads((root/'before-final-integrity.json').read_text())
observation=json.loads((root/'unregistered-notification-observation.json').read_text())
review={
 'schemaVersion':1,'kind':'independent_native_source_before_review','role':'V','reviewer':'/root/independent_review',
 'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'productCandidate':'20b45a77ee2f16fa66be3f7ef7a659841144e4a2','exactTestInput':'f49e10459b0fba2c6609d96267c74a69ab36551a',
 'disposition':'Request bounded changes for confirmed BUG-064 S2: missing-context canonical native code-action rejection does not reach the notification seam. Source safety rejects and stops the attached command. The remaining inspected BUG061 native compute-start wiring and selected component checks passed; no final repair/runtime/product gate approval.',
 'finding':{'id':'BUG-064','severity':'S2','owner':'I','kind':'canonical_native_rejection_missing_notification',
  'scope':'Actual patched native getCodeActions/CodeActionItem/applyCodeAction and real source bulk service/adapter; controlled provider/model/transport and native notification/command services.',
  'trigger':'Noncanonical query model has no source adapter; its actual provider returns a canonical edit plus command. Native action is unregistered, as expected for that query.',
  'actual':observation,'expected':'Keep stale_source rejection, zero semantic effects and zero attached command, and notify the canonical rejection once through existing native notification service.',
  'rootCause':'Generated codeAction.js catch only notifies if item.canvasSourceEditGuard exists. The deliberately unregistered canonical input is rejected by source bulk with no item guard, so its source rejection escapes silently.',
  'source':'packages/theia-source/patches/generate.mjs applyCodeAction catch; generated @theia/monaco-editor-core/esm/vs/editor/contrib/codeAction/browser/codeAction.js',
  'nativePostimageSha256':'1a17ac1bf47739892c3a60dfdcf9de74f4232db193abcc64b24c2ed6e6dca472',
  'beforeObservationSha256':sha(root/'unregistered-notification-observation.json'),
  'requiredFixBoundary':'Native visible source rejection even without item guard; preserve ordinary unbranded noncanonical/provider errors, zero attached command/effect, no public type/RPC/dependency change. Root authorized a separate private source-provider rejection brand after this observation.'},
 'independentExecution':[
  {'record':'19-command.json','actualExitCode':0,'pass':13,'fail':0,'boundary':'New native component suite from exact f49 tests/product20b, actual maintained private native postimages; controlled provider/model/transport.'},
  {'record':'22-command.json','actualExitCode':0,'pass':7,'fail':0,'boundary':'Only strengthened own-pending and six newly added helper/history cases from f49; unchanged c29119-case evidence not broadly rerun.'},
  {'record':'20-command.json','actualExitCode':1,'pass':0,'fail':1,'boundary':'Additional independent V required-notification case, exact patched native functions; fails actual 0 notifications vs required1 after safe rejection.'}],
 'VProbe':{'path':str(root/'source/packages/theia-source/test/v-canonical-unregistered-notification.test.mjs'),'sha256':integrity['VProbeSha256'],'provenance':'v-notification-probe-provenance.json',
  'method':'Unchanged exact f49 native test fixture/subject-loading prefix before first test, then independent behavior assertion. Native product source extracted from verified private postimages, no subject implementation alteration.',
  'stdout':'20-stdout.txt','stderr':'20-stderr.txt','command':'20-command.json','observation':'unregistered-notification-observation.json'},
 'inspectedSourceAndNativeBoundaries':[
  'Native RenameSkeleton captures before each real provider invocation, retains fallback/provider/model/token arguments and wraps only accepted result.',
  'Native code-action discovery captures before each provider branch, binds fresh per-call actions, preserves provider list/cancellation/timeout/disposal behavior.',
  'Native lazy resolution uses original candidate and retains discovery plus pre-resolve captures. Setup/wrapping source errors are outside ordinary provider error swallowing.',
  'Actual ResourceEdit conversion and SourceBulkEditService gate carry private context through admission; bulk now forwards native options to missing-context checks.',
  'Affected version/identity and async guard/helper/EOL logic remains the c291 API source; its exact dormant source review and19-case independent evidence remain separate.',
  'Generated manifest has exactly3 new native files; all34 prior patch records are byte-identical. Private apply/verify passes all37 and shared installed targets remain unchanged.',
  'Product source/patch/runtime/contracts bytes are identical20b through f49; only two test files changed. No current worktree edit attribution is inferred while I continues separately authorized work.'
 ],
 'integrity':{'record':'before-final-integrity.json','all37SharedUnchanged':integrity['all37SharedUnchanged'],'all37PrivatePostimagesMatch':integrity['all37PrivatePostimagesMatch'],'allPrivateGitSourceUnchanged':integrity['allPrivateGitSourceUnchanged'],'product20bEqualsF49':integrity['productContinuity']['unchanged']},
 'preservedReviewerSetupFailures':[
  {'command':'15-command.json','actualExitCode':1,'classification':'Private native test prefix omitted unchanged editorState.js support file; module load failed before any test body.'},
  {'command':'17-command.json','actualExitCode':1,'classification':'V notification case was also attempted before omitted support file was added; failed at module load, not a product behavior result.'},
  {'correction':'Copied exact unchanged pinned support file into private prefix; source/digest recorded in native-support-file.json. Actual native13 then passed, and independent notification assertion then failed at its behavioral boundary.'},
  {'classification':'Broad exploratory native file listing was tool-truncated. Full output is retained06-stdout.txt; completeness relies on37-path manifest checks and exact source archive, not that listing.'}],
 'limits':[
  'No browser, DB, service, image, fixture, provider key or live TypeScript RPC was operated by V. Controlled actual-native functions are not genuine editor/runtime acceptance.',
  'Notification service is a controlled observation seam. No browser-visible notification rendering claim is made by this component result.',
  'SourceSafety in this extra case is preserved: no semantic submission/upload or attached command occurred. BUG064 is distinct from original durable BUG061 corruption.',
  'No full21-file rerun, author38-case/8-mutant execution, image build, normal17/mutant9/scratch2, architecture or release gate is attributed to this V review.',
  'Original R01 actual unsafe run and frozen851/e0d87 remain immutable. Final source fix and Q probe/native/runtime evidence require separate exact binding.',
  'Live E2B/Anthropic/OpenAI acceptance and sprint product-value/UX/multiplayer claims remain unproved/blocked.'
 ],
 'sourceApproved':False,'runtimeExecuted':False,'architectureProofsVerified':[],'productReleaseGatesPassed':[],'normalGroupsQualified':[],'mutantsQualified':[],'scratchQualified':[],
 'commands':{'path':str(root/'command-index.json'),'hashBinding':'Flat manifest covers final full stdout/stderr/actual exit records and private copied bytes; dependency symlink targets excluded.'}
}
(root/'review.json').write_text(json.dumps(review,indent=2)+'\n')
print(json.dumps({'path':str(root/'review.json'),'sha256':sha(root/'review.json'),'disposition':review['disposition']}))
