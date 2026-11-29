from pathlib import Path
import subprocess,json,os,hashlib,datetime

out=Path('/tmp/canvas-bug066-v-current-path.txt').read_text().strip()
out=Path(out);snapshot=out/'source';subject=snapshot/'scripts/proofs/source-fixture-inspect.mjs'
commands=[]
def run(label, command, cwd=snapshot, env=None):
    start=datetime.datetime.now(datetime.timezone.utc).isoformat()
    p=subprocess.run(command,cwd=cwd,env=env,text=True,capture_output=True)
    (out/(label+'.stdout')).write_text(p.stdout);(out/(label+'.stderr')).write_text(p.stderr)
    row={'label':label,'command':command,'cwd':str(cwd),'startedAt':start,'finishedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'exitCode':p.returncode,'signal':None if p.returncode>=0 else -p.returncode,'stdout':label+'.stdout','stderr':label+'.stderr','truncated':False}
    commands.append(row);(out/'commands-partial.json').write_text(json.dumps(commands,indent=2)+'\n')
    return p,row

p,row=run('author-components',['node','--test','--test-isolation=none','scripts/proofs/source-fixture-inspect.test.mjs'])
assert p.returncode==0,p.stderr
assert 'tests 19' in p.stdout and 'pass 19' in p.stdout and 'fail 0' in p.stdout,p.stdout

# Retain the author's synthetic component fixture generator, unchanged except
# adding an export in a separate support module. It is not an independent
# fixture oracle; the new checks below target actual CLI process behavior.
testsource=(snapshot/'scripts/proofs/source-fixture-inspect.test.mjs').read_text()
prefix=testsource.split('\nfunction rejects(')[0]
factory=snapshot/'scripts/proofs/v-component-fixture.mjs';factory.write_text(prefix+'\nexport { fixture };\n')
factoryScript=out/'make-fixture.mjs';factoryScript.write_text('import { fixture } from '+json.dumps(factory.as_uri())+';\nconsole.log(JSON.stringify(fixture()));\n')
p,row=run('fixture-generator',['node',str(factoryScript)])
assert p.returncode==0,p.stderr
data=json.loads(p.stdout)
binpath=out/'fake-bin';binpath.mkdir();fake=binpath/'docker'
fake.write_text('''#!/usr/bin/python3
import os,sys,json
from pathlib import Path
with open(os.environ['V_INSPECT_LOG'],'a') as f:f.write(json.dumps(sys.argv[1:])+'\\n')
mode=os.environ['V_INSPECT_MODE']
if mode=='error':
 print('V_SYNTHETIC_UNSELECTED_SECRET',file=sys.stderr);print('V_SYNTHETIC_UNSELECTED_SECRET');sys.exit(9)
if mode=='malformed':print('V_SYNTHETIC_UNSELECTED_SECRET');sys.exit(0)
args=sys.argv[1:]
if len(args)!=3 or args[1]!='inspect' or args[0] not in ['image','container']:sys.exit(13)
d=json.loads(Path(os.environ['V_INSPECT_DATA']).read_text());ref=args[2]
if args[0]=='image':
 role='postgres' if ref.startswith('docker.io/library/postgres:') else next((r for r,x in d['state']['images'].items() if x['id']==ref),None)
else:role=next((r for r,x in d['state']['containers'].items() if x['id']==ref),None)
if role is None:sys.exit(14)
print(json.dumps([d['images' if args[0]=='image' else 'containers'][role]]))
''');fake.chmod(0o755)
observations=[]
for label,mode,expected in [('cli-positive','normal',0),('cli-docker-error','error',1),('cli-malformed-response','malformed',1),('cli-invalid-state','normal',1)]:
    case=out/label;case.mkdir();d=json.loads(json.dumps(data));statepath=case/'state.json';private=case/(d['state']['runId']+'-private')
    old=d['state']['private'].copy()
    for key,name in [('sourceConfig','source.json'),('gatewayConfig','gateway.json'),('postgresPassword','postgres-password')]:
        d['state']['private'][key]=str(private/name)
    for container in d['containers'].values():
        for mount in container['Mounts']:
            if mount['Type']=='bind':
                key=next(k for k,v in old.items() if mount['Source']==v);mount['Source']=d['state']['private'][key]
    if label=='cli-invalid-state':d['state']['status']='stopped'
    statepath.write_text(json.dumps(d['state']));buildpath=case/'build.json';buildpath.write_text(json.dumps(d['build']));datapath=case/'synthetic-inspect.json';datapath.write_text(json.dumps(d))
    log=case/'calls.jsonl';env=dict(os.environ);env.update(PATH=str(binpath)+os.pathsep+env['PATH'],V_INSPECT_MODE=mode,V_INSPECT_DATA=str(datapath),V_INSPECT_LOG=str(log))
    p,row=run(label,['node',str(subject),'--state',str(statepath),'--build',str(buildpath)],env=env)
    assert p.returncode==expected,(label,p.returncode,p.stdout,p.stderr)
    calls=[json.loads(x) for x in log.read_text().splitlines()] if log.exists() else []
    if expected==0:
        result=json.loads(p.stdout);assert len(calls)==8 and all(x[1]=='inspect' for x in calls)
        assert result['containers']['postgres']['Mounts'][1]['Name'] is None
        assert result['containers']['theia']['Mounts'][0]['Name']==d['state']['volumes']['projection']['name']
        assert not private.exists(),'CLI must not need private configuration/password files'
        for value in ['fixture-env-secret','fixture-label-secret','192.0.2.123',str(out),'UNSELECTED_SECRET']:assert value not in p.stdout,value
    elif label=='cli-docker-error':assert len(calls)==1 and p.stderr.strip()=='postgres: docker_inspect_failed'
    elif label=='cli-malformed-response':assert len(calls)==1 and p.stderr.strip()=='postgres: invalid_docker_response'
    else:assert len(calls)==0 and p.stderr.strip()=='fixture: fixture_not_ready'
    assert 'V_SYNTHETIC_UNSELECTED_SECRET' not in p.stdout+p.stderr
    observations.append({'case':label,'actualExitCode':p.returncode,'expectedExitCode':expected,'fakeInspectCalls':len(calls),'matched':True,'privateFilesCreated':False})

result={'subjectCommit':'5006a2f086391209199e96e1593e2b08806c771a','originalAuthorComponentCases':19,'authorComponentExitCode':0,'VCLIControls':observations,'commands':commands,'boundary':'Pure synthetic metadata and fake-Docker CLI process controls only; no actual Docker, daemon, SQL, browser, fixture or R01 activity. Author synthetic fixture generator is reused and disclosed.','sourceFilesUnchanged':True}
for row in json.loads((out/'source-inputs.json').read_text())['sourceFiles']:assert hashlib.sha256((snapshot/row['path']).read_bytes()).hexdigest()==row['sha256']
(out/'component-results.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'componentCases':19,'componentPass':19,'VCLIControls':len(observations),'controlOutcomes':[x['actualExitCode'] for x in observations],'noActualDocker':True}))
