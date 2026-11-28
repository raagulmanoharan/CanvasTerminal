import pathlib,json,hashlib,re,difflib,copy,collections,shutil,tarfile,subprocess
r=pathlib.Path('/tmp/canvas-bug061-q-qualified-022-independent-review');b=pathlib.Path('/tmp/canvas-bug061-q-qualified-022-seal');f=pathlib.Path('/tmp/canvas-bug061-q-probes-022-v2');raw=pathlib.Path('/tmp/canvas-bug061-q-qualified-022-run1');sha=lambda x:hashlib.sha256(x).hexdigest();C='022223463d4e32fa557f9b47af9ecef1720b2d32'
assert sha((b/'report.json').read_bytes())=='da32ec9a4c4436b660489e439f2defe82058c8ea49e4e81ad311c34a321120d5';assert sha((b/'manifest.json').read_bytes())=='ced043e61412db32a2b325eb0fc4a0beb7b8f3b21a8d78c352e64a4e1b43d958'
manifest=json.loads((b/'manifest.json').read_text());assert len(manifest['files'])==166
for x in manifest['files']:
 data=(b/x['path']).read_bytes();assert len(data)==x['bytes'] and sha(data)==x['sha256'],x['path']
assert sha((f/'manifest.json').read_bytes())=='02d73a600466c5708b14c64984f2cde7e0a050ad16cc257d7198dd4e7ec53385';fm=json.loads((f/'manifest.json').read_text());assert len(fm['files'])==4281
frozen={}
for x in fm['files']:
 p=pathlib.Path(x['path']);data=p.read_bytes();assert sha(data)==x['sha256'] and len(data)==x['bytes'];frozen[str(p.relative_to(f))]=x['sha256']
for n in ['q-helper-probe.test.mjs','q-native-probe.test.mjs','native-harness.mjs','q-fixture.mjs','inputs.json','negative-controls.json','candidate-source.tar']:
 assert (b/n).read_bytes()==(f/n).read_bytes()
inputs=json.loads((f/'inputs.json').read_text());assert inputs['sourceCommit']==C
# All archived sources come from the exact declared Git022; extraction origins/native dependencies were independently approved and rehashed above.
archiveRows=[]
with tarfile.open(b/'candidate-source.tar') as tf:
 for member in tf.getmembers():
  if member.isfile():
   data=tf.extractfile(member).read();expected=subprocess.check_output(['git','show',C+':'+member.name],cwd='/workspace/canvas-ide-integration');assert data==expected,member.name;archiveRows.append({'path':member.name,'sha256':sha(data)})
(r/'archive-checks.json').write_text(json.dumps({'count':len(archiveRows),'allExactGit022':True,'files':archiveRows},indent=2)+'\n')
pos=json.loads((b/'positive/positive-command.json').read_text());assert pos['exitCode']==0;assert pos['command']==['node','--test','--test-isolation=none',str(f/'q-helper-probe.test.mjs'),str(f/'q-native-probe.test.mjs')];assert pos['cwd']==str(f) and pos['finishedAt']>pos['startedAt'];stdout=(b/'positive/positive.stdout').read_text();assert not (b/'positive/positive.stderr').read_bytes()
for key,value in [('tests',37),('pass',37),('fail',0),('cancelled',0),('skipped',0),('todo',0)]:assert re.search('^ℹ '+key+' '+str(value)+'$',stdout,re.M)
checks=[]
for group,count in [('helper',22),('native',15)]:
 report=json.loads((b/f'positive/{group}-output/report.json').read_text());assert report['pass']==count and report['fail']==0 and len(report['checks'])==count
 for x in report['checks']:
  detail=json.loads((b/f'positive/{group}-output'/str(x['id']+'.json')).read_text());assert detail['id']==x['id'] and detail['result']=='passed';checks.append({'id':x['id'],'group':group,'events':[{k:v for k,v in e.items() if k in ['sequence','event','fileId','version','ordinal']} for e in detail['events']],'effects':len(detail['effects']),'commands':len(detail.get('commands',[])),'messages':len(detail.get('messages',[])),'counters':detail.get('counters'),'unexpectedNativeErrors':detail.get('unexpectedNativeErrors',[])})
  if group=='native':assert detail['unexpectedNativeErrors']==[] and all(v==0 for v in detail['counters'].values())
