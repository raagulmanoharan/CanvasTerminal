from pathlib import Path
import subprocess,json,datetime,os,hashlib
p=Path('/tmp/canvas-arch02-3aacd7c-r01-q-evidence');runner=Path('/tmp/canvas-arch02-independent-R01.mjs');assert hashlib.sha256(runner.read_bytes()).hexdigest()=='851be762f26a653cf20ea43cf1a05e01ebad16749ff2a8cb48f62e3a81edeee3'
fd=os.open(p/'execution-one-only.lock',os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.write(fd,b'One root-authorized R-01 execution; never rerun this wrapper.\n');os.close(fd)
command=['node',str(runner),'--execute','--stage','risk','--repo','/workspace/canvas-ide-integration','--runtime','/tmp/canvas-arch02-3aacd7c-r01-codec-run1/packages/source-runtime','--commit','3aacd7c9f4d65d0cb23871e427033fc16919e762','--state','/workspace/canvas-ide-integration/.local/arch02-3aacd7c-r01/state.json','--run-id','arch02-50935ca74d','--build-dir','/workspace/canvas-ide-integration/.local/arch02-build-3aacd7c','--out','/tmp/canvas-arch02-3aacd7c-r01-run1']
metadata={'schemaVersion':1,'command':command,'cwd':'/workspace/canvas-ide-integration','startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'runnerSha256':hashlib.sha256(runner.read_bytes()).hexdigest(),'stdout':'execution.stdout','stderr':'execution.stderr','exitCode':None}
(p/'execution-command.json').write_text(json.dumps(metadata,indent=2)+'\n');print(json.dumps({'started':metadata}),flush=True)
with (p/'execution.stdout').open('xb') as out,(p/'execution.stderr').open('xb') as err:
 child=subprocess.Popen(command,cwd=metadata['cwd'],stdout=out,stderr=err);metadata['pid']=child.pid;(p/'execution-command.json').write_text(json.dumps(metadata,indent=2)+'\n');code=child.wait()
metadata.update(exitCode=code,finishedAt=datetime.datetime.now(datetime.timezone.utc).isoformat());(p/'execution-command.json').write_text(json.dumps(metadata,indent=2)+'\n');print(json.dumps({'completed':metadata}),flush=True);print((p/'execution.stdout').read_text(),end='');print((p/'execution.stderr').read_text(),end='');raise SystemExit(code)
