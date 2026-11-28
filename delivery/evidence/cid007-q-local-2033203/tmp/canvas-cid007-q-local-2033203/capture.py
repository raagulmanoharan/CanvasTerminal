from pathlib import Path
import subprocess,json,datetime,os,sys
p=Path('/tmp/canvas-cid007-q-local-2033203');repo='/workspace/canvas-ide-tracker-integration';label=sys.argv[1]
commands={'local-browser':['node','apps/delivery/browser-check.mjs'],'static-browser':['node','apps/delivery/static-browser-check.mjs'],'targeted-policy-module-workflow':['node','--test','--test-isolation=none','tests/delivery-pages-workflow.test.mjs','tests/delivery-publication.test.mjs','tests/sprint-value-review.test.mjs']}
args=commands[label];env=os.environ.copy();overrides={'NODE_PATH':'/workspace/canvas-ide/node_modules','PATH':'/workspace/canvas-ide/node_modules/.bin:'+env.get('PATH',''),'DELIVERY_EVIDENCE_PARENT':str(p/'outputs'),'DELIVERY_BROWSER_EXECUTABLE':'/usr/bin/chromium'};env.update(overrides)
meta={'label':label,'command':args,'cwd':repo,'environmentOverrides':{k:v for k,v in overrides.items()if k!='PATH'},'PATH_prefix':'/workspace/canvas-ide/node_modules/.bin','startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'exitCode':None,'stdout':label+'.stdout','stderr':label+'.stderr'};m=p/(label+'-command.json')
with m.open('x')as f:json.dump(meta,f,indent=2)
print(json.dumps({'started':meta}),flush=True)
with (p/(label+'.stdout')).open('xb')as out,(p/(label+'.stderr')).open('xb')as err:
 child=subprocess.Popen(args,cwd=repo,env=env,stdout=out,stderr=err);meta['pid']=child.pid;m.write_text(json.dumps(meta,indent=2)+'\n');code=child.wait()
meta.update(exitCode=code,finishedAt=datetime.datetime.now(datetime.timezone.utc).isoformat());m.write_text(json.dumps(meta,indent=2)+'\n');print(json.dumps({'finished':meta}),flush=True);print((p/(label+'.stdout')).read_text());print((p/(label+'.stderr')).read_text());raise SystemExit(code)
