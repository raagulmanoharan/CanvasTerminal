import pathlib,json,subprocess,hashlib,re,os,datetime,shutil
r=pathlib.Path('/tmp/canvas-arch02-build-f9866e9-independent-review');repo=pathlib.Path('/workspace/canvas-ide-integration');d=repo/'.local/arch02-build-f9866e9';C='f9866e9b40188a6a9fc54d24749502afd60bbd9a';sha=lambda b:hashlib.sha256(b).hexdigest()
def git(*a):return subprocess.check_output(['git',*a],cwd=repo)
assert git('rev-parse','HEAD').decode().strip()==C and git('status','--porcelain')==b''
result=json.loads((d/'result.json').read_text());m=json.loads((d/'source-manifest.json').read_text());assert result['manifest']==m and m['commit']==C and not m['sourceUncommitted'] and m['sourceMode']=='Exact captured Git commit archive';assert result['completed']
assert m['buildRunnerSha256']==sha(git('show',C+':scripts/proofs/source-collaboration-build.mjs'))
assert sha(json.dumps(m['files'],separators=(',',':'),ensure_ascii=False).encode())==m['contextSha256']
allpaths=git('ls-tree','-r','--name-only',C).decode().splitlines();prefixes=['apps/theia/','packages/theia-source/','packages/source-runtime/','packages/contracts/','services/source/','proofs/workspace-routing/','proofs/source-collaboration/']
expected={p for p in allpaths if p.startswith(tuple(prefixes)) or re.fullmatch(r'scripts/proofs/source-collaboration[^/]*\.mjs',p)}
assert len({x['path'] for x in m['files']})==len(m['files']) and {x['path'] for x in m['files']}==expected
context=pathlib.Path(result['results'][0]['command'][-1]);contextAvailable=context.is_dir();rows=[]
for x in m['files']:
 p=x['path'];b=git('show',C+':'+p);h=sha(b);assert h==x['sha256'];assert sha((repo/p).read_bytes())==h
 if contextAvailable:assert sha((context/p).read_bytes())==h
 rows.append({'path':p,'sha256':h,'exactGit':True,'worktreeExact':True,'retainedBuildContextExact':contextAvailable})
(r/'source-context-checks.json').write_text(json.dumps({'commit':C,'contextSha256':m['contextSha256'],'count':len(rows),'expectedCompletePathSet':True,'contextPath':str(context),'contextAvailable':contextAvailable,'files':rows},indent=2)+'\n')
roles=['source','theia','gateway'];assert [x['role'] for x in result['results']]==roles and set(result['images'])==set(roles);dockerRows=[]
for x in result['results']:
 role=x['role'];a=x['command'];df=x['dockerfile'];assert a[:5]==['docker','build','--progress=plain','--platform','linux/amd64'];assert a[-1]==str(context);assert x['exitCode']==0 and x['rawExitCode']==0 and x['signal'] is None
 assert 'org.canvas-ide.source-revision='+C in a and 'org.canvas-ide.source-context-sha256='+m['contextSha256'] in a and 'org.canvas-ide.source-uncommitted=false' in a and 'org.canvas-ide.proof.role='+role in a
 original=git('show',C+':'+df['source']).decode();used=(d/('Dockerfile.'+role+'.used')).read_bytes();assert sha(used)==df['sha256']
 if role=='source':adapted=original
 else:
  instructions=[]
  for line in original.split('\n'):
   if instructions and re.search(r'\\\s*$',instructions[-1]):instructions[-1]=re.sub(r'\\\s*$','',instructions[-1])+' '+line.lstrip()
   else:instructions.append(line)
  def quote(v):return "'"+v.replace("'","'\\''")+"'"
  adapted='\n'.join(('RUN --mount=type=secret,id=proxy_ca,required=true --mount=type=secret,id=combined_ca,required=true NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca SSL_CERT_FILE=/run/secrets/combined_ca REQUESTS_CA_BUNDLE=/run/secrets/combined_ca GIT_SSL_CAINFO=/run/secrets/combined_ca /bin/sh -c '+quote(line[4:].replace('\n',' '))) if line.startswith('RUN ') else line for line in instructions)
 assert used==adapted.encode(),role
 ignore=d/('Dockerfile.'+role+'.ignore.used')
 if df['ignoreSha256'] is not None:
  b=ignore.read_bytes();assert sha(b)==df['ignoreSha256'] and b==git('show',C+':'+df['source']+'.dockerignore')
 else:assert not ignore.exists()
 image=result['images'][role]['id'];assert re.fullmatch(r'sha256:[0-9a-f]{64}',image);log=(d/(role+'.log')).read_text();assert 'writing image '+image+' done' in log;assert 'naming to docker.io/library/'+result['images'][role]['tag']+' done' in log
 dockerRows.append({'role':role,'id':image,'actualExitCode':x['exitCode'],'rawExitCode':x['rawExitCode'],'signal':x['signal'],'dockerfile':df,'sourceMatchesOrExactReviewedTrustAdaptation':True,'imageIdRecordedInActualLog':True,'cachedSteps':len(re.findall(r'^#\d+ CACHED$',log,re.M))})
