from pathlib import Path
import json,hashlib,subprocess,datetime,shutil,os,re,difflib,sys
frozen=Path('/tmp/canvas-bug061-q-probes-022-v2');out=Path('/tmp/canvas-bug061-q-qualified-022-run1');positive=json.loads((out/'positive-result.json').read_text());assert positive['primaryExitCode']==0 and positive['helper']=={'pass':22,'fail':0}and positive['native']=={'pass':15,'fail':0};controls=json.loads((frozen/'negative-controls.json').read_text());results=[]
assert not (out/'controls-started.json').exists();(out/'controls-started.json').write_text(json.dumps({'startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'Root one6helper+4native execution after37positivecases andV exactapproval; no retries/assertion edits'},indent=2)+'\n')
for group in ['helper','native']:
 for control in controls[group]['controls']:
  name=control['id'];case=control.get('target',control.get('targetCase'));directory=out/'controls'/name;directory.mkdir(parents=True,exist_ok=False);candidate=directory/'candidate';shutil.copytree(frozen,candidate)
  if group=='helper':path=control['path'];target=candidate/'source'/path;changes=[{'old':control['old'],'new':control['new']}];nativeRelative=None
  elif 'targetSource'in control:path=control['targetSource'];target=candidate/'source'/path;changes=control['mutations'];nativeRelative=None
  else:nativeRelative=control['targetNative'];target=candidate/'source/node_modules/@theia/monaco-editor-core'/nativeRelative;path=None;changes=control['mutations']
  before=target.read_text();after=before
  for c in changes:assert after.count(c['old'])==1,(name,'ambiguous mutation');after=after.replace(c['old'],c['new'],1)
  target.write_text(after);diff=''.join(difflib.unified_diff(before.splitlines(keepends=True),after.splitlines(keepends=True),fromfile='production022/'+str(target.relative_to(candidate)),tofile='intentional-control/'+str(target.relative_to(candidate))));(directory/'declared-mutant.diff').write_text(diff)
  inputs=json.loads((candidate/'inputs.json').read_text());bindings=[]
  if path:
   inputs['gitFiles'][path]={'sha256':hashlib.sha256(after.encode()).hexdigest(),'bytes':len(after.encode()),'mutant':True};bindings.append({'path':path,'sha256':inputs['gitFiles'][path]['sha256']})
  else:
   entries=inputs['privateNative']['entries'];entries[nativeRelative]=hashlib.sha256(after.encode()).hexdigest();inputs['privateNative']['treeSha256']=hashlib.sha256(json.dumps(entries,separators=(',',':')).encode()).hexdigest();inputs['privateNative']['productionPostimagesNotClaimed']=True
   for item in inputs['privateNative']['manifestPostimagesVerified']:
    if item['path']==nativeRelative:item['afterSha256']=entries[nativeRelative];item['basis']='intentional_verifier_mutant_not_production_postimage'
   for key,item in inputs['extractions'].items():
    if item['origin']==target.relative_to(candidate).as_posix():
     a=after.index(item['startMarker']);b=after.index(item['endMarker'],a);raw=after[a:b];text=raw
     if item['transformation']:text=text.replace(item['transformation']['old'],item['transformation']['new'],1)
     (candidate/item['output']).write_text(text);item.update(originSha256=hashlib.sha256(after.encode()).hexdigest(),rawSha256=hashlib.sha256(raw.encode()).hexdigest(),outputSha256=hashlib.sha256(text.encode()).hexdigest(),mutant=True);bindings.append({'path':item['output'],'sha256':item['outputSha256']})
  inputs['controlledMutant']={'id':name,'baseSourceCommit':inputs['sourceCommit'],'sourceDirty':True,'productionAcceptance':False,'declaredMutation':changes,'subject':str(target.relative_to(candidate)),'diffSha256':hashlib.sha256(diff.encode()).hexdigest()};(candidate/'inputs.json').write_text(json.dumps(inputs,indent=2)+'\n')
  probe='q-helper-probe.test.mjs'if group=='helper'else'q-native-probe.test.mjs';assert (candidate/probe).read_bytes()==(frozen/probe).read_bytes();assert (candidate/'native-harness.mjs').read_bytes()==(frozen/'native-harness.mjs').read_bytes()
  # Same independently approved assertions/harness, with declared subject-only
  # mutation and truthful mutant input identities. No preflight hash failure credit.
  cmd=['node','--test','--test-isolation=none','--test-name-pattern=^'+re.escape(case)+'(?:\\s|$)',str(candidate/probe)];env=os.environ.copy();envName='Q61_OUT'if group=='helper'else'Q61_NATIVE_OUT';env[envName]=str(directory/'observations');meta={'id':name,'group':group,'targetCase':case,'command':cmd,'cwd':str(candidate),'environmentOverrides':{envName:env[envName]},'startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'exitCode':None,'stdout':'stdout','stderr':'stderr','bindings':bindings};(directory/'command.json').write_text(json.dumps(meta,indent=2)+'\n')
  with (directory/'stdout').open('xb')as stdout,(directory/'stderr').open('xb')as stderr:r=subprocess.run(cmd,cwd=candidate,env=env,stdout=stdout,stderr=stderr)
  meta.update(exitCode=r.returncode,finishedAt=datetime.datetime.now(datetime.timezone.utc).isoformat());(directory/'command.json').write_text(json.dumps(meta,indent=2)+'\n');reportPath=directory/'observations/report.json';report=json.loads(reportPath.read_text())if reportPath.exists()else None;matching=[x for x in (report or{}).get('checks',[])if x['id']==case];failure=matching[0].get('failure')if len(matching)==1 else None
  detected=False;reason='Not an intended behavioral assertion failure'
  if r.returncode==1 and report and report['fail']==1 and report['pass']==0 and len(matching)==1 and failure and failure['name']=='AssertionError'and failure.get('code')=='ERR_ASSERTION':
   message=failure['message']
   if name=='Q61-NC6':detected='selected'in message and 'new'in message and 'deep-equal'in message;reason='Mutated argument-array container violated selected invocation snapshot'
   elif name in ['Q61-NC-NATIVE-RENAME-LATE','Q61-NC-NATIVE-EAGER-LATE']:detected='Actual native capture must precede held provider invocation and peer mutation'in message;reason='Actual native capture/provider/mutation order assertion detected late capture'
   else:detected='Missing expected rejection'in message;reason='Operational stale/owner rejection was missing; intended guarded behavior detected'
  result={'id':name,'group':group,'targetCase':case,'actualExitCode':r.returncode,'detectedByBehavior':detected,'reason':reason,'failure':failure,'report':str(reportPath),'mutantDiff':str(directory/'declared-mutant.diff'),'sourceBindings':bindings,'probeAndHarnessUnchanged':True};(directory/'result.json').write_text(json.dumps(result,indent=2)+'\n');results.append(result);(out/'controls-partial.json').write_text(json.dumps(results,indent=2)+'\n');print(json.dumps({'control':name,'exit':r.returncode,'behaviorDetected':detected,'reason':reason}),flush=True)
  if not detected:
   (out/'controls-unexpected-stop.json').write_text(json.dumps(result,indent=2)+'\n');raise SystemExit(2)
manifest=json.loads((frozen/'manifest.json').read_text());assert hashlib.sha256((frozen/'manifest.json').read_bytes()).hexdigest()=='02d73a600466c5708b14c64984f2cde7e0a050ad16cc257d7198dd4e7ec53385'
for item in manifest['files']:
 data=Path(item['path']).read_bytes();assert len(data)==item['bytes']and hashlib.sha256(data).hexdigest()==item['sha256'],item['path']
summary={'result':'all_declared_component_verifier_controls_detected_by_behavior','executions':len(results),'helper':sum(x['group']=='helper'for x in results),'native':sum(x['group']=='native'for x in results),'allActualExitCodes':[x['actualExitCode']for x in results],'allDetectedByBehavior':all(x['detectedByBehavior']for x in results),'frozen4281InputFilesUnchanged':True,'architectureMutantCredit':0,'fixtureExecuted':False,'results':results};(out/'controls-result.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps({'completed':10,'helper':6,'native':4,'allDetectedByBehavior':True,'originalUnchanged':True}),flush=True)
