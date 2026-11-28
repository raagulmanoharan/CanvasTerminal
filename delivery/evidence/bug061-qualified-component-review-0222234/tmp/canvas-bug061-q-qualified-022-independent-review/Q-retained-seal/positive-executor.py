from pathlib import Path
import json,hashlib,subprocess,datetime,os,sys
frozen=Path('/tmp/canvas-bug061-q-probes-022-v2');out=Path('/tmp/canvas-bug061-q-qualified-022-run1');out.mkdir(exist_ok=False);manifest=json.loads((frozen/'manifest.json').read_text());assert hashlib.sha256((frozen/'manifest.json').read_bytes()).hexdigest()=='02d73a600466c5708b14c64984f2cde7e0a050ad16cc257d7198dd4e7ec53385'
for item in manifest['files']:
 data=Path(item['path']).read_bytes();assert len(data)==item['bytes']and hashlib.sha256(data).hexdigest()==item['sha256'],item['path']
cmd=['node','--test','--test-isolation=none',str(frozen/'q-helper-probe.test.mjs'),str(frozen/'q-native-probe.test.mjs')];overrides={'Q61_OUT':str(out/'helper-output'),'Q61_NATIVE_OUT':str(out/'native-output')};env=os.environ.copy();env.update(overrides);meta={'command':cmd,'cwd':str(frozen),'environmentOverrides':overrides,'startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'exitCode':None,'stdout':'positive.stdout','stderr':'positive.stderr','authorization':'Root one qualified37-case component run after V explicit exact022probe approval; no livefixture.'};(out/'positive-command.json').write_text(json.dumps(meta,indent=2)+'\n');print(json.dumps({'started':meta}),flush=True)
with (out/'positive.stdout').open('xb')as stdout,(out/'positive.stderr').open('xb')as stderr:
 child=subprocess.Popen(cmd,cwd=frozen,env=env,stdout=stdout,stderr=stderr);meta['pid']=child.pid;(out/'positive-command.json').write_text(json.dumps(meta,indent=2)+'\n');code=child.wait()
meta.update(exitCode=code,finishedAt=datetime.datetime.now(datetime.timezone.utc).isoformat());(out/'positive-command.json').write_text(json.dumps(meta,indent=2)+'\n');unchanged=True
for item in manifest['files']:
 data=Path(item['path']).read_bytes();unchanged=unchanged and len(data)==item['bytes']and hashlib.sha256(data).hexdigest()==item['sha256']
reports={}
for role in ['helper','native']:
 path=out/(role+'-output')/'report.json';reports[role]=json.loads(path.read_text())if path.exists()else None
result={'primaryExitCode':code,'frozenInputFilesUnchanged':unchanged,'sourceCommit':'022223463d4e32fa557f9b47af9ecef1720b2d32','helper':{'pass':reports['helper'].get('pass'),'fail':reports['helper'].get('fail')}if reports['helper']else None,'native':{'pass':reports['native'].get('pass'),'fail':reports['native'].get('fail')}if reports['native']else None,'negativeControlsExecuted':False,'nativeFixtureExecuted':False};(out/'positive-result.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'finished':meta,'result':result}),flush=True);print((out/'positive.stdout').read_text());print((out/'positive.stderr').read_text());raise SystemExit(code if unchanged else 2)