if contextAvailable:
 retained={str(p.relative_to(context)) for p in context.rglob('*') if p.is_file()};extras=retained-expected;assert extras=={'Dockerfile.theia.session','Dockerfile.theia.session.dockerignore','Dockerfile.gateway.session'},extras
 for role in ['theia','gateway']:assert (context/('Dockerfile.'+role+'.session')).read_bytes()==(d/('Dockerfile.'+role+'.used')).read_bytes()
 assert (context/'Dockerfile.theia.session.dockerignore').read_bytes()==(d/'Dockerfile.theia.ignore.used').read_bytes()
# Parse the actual verify stage JSON emitted in Theia build log, never invoke apply/verify or Docker.
log=(d/'theia.log').read_text();norm='\n'.join(re.sub(r'^#\d+\s+\d+(?:\.\d+)?\s?','',line) for line in log.splitlines());start=norm.index('> node ../../packages/theia-source/patches/apply.mjs --node-modules=node_modules --verify');j=norm.index('{',start);verify,end=json.JSONDecoder().raw_decode(norm[j:]);patch=json.loads(git('show',C+':packages/theia-source/patches/manifest.json'))
(r/'native-verify-log-object.json').write_text(json.dumps(verify,indent=2)+'\n');print('NATIVEVERIFYKEYS',list(verify),'PATCHKEYS',list(patch))
# Author native log object's exact record shape is independently retained for field-by-field follow-up.
execution=json.loads(pathlib.Path('/tmp/canvas-arch02-build-f9866e9-execution.json').read_text());assert execution['commit']==C and execution['exitCode']==0 and execution['signal'] is None and execution['command']==['node','scripts/proofs/source-collaboration-build.mjs','.local/arch02-build-f9866e9'];combined=pathlib.Path(execution['log']).read_text();assert json.loads(combined.splitlines()[-1])['completed']
foundation=json.loads(pathlib.Path('/tmp/canvas-arch02-foundation-f9866e9/result.json').read_text());assert foundation['commit']==C and foundation['command']==['npm','run','check'] and foundation['exitCode']==0 and foundation['signal'] is None and not foundation['truncated'] and foundation['statusAfter']==''
for a in foundation['artifacts']:assert sha(pathlib.Path(a['path']).read_bytes())==a['sha256']
flog=pathlib.Path(foundation['artifacts'][0]['path']).read_text()
for n,v in [('tests',126),('pass',126),('fail',0),('cancelled',0),('skipped',0),('todo',0)]:assert re.search('^ℹ '+n+' '+str(v)+'$',flog,re.M)
assert 'Board valid: 54 cards, 10 gates. Evidence digests verified.' in flog and 'catalog_structure_only' in flog and 'typecheck:contracts' in flog and 'Delivery UI built in dist/delivery.' in flog
checkpoint=json.loads(pathlib.Path('/tmp/canvas-source-checkpoint-f9866e9.json').read_text());assert checkpoint['commit']==C and checkpoint['verified'] and checkpoint['remoteBranch']=='work/source-collaboration';assert all(x['exitCode']==0 for x in checkpoint['results']);assert checkpoint['results'][1]['stdout']==C+'\trefs/heads/work/source-collaboration\n'
# Safe evidence copies only: root already-retained build logs/recipes/results; no certificates/env/config copies.
copyPaths=[d/n for n in ['result.json','source-manifest.json','Dockerfile.source.used','Dockerfile.theia.used','Dockerfile.gateway.used','Dockerfile.source.ignore.used','Dockerfile.theia.ignore.used','source.log','theia.log','gateway.log']]+[pathlib.Path('/tmp/canvas-arch02-build-f9866e9-execution.json'),pathlib.Path('/tmp/canvas-arch02-build-f9866e9.txt'),pathlib.Path('/tmp/canvas-arch02-foundation-f9866e9/result.json'),pathlib.Path(foundation['artifacts'][0]['path']),pathlib.Path('/tmp/canvas-source-checkpoint-f9866e9.json')]
archive=r/'retained-root-evidence';archive.mkdir();copies=[]
for p in copyPaths:
 name=('foundation-'+p.name) if p.parent.name=='canvas-arch02-foundation-f9866e9' else p.name;dest=archive/name;b=p.read_bytes();dest.write_bytes(b);copies.append({'original':str(p),'copy':str(dest.relative_to(r)),'bytes':len(b),'sha256':sha(b)})
(r/'root-evidence-copy-manifest.json').write_text(json.dumps({'files':copies},indent=2)+'\n')
assert git('rev-parse','HEAD').decode().strip()==C and git('status','--porcelain')==b''
checks={'candidate':C,'contextSha256':m['contextSha256'],'sourceContextFiles':len(rows),'allExactGitWorktreeAndAvailableContext':True,'contextAvailable':contextAvailable,'sourceManifestSha256':sha((d/'source-manifest.json').read_bytes()),'resultSha256':sha((d/'result.json').read_bytes()),'images':dockerRows,'buildActualExitCode':0,'foundation':{'executedBy':'root','actualExitCode':0,'tests':126,'pass':126,'fail':0,'otherChecks':['board/evidence policy','catalog structure','contracts typecheck','delivery dashboard build'],'resultSha256':sha(pathlib.Path('/tmp/canvas-arch02-foundation-f9866e9/result.json').read_bytes())},'remoteCheckpoint':'retained root push/ls-remote receipt inspected; no network call by V','allReadOnlyByV':True,'runtimeExecutedByV':False}
(r/'provenance-checks.json').write_text(json.dumps(checks,indent=2)+'\n');print(json.dumps(checks,indent=2))
