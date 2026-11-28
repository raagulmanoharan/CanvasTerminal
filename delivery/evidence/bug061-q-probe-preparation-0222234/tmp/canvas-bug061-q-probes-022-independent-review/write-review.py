import datetime,hashlib,json,pathlib
root=pathlib.Path(__file__).parent
integrity=json.loads((root/'integrity-checks.json').read_text())
review={
 'schemaVersion':1,'kind':'independent_Q022_probe_bundle_preparation_review','role':'V','reviewer':'/root/independent_review','createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'sourceCandidate':'022223463d4e32fa557f9b47af9ecef1720b2d32',
 'disposition':'Approve exact helper22/native15 probe preparation and the declared6helper/4native temporary verifier-control procedure under root existing conditional component-only execution authority. No probe/control was executed by V; no passing component result, genuine native TypeScript/runtime, architecture or product gate is inferred.',
 'probePreparationApproved':True,'probeExecutedByV':False,'productRuntimeExecuted':False,
 'bundle':{'path':'/tmp/canvas-bug061-q-probes-022-v2','manifestSha256':'02d73a600466c5708b14c64984f2cde7e0a050ad16cc257d7198dd4e7ec53385','helperSha256':'1e698a7c66d25491a7c22824de5a197a9b097fde209892fdaae56ec865574038','nativeSha256':'2547f15dba531487c4345edcb2a8a560b19c0c95d408be3b4573feab43887076','harnessSha256':'ea6fcadc4225e9e468d0c23118c0714cf7a5d8c76214c4e9f371a229e872337b','inputsSha256':'89a2780863752d887a202bc0db04889fe082a88750ee48146cf41511504c6543'},
 'integrity':integrity,
 'method':'Read full successor helper diff, native15 cases, independent fixture and actual-native loader plus control recipes. Independently hash all4281 retained files, verify56 source files against immutable Git022 and physical copies, compare7 native source slices with only declared export removal, exact setEol method and all10 present native patch postimages.',
 'resolvedPriorPreparationFindings':[
  {'id':'V61-QH-1','resolution':'Helper D03 controlled resolver is now independently deferred; during case records enter -> peer mutation -> return. Native N04 separately invokes actual extracted CodeActionItem.resolve with the original candidate and None token.'},
  {'id':'V61-QH-2','resolution':'Long256-character prefix keeps old D03/D11 ranges in bounds. Actual stale rejection and zero effects precede internal capture-count/context-reference assertions; converted batch passes through actual adapter after peer mutation without a native-options missing-context shortcut.'}
 ],
 'reviewedBehaviorBoundaries':[
  'Exact private SourceBinding provider hooks plus actual RenameSkeleton/getCodeActions/CodeActionItem/applyCodeAction/SourceBulkEditService control flow are the subjects. Imported native library code remains real; provider/model/transport/service tokens/command/notification sinks and source commits are controlled.',
  'Native call tracing establishes capture completion before delayed actual provider entry and second-target mutation, with a separate existing proof-gate interval. Initiator and peer target are distinguished.',
  'Own pending acknowledgment precedes compute capture. Setup cancellation releases native model/registry subscriptions and discovery timers without provider work.',
  'Eager menu waiting and lazy discovery/resolve preserve earlier source bases; unrelated C changes remain allowed, source preconditions use11/17 rather than native31/47, and accompanying command executes only after accepted edit.',
  'Same-source original candidate reuse/mutation, command containers, inherited fields, conversion/missing-context activation, pending destination and structural/EOL/async-upload boundaries are exercised in their declared helper or native scope.',
  'Native N11 directly covers BUG064 branded canonical rejection without item guard; N12 retains ordinary unbranded noncanonical error propagation. Notification rendering in a browser remains unmeasured.'
 ],
 'executionConditions':[
  'Use new output directories with reviewed Q61_OUT/Q61_NATIVE_OUT bindings; retain complete stdout/stderr/actual exit, every case and all unexpected failures. No retry or assertion/probe changes to erase failures.',
  'The original frozen bundle, both prior preparations, original851/e0d87 and original unsafe output remain immutable; verify original input/probe/source/dependency hashes before/after.',
  'Temporary control copies may apply only the declared unique-anchor source/native mutations. Regenerate exact affected slices and explicit mutant input/hash metadata, preserving original candidate binding as baseline plus unmistakable control identity.',
  'Count only intended behavior/order/projection-boundary failures. Hash/import/parser/setup/timeout failures cannot qualify controls. Retain exact diffs and raw command outputs for independent result review.',
  'Six helper and four native verifier controls are independent of and provide zero credit toward nine actual architecture mutants.',
  'Root execution authority remains component-only: no browser, Docker, DB, service, image, provider key/call or fixture operation. Final outcomes require separate independent evidence inspection.'
 ],
 'reviewerFailurePreserved':{'command':'06-command.json','actualExitCode':1,'error':'ValueError substring not found while treating display-escaped SourceBindingHooks end marker as literal source text.','initialChecker':'check-bundle.initial.py','correction':'check-bundle.py interprets only that documented display newline, requires a unique exact raw source occurrence and original/raw/output hashes. All7 slices then validate, exit0. Q product/probe files were not edited.'},
 'limits':['Preparation only. Q author syntax-only checks are not behavioral execution.','Helper and native probes use controlled source/model/provider/transport; they do not establish genuine TypeScript/F2/browser/durable DB/runtime acceptance.','All live E2B/Anthropic/OpenAI, full17/9/2, architecture/release and product-value/UX/multiplayer gates remain unqualified.'],
 'sourceComponentReview':{'path':'/tmp/canvas-bug064-after-0222234-independent-review/review.json','sha256':'f760db932c35b31247df9e4ff82d540a031574d6ecd71ba783b5fe336523712e'},
 'architectureProofsVerified':[],'productReleaseGatesPassed':[],'normalGroupsQualified':[],'mutantsQualified':[],'scratchQualified':[],
 'commands':{'path':str(root/'command-index.json'),'hashBinding':'Flat manifest covers final full stdout/stderr/actual exit records and hash/extraction checks.'}
}
(root/'review.json').write_text(json.dumps(review,indent=2)+'\n')
print(json.dumps({'path':str(root/'review.json'),'sha256':hashlib.sha256((root/'review.json').read_bytes()).hexdigest(),'disposition':review['disposition']}))
