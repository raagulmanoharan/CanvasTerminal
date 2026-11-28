from pathlib import Path
import json,subprocess,hashlib,datetime
repo=Path('/workspace/canvas-ide-integration');ev=Path('/tmp/canvas-arch02-3aacd7c-r01-q-evidence');commit='3aacd7c9f4d65d0cb23871e427033fc16919e762';context='2de7062b51d04a8105159ab482a3db9708986e4dc04d794d4d750e3be570f5fa'
def command(args,cwd=repo):
 p=subprocess.run(args,cwd=cwd,capture_output=True,text=True)
 if p.returncode: raise RuntimeError({'args':args,'exit':p.returncode,'stdout':p.stdout,'stderr':p.stderr})
 return p.stdout
head=command(['git','rev-parse','HEAD']).strip();dirty=command(['git','status','--porcelain=v1']);assert head==commit and dirty==''
manifestPath=repo/'.local/arch02-build-3aacd7c/source-manifest.json';buildPath=repo/'.local/arch02-build-3aacd7c/result.json';statePath=repo/'.local/arch02-3aacd7c-r01/state.json'
m=json.loads(manifestPath.read_text());b=json.loads(buildPath.read_text());s=json.loads(statePath.read_text())
assert m['commit']==commit and m['sourceUncommitted']==False and m['contextSha256']==context
# The frozen builder and runner use compact JS JSON encoding; manifest files contain only ASCII strings.
assert hashlib.sha256(json.dumps(m['files'],ensure_ascii=False,separators=(',',':')).encode()).hexdigest()==context
for item in m['files']: assert hashlib.sha256((repo/item['path']).read_bytes()).hexdigest()==item['sha256'],item['path']
assert b['completed'] and all(x['exitCode']==0 and x['rawExitCode']==0 for x in b['results'])
assert s['runId']=='arch02-50935ca74d' and s['status']=='ready' and s['variant']=='none' and s['origin']=='http://arch02-50935ca74d.ide.localhost:4342'
expected={'source':'sha256:ea88b1c3e5affbfa0d0bcff71daafc5d2eade3c9d9107c166055d1e0655e22fa','theia':'sha256:fe1d2ae74e02231554ca6a13c5f8456ea8a30b355217a53c85ddea399e9f18bf','gateway':'sha256:b829b67e9e26a33bc446b18616efc35b2c4d85e40a51a15d6537146627274af3'}
topology={}
for role,item in s['containers'].items():
 x=json.loads(command(['docker','inspect',item['id']]))[0]
 assert x['Id']==item['id'] and x['State']['Running'] and x['Config']['Labels']['org.canvas-ide.proof.run']==s['runId']
 topology[role]={'id':x['Id'],'image':x['Image'],'running':x['State']['Running'],'labels':{k:v for k,v in x['Config']['Labels'].items() if k.startswith('org.canvas-ide.')},'mounts':[{k:v.get(k) for k in ['Type','Name','Destination','RW']}for v in x['Mounts']],'ports':x['NetworkSettings']['Ports']}
 if role in expected:
  assert s['images'][role]['id']==b['images'][role]['id']==expected[role]==x['Image']
  assert s['images'][role]['commit']==commit and s['images'][role]['contextSha256']==context
  image=json.loads(command(['docker','image','inspect',x['Image']]))[0]
  assert image['Id']==expected[role] and image['Config']['Labels']['org.canvas-ide.source-revision']==commit and image['Config']['Labels']['org.canvas-ide.source-context-sha256']==context
  topology[role]['imageLabels']={k:v for k,v in image['Config']['Labels'].items() if k.startswith('org.canvas-ide.')}
 if role=='theia':
  assert 'CANVAS_SOURCE_PROOF_INSTRUMENTATION=1' in x['Config']['Env'] and 'CANVAS_SOURCE_PROOF_VARIANT=none' in x['Config']['Env']
  assert any(v['Destination']=='/workspace/repo' and v['Name']==s['volumes']['projection']['name'] and not v['RW'] for v in x['Mounts'])
q="SELECT json_build_object('head',head_sequence::int,'revision',head_revision,'manifestHash',manifest_hash,'files',jsonb_array_length(manifest),'commits',(SELECT count(*)::int FROM source_commits WHERE workspace_id='"+s['scope']['workspaceId']+"')) FROM source_workspaces WHERE workspace_id='"+s['scope']['workspaceId']+"'"
seed=json.loads(command(['docker','exec',s['containers']['postgres']['id'],'psql','-X','-q','-U','canvas_source','-d','canvas_source','-At','-v','ON_ERROR_STOP=1','-c',q]));assert seed['head']==seed['commits']==1 and seed['files']==13
pins={
 '/tmp/canvas-arch02-independent-R01.mjs':'851be762f26a653cf20ea43cf1a05e01ebad16749ff2a8cb48f62e3a81edeee3',
 '/tmp/canvas-r01-runner-review/review.json':'6bfdbeed59196aaba0fa81b9085102fe8a6db345673176a80577cdae65daf6b0',
 '/tmp/canvas-r01-gate-review-532e91a/review.json':'714c413cf300a617dac3b130ef6f0f5985e7e34b22aeb66c34a457189eb4c792'}
for path,expectedSha in pins.items(): assert hashlib.sha256(Path(path).read_bytes()).hexdigest()==expectedSha,path
identities={path:hashlib.sha256(Path(path).read_bytes()).hexdigest()for path in [str(manifestPath),str(buildPath),'/tmp/canvas-arch02-composition-3aacd7c/review.json',*pins]}
versions={'node':command(['node','--version']).strip(),'chromium':command(['/usr/bin/chromium','--version']).strip(),'playwright':command(['node','-p',"require('./node_modules/playwright/package.json').version"]).strip()}
code='import{createRequire}from"node:module";import{pathToFileURL}from"node:url";const p=process.cwd()+"/package.json",r=createRequire(p);await import(pathToFileURL(process.cwd()+"/index.js"));console.log(JSON.stringify(Object.fromEntries(["yjs","lib0","isomorphic.js"].map(n=>[n,{version:r(n+"/package.json").version,path:r.resolve(n+"/package.json")}]))));'
runtime=json.loads(command(['node','--input-type=module','-e',code],Path('/tmp/canvas-arch02-3aacd7c-r01-codec-run1/packages/source-runtime')))
assert runtime['yjs']['version']=='13.6.33' and runtime['lib0']['version']=='0.2.120' and runtime['isomorphic.js']['version']=='0.2.5'
assert not (Path('/tmp/canvas-arch02-3aacd7c-r01-codec-run1')/'node_modules').exists()
result={'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'reviewer':'Q /root/runtime_verification','head':head,'clean':not dirty,'sourceContextSha256':context,'manifestFilesVerified':len(m['files']),'artifactSha256':identities,'versions':versions,'runtime':runtime,'state':{'runId':s['runId'],'origin':s['origin'],'status':s['status'],'variant':s['variant'],'scope':s['scope'],'images':s['images']},'topology':topology,'seed':seed,'runtimeExecuted':False,'secretsPolicy':'Private configuration, passwords and cookies were not archived. Docker inspection was retained only through the explicit allowlist in this script.'}
(ev/'preflight-identity.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