(r/'positive-observation-audit.json').write_text(json.dumps({'count':37,'cases':checks},indent=2)+'\n')
recipes=json.loads((f/'negative-controls.json').read_text());controlRows=[]
for group in ['helper','native']:
 for recipe in recipes[group]['controls']:
  id=recipe['id'];d=b/'controls'/id;cand=raw/'controls'/id/'candidate';meta=json.loads((d/'command.json').read_text());res=json.loads((d/'result.json').read_text());mut=json.loads((d/'mutant-inputs.json').read_text());actualInputs=json.loads((cand/'inputs.json').read_text());assert mut==actualInputs
  if group=='helper':subject='source/'+recipe['path'];changes=[{'old':recipe['old'],'new':recipe['new']}]
  elif 'targetSource' in recipe:subject='source/'+recipe['targetSource'];changes=recipe['mutations']
  else:subject='source/node_modules/@theia/monaco-editor-core/'+recipe['targetNative'];changes=recipe['mutations']
  original=(f/subject).read_text();expected=original
  for change in changes:assert expected.count(change['old'])==1;(None);expected=expected.replace(change['old'],change['new'],1)
  actual=(cand/subject).read_bytes();assert actual==expected.encode()==(d/'mutant-subject.js').read_bytes()
  patch=''.join(difflib.unified_diff(original.splitlines(keepends=True),expected.splitlines(keepends=True),fromfile='production022/'+subject,tofile='intentional-control/'+subject));assert patch==(d/'declared-mutant.diff').read_text()
  allowed={subject,'inputs.json'};extractionRows=[]
  for key,item in inputs['extractions'].items():
   if item['origin']==subject:
    a=expected.index(item['startMarker']);end=item['endMarker'].replace('\\n','\n') if key=='SourceBindingHooks' else item['endMarker'];z=expected.index(end,a);rawSlice=expected[a:z];output=rawSlice
    if item['transformation']:output=output.replace(item['transformation']['old'],item['transformation']['new'],1)
    assert (cand/item['output']).read_bytes()==output.encode();assert mut['extractions'][key]['originSha256']==sha(actual) and mut['extractions'][key]['rawSha256']==sha(rawSlice.encode()) and mut['extractions'][key]['outputSha256']==sha(output.encode());allowed.add(item['output']);extractionRows.append(item['output'])
  differences=[]
  for rel,h in frozen.items():
   actualHash=sha((cand/rel).read_bytes())
   if actualHash!=h:differences.append(rel)
  assert set(differences)<=allowed and subject in differences and 'inputs.json' in differences,(id,differences,allowed)
  assert (cand/'manifest.json').read_bytes()==(f/'manifest.json').read_bytes()
  cm=mut.pop('controlledMutant');assert cm['id']==id and cm['baseSourceCommit']==C and cm['sourceDirty'] and not cm['productionAcceptance'] and cm['subject']==subject and cm['declaredMutation']==changes and cm['diffSha256']==sha(patch.encode())
  expectedInputs=copy.deepcopy(inputs)
  if 'targetNative' in recipe:
   rel=recipe['targetNative'];expectedInputs['privateNative']['entries'][rel]=sha(actual);expectedInputs['privateNative']['treeSha256']=sha(json.dumps(expectedInputs['privateNative']['entries'],separators=(',',':')).encode());expectedInputs['privateNative']['productionPostimagesNotClaimed']=True
   for p in expectedInputs['privateNative']['manifestPostimagesVerified']:
    if p['path']==rel:p['afterSha256']=sha(actual);p['basis']='intentional_verifier_mutant_not_production_postimage'
   for key in expectedInputs['extractions']:
    if expectedInputs['extractions'][key]['origin']==subject:expectedInputs['extractions'][key]=mut['extractions'][key]
  else:
   path=subject.removeprefix('source/');expectedInputs['gitFiles'][path]={'sha256':sha(actual),'bytes':len(actual),'mutant':True}
  assert mut==expectedInputs,(id,'unexpected input metadata change')
  case=recipe.get('target',recipe.get('targetCase'));probe='q-helper-probe.test.mjs' if group=='helper' else 'q-native-probe.test.mjs';assert meta['exitCode']==res['actualExitCode']==1 and meta['cwd']==str(cand) and meta['finishedAt']>meta['startedAt'];assert meta['command']==['node','--test','--test-isolation=none','--test-name-pattern=^'+re.escape(case)+'(?:\\s|$)',str(cand/probe)]
  obs=json.loads((d/'observations/report.json').read_text());assert obs['fail']==1 and obs['pass']==0 and len(obs['checks'])==1;failure=obs['checks'][0]['failure'];assert failure==res['failure'] and failure['name']=='AssertionError' and failure['code']=='ERR_ASSERTION'
  log=(d/'stdout').read_text();assert not (d/'stderr').read_bytes();assert 'ERR_ASSERTION' in log and not re.search(r'ERR_MODULE_NOT_FOUND|SyntaxError|ERR_ASSERTION.*hash|ENOENT',log)
  if id in ['Q61-NC-NATIVE-RENAME-LATE','Q61-NC-NATIVE-EAGER-LATE']:assert failure['message']=='Actual native capture must precede held provider invocation and peer mutation';classification='provider/capture temporal assertion'
  elif id=='Q61-NC6':assert 'deep-equal' in failure['message'] and "'selected'" in failure['message'] and "'new'" in failure['message'];classification='selected command container mutation assertion'
  else:assert 'Missing expected rejection' in failure['message'];classification='operational stale/owner/conversion rejection assertion'
  for n in ['command.json','result.json','stdout','stderr','declared-mutant.diff','mutant-subject.js']:
   assert (d/n).read_bytes()==(raw/'controls'/id/n).read_bytes()
  controlRows.append({'id':id,'targetCase':case,'group':group,'actualExitCode':1,'classification':classification,'failureMessage':failure['message'],'assertionsAndHarnessUnchanged':True,'onlyDeclaredSubjectMetadataAndDerivedSlicesDiffer':True,'differences':differences,'exactDerivedSlices':extractionRows})
(r/'control-audit.json').write_text(json.dumps({'count':len(controlRows),'helper':6,'native':4,'controls':controlRows},indent=2)+'\n')
# Preserve the compact complete Q seal as reviewed input; no dependency/private configuration copies.
copyRoot=r/'Q-retained-seal';shutil.copytree(b,copyRoot)
summary={'candidate':C,'QReportSha256':sha((b/'report.json').read_bytes()),'QManifestSha256':sha((b/'manifest.json').read_bytes()),'sealedFilesMatch':166,'originalFrozenFilesMatch':4281,'positiveActualExitCode':0,'positivePass':37,'helperPass':22,'nativePass':15,'archiveFilesExactGit':len(archiveRows),'temporaryControlsExecuted':10,'intendedBehaviorAssertions':10,'setupOrImportFailuresCredited':0,'sourceProbeHarnessAssertionChanges':0,'architectureMutantCredit':0,'rootIntegratedContinuity':'adapter/native/test exactf986=022; approved prior3aac runtime/authority/contracts continue independently','runtimeApproved':False}
(r/'checks.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps(summary,indent=2));print('CONTROLS',json.dumps([{k:v for k,v in x.items() if k in ['id','classification','actualExitCode','differences']} for x in controlRows],indent=2))
