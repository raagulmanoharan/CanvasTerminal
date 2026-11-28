import datetime,hashlib,json,pathlib
root=pathlib.Path(__file__).parent
sha=lambda p:hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()
integrity=json.loads((root/'final-integrity.json').read_text())
observation=json.loads((root/'unregistered-notification-observation.json').read_text())
controls=json.loads((root/'author-control-audit.json').read_text())
review={
 'schemaVersion':1,'kind':'independent_final_source_component_review','role':'V','reviewer':'/root/independent_review','createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'candidate':'022223463d4e32fa557f9b47af9ecef1720b2d32','base':'532e91a33765b71cfa5955fb3b8dc8029b441afc',
 'disposition':'Approve exact bounded source/component composition at022 for separately authorized integration and independent Q verification. BUG064 is corrected at the tested native component boundary. Original BUG061 actual runtime regression remains unresolved until genuine exact-image after evidence; no integrated runtime, architecture, sprint or release gate is approved.',
 'sourceComponentApproved':True,'runtimeApproved':False,'probeApproved':False,
 'BUG064':{'severity':'S2','beforeReview':{'path':'/tmp/canvas-bug061-native-20b45a7-independent-review/review.json','sha256':'bd8720e511eb9d42585d8267742ea7609d24cf77f0c4c8d9b667107a49485176'},
  'beforeManifestSha256':'2cfe8b04bcce511fb9d99f1a1fb2a273659220c4b3503c25c1352843d733d456',
  'beforeObservationSha256':integrity['beforeObservationSha256'],'afterObservationSha256':integrity['afterObservationSha256'],
  'actualAfterObservation':observation,'componentDisposition':'fixed_at_tested_native_notification_boundary',
  'originalProbeSha256':'1012371b15dab75050b19688e45167492cce54f589968e729d441ef5e045d173','probeBytesUnchanged':True,
  'independentAfterCommand':'09-command.json','independentAfterActualExitCode':0,'independentAfterPass':1,
  'ordinaryAndBrandControls':{'command':'10-command.json','actualExitCode':0,'pass':3,'fail':0,'scope':'Unregistered canonical rejection visibly notifies and stops command/effects; private brand nonenumerable; ordinary unbranded native bulk error and ordinary lazy provider error retain stock handling.'},
  'routing':{'preload':'route-observation.mjs','sha256':integrity['preloadSha256'],'scope':'Only exact known before-observation write path is redirected into this new after directory. Every other fs call forwarded unchanged; no subject/assertion/provider data/error interception. Full before182-file seal verified unchanged.'}},
 'sourceAssessment':[
  'Approved V2 compute-start design is implemented at native rename and per-provider code-action discovery, with discovery and pre-resolve bases for lazy edits. Model/source identity and affected endpoint format/version guards survive actual conversion and admission.',
  'Own optimistic text is confirmed before capture; setup identity/publication changes reject rather than refresh; unrelated commits after capture remain allowed under affected-only preconditions.',
  'Fresh per-call payload/action/command/range containers and independent ownership prevent provider object reuse from refreshing held source bases. Original candidate identity reaches actual lazy provider. Legitimate same-candidate edit installation preserves both captures.',
  'Pending create/rename destinations, virtual ordered endpoints, asynchronous contents/upload boundaries and guarded EOL history preserve the bounded design policy.',
  '022 changes only the private source-provider rejection error brand and generated native catch recognition, plus regression cases. Nonenumerable Symbol.for marker is renderer-local and adds no public DTO, RPC type, dependency, source-service or contract change.',
  'Native catch now recognizes an actual branded source rejection even without an item guard; ordinary unbranded noncanonical errors retain stock handling. Rejection still propagates before the attached command.',
  'All11 changed tracked paths from532 are exactly approved adapter source/patch metadata/tests. All34 prior native patch entries remain unchanged, exactly3 native files were added, and only codeAction.js record changes fromf49 to022.'
 ],
 'independentEvidenceByExactCheckpoint':[
  {'candidate':'c29170d3f73f5bf4d9651aeb5275eaa83fc61cdc','review':'/tmp/canvas-bug061-api-c29170d-independent-review/review.json','sha256':'28ef3cc956a171eb7925e6fea5eb5d525f7f9f0e6a09a48ecf5a735240c4f7d6','executed':'19 new helper/history behavioral cases passed; native hooks/context activation were deliberately absent.'},
  {'productCandidate':'20b45a77ee2f16fa66be3f7ef7a659841144e4a2','testCandidate':'f49e10459b0fba2c6609d96267c74a69ab36551a','review':'/tmp/canvas-bug061-native-20b45a7-independent-review/review.json','executed':'13 actual-patched-native component cases and7 new/strengthened helper cases passed. Extra independent notification case failed1 as BUG064; two earlier missing-support-file setup failures retained separately.'},
  {'candidate':'022223463d4e32fa557f9b47af9ecef1720b2d32','executed':'Unchanged independent V notification case passed1; only3 new native brand/stock-error regression cases rerun and passed. No broad repeated suite is attributed to022.'}],
 'nativeIntegrity':{'privateApplyRecord':'07-command.json','privateVerifyRecord':'08-command.json','actualExitCodes':[0,0],'privatePostimages':37,'sharedTargetsUnchanged':37,
  'changedCodeActionPostimage':'9415fdcd851a8ad88565ed6815e06f22b77b513bf77f15e3f9cced18e8bd66ae','record':'final-integrity.json'},
 'authorEvidenceInspectedNotReexecuted':{
  'f49Dossier':{'path':'/tmp/canvas-bug061-builder-final-f49e104/report.json','sha256':'a71b8970319a3f190dfc3c5b3f01759d0a32df20c1adf1c45552edc705dd69dc','manifestEntriesVerified':60,'scope':'Author38 behavioral cases,21 isolated source files, pack dry run including guard file and37 private postimages.'},
  '022AfterDossier':{'path':'/tmp/canvas-bug064-builder-after-1/report.json','sha256':'4e802df036b05c74e53b73d3be039ae130bc1c2fb5a68c7dd12692c967677592','manifestEntriesVerified':58,'scope':'Author unchanged Vcase and native16; no broad newcommit suite/build/runtime claim.'},
  'eightControlledMutations':{'record':'author-control-audit.json','retainedCopies':'author-controls','cases':8,'VExecuted':False,'assessment':'Each retained source/native case differs from exactf49/20b baseline only at its declared bounded mutation, retained exit1 and behavioral failure without parser/module/setup errors. Raw stdout/stderr/exit/case metadata and changed subject bytes copied for portability. These are not the nine architecture mutants.',
   'captureLimit':'case.json identifies case and test-name pattern; complete original argv/timestamps were not retained in each case. This limit is explicit; no command was reconstructed or rerun.'}},
 'preservedFailureHistory':[
  'Original851 R01 unsafe actual durable source corruption remains immutable and failed pending real after verification.',
  'BUG064 before extra Vcase exit1 and source request_changes review remain immutable; exact probe and full182file before seal verified after this execution.',
  'Author initial invalid-position fixture error and original tool capture limits remain classified in prior API/f49 records.',
  'Prior V missing native support-file setup exits and exploratory truncated listings remain in before record.',
  'This after review17-command is an exploratory cat lookup exit1 for a preparation script at an incorrect directory; correct existing path read afterward18-command. Not a product/test execution failure.'
 ],
 'remainingQualification':[
  'Q helper/native exact022 probe successors require separate preparation approval and execution; old c291 helper probe requested bounded verifier changes and old20b native probe included known-before BUG064.',
  'Exact integrated composition, actual foundation/build/image provenance and genuine TypeScript native rename protected rejection plus fresh retry require separately authorized new fixture verification.',
  'Full seventeen normal, nine actual mutant and two scratch matrix remains independent and unqualified by these components.',
  'No browser UI rendering, PostgreSQL durability, crash/recovery or external provider result is established here. E2B/Anthropic/OpenAI live acceptance remains blocked.',
  'Sprint value, UX comparison and actual multiplayer acceptance remain unproved; this source approval advances none of those policies.'
 ],
 'restrictionsObserved':['V wrote only new/tmp evidence/private copies and narrow test artifact routing; no tracked source/board/shared install/image/browser/DB/service/fixture/provider/unrelated-project mutation.','No public types/RPC/dependencies changed; no credentials/private configuration/passwords/cookies copied.'],
 'architectureProofsVerified':[],'productReleaseGatesPassed':[],'normalGroupsQualified':[],'mutantsQualified':[],'scratchQualified':[],
 'commands':{'path':str(root/'command-index.json'),'hashBinding':'Flat manifest covers final complete stdout/stderr/actual exit records and private source/native/control copies; dependency symlink targets excluded.'}
}
assert controls['allEightExpectedBoundedMutationsAndRetainedBehaviorFailures'] and observation['messages'] and not observation['commands'] and not observation['effects']
(root/'review.json').write_text(json.dumps(review,indent=2)+'\n')
print(json.dumps({'path':str(root/'review.json'),'sha256':sha(root/'review.json'),'disposition':review['disposition']}))
