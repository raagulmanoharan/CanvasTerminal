from pathlib import Path
import subprocess,tarfile,io,gzip,json,hashlib,datetime
root=Path('/tmp/canvas-cid007-v-stop-cvio15r6');commands=[];sha=lambda b:hashlib.sha256(b).hexdigest()
repo='/workspace/canvas-ide';site_repo='/workspace/sites/canvas-terminal-progress';canonical='0dbd513e4bd99619cc5720322d68f90ad69c48f0';site_commit='a2dd96b7f99dff70de195aaef408437d8bb5e2ab';prior='43a5727e98758dcfde6fdb03fce3f2b6d6bbcaf5';prior_site='96899136fd2b3a4b63826c2d2f9b169683b2355c'
def git(cwd,*args):
 argv=['git',*args];r=subprocess.run(argv,cwd=cwd,capture_output=True);entry={'argv':argv,'cwd':cwd,'exitCode':r.returncode if r.returncode>=0 else None,'signal':None if r.returncode>=0 else -r.returncode,'stdoutBytes':len(r.stdout),'stdoutSha256':sha(r.stdout),'stderr':r.stderr.decode(errors='replace'),'truncated':False};commands.append(entry);(root/'command-results.json').write_text(json.dumps(commands,indent=2)+'\n')
 if r.returncode:raise RuntimeError(f'{argv} failed {r.returncode}')
 return r.stdout
publication=json.loads((root/'publication.json').read_text());package=json.loads((root/'package.json').read_text());push=json.loads((root/'source-push.json').read_text());native=json.loads((root/'native-observations.json').read_text());version=next(x['data'] for x in native['operations'] if x['operation']=='get_site_version');site=next(x['data'] for x in native['operations'] if x['operation']=='get_site')
assert publication['canonicalCommit']==package['canonicalCommit']==canonical and publication['sourceCommit']==package['siteSourceCommit']==push['commit_sha']==push['remoteCommit']==site_commit
assert push['exitCode']==push['remoteVerificationExitCode']==0
assert publication['nativeResult']['status']=='succeeded' and publication['nativeResult']['failure_message'] is None
assert publication['nativeResult']['id']==version['deployment_id'] and publication['nativeResult']['version_id']==version['id']
assert version['version_number']==site['latest_version_number']==3 and version['source']['commit_sha']==site_commit
assert site['status']=='active' and site['current_live_url']==publication['nativeResult']['url']=='https://canvas-terminal-progress-raagul.raagulmanoharan.chatgpt.site'
assert site['current_user_role']=='owner' and site['access_policy']=={'access_mode':'custom','ownerCount':1,'allowedUserCount':1,'nonOwnerUserCount':0,'allowedEditorCount':0,'allowedGroupCount':0,'externalVisitorCount':0}
compressed=Path(package['archive']).read_bytes();assert sha(compressed)==package['archiveSha256']==publication['archiveSha256'];assert len(compressed)==package['bytes'];decoded=gzip.decompress(compressed)
with tarfile.open(fileobj=io.BytesIO(decoded),mode='r:') as tar:
 members=tar.getmembers();assert all(m.isfile() or m.isdir() for m in members);files={m.name:tar.extractfile(m).read() for m in members if m.isfile()}
expected=['.openai/hosting.json','dist/.nojekyll','dist/app.js','dist/board.json','dist/index.html','dist/modules.js','dist/modules.json','dist/snapshot.json','dist/styles.css'];assert sorted(files)==expected==package['files'];manifest=[]
for name,body in sorted(files.items()):
 assert git(site_repo,'show',f'{site_commit}:{name}')==body
 listed=next(x for x in package['payloads'] if x['path']==name);assert sha(body)==listed['sha256'] and len(body)==listed['bytes'];manifest.append({'path':name,'sha256':sha(body),'bytes':len(body),'matchesSiteGit':True})
changes=git(site_repo,'diff','--name-only',prior_site,site_commit,'--','dist').decode().splitlines();assert changes==['dist/board.json','dist/snapshot.json'];assert git(site_repo,'show',f'{prior_site}:.openai/hosting.json')==files['.openai/hosting.json']
for name in ['app.js','styles.css','modules.js']:assert git(repo,'show',f'{canonical}:apps/delivery/{name}')==files['dist/'+name]
for name in ['board.json','modules.json']:assert git(repo,'show',f'{canonical}:delivery/{name}')==files['dist/'+name]
html=git(repo,'show',f'{canonical}:apps/delivery/index.html').decode()
for name,before,after in [('board','api/board','./board.json'),('modules','api/modules','./modules.json'),('attribution','','./snapshot.json')]:
 target=f'<meta name="delivery-{name}-url" content="{before}" />';assert html.count(target)==1;html=html.replace(target,f'<meta name="delivery-{name}-url" content="{after}" />')
assert files['dist/index.html']==html.encode() and files['dist/.nojekyll']==b''
assert files['.openai/hosting.json']==git(repo,'show',f'{canonical}:hosting/tracker/.openai/hosting.json')
board=json.loads(files['dist/board.json']);snapshot=json.loads(files['dist/snapshot.json']);gate=next(g for g in board['gates'] if g['id']=='G0');arch=next(c for c in board['cards'] if c['id']=='ARCH-02');review=gate['valueReview']
assert snapshot=={'schemaVersion':1,'repository':'raagulmanoharan/CanvasTerminal','sourceCommit':canonical,'sourceDirty':False,'boardRevision':99,'boardSha256':sha(files['dist/board.json']),'modulesSha256':sha(files['dist/modules.json'])}
assert board['revision']==99 and len(board['cards'])==54 and sum(c['status']=='done' for c in board['cards'])==8 and len(board['bugs'])==66
assert board['metadata']['verifiedProductBuilds']==0 and not any(g['status']=='passed' for g in board['gates'])
assert gate['status']=='blocked' and review['decision']=='stop' and review['commit']==prior
assert set(review['answers'])=={'collaboration','ux','multiplayer'}
stop_reports=[]
for question in ['collaboration','ux','multiplayer']:
 answer=review['answers'][question];assert answer['verdict']=='unproven' and answer['reason'].strip() and answer['evidenceIds']
 for evidence_id in answer['evidenceIds']:
  assert evidence_id in gate['evidence'];e=next(x for x in board['evidence'] if x['id']==evidence_id);assert e['cardId']=='G0' and e['commit']==review['commit'] and e['kind']=='review';stop_reports.append({'id':e['id'],'actor':e['actor'],'commit':e['commit'],'kind':e['kind'],'boundary':e['boundary'],'result':e['result']})
assert arch['status']=='building' and arch['blocked'] and arch['blocked']['reason'].strip() and arch['blocked']['nextAction'].strip()
assert all(g.get('valueReview') is None for g in board['gates'] if g['id']!='G0')
review_doc=git(repo,'show',f'{canonical}:docs/sprint-reviews/S0-architecture-checkpoint.md').decode();assert all(word.lower() in review_doc.lower() for word in ['stop','unproven','collaboration','Cursor','multiplayer'])
protected=[]
for entry in json.loads(Path('/tmp/canvas-cid007-v-checkpoint97-5i1ch9iq/source-comparison.json').read_text()):
 path=entry['path'];blob=git(repo,'rev-parse',f'{canonical}:{path}').decode().strip();assert blob==entry['gitBlob'],path;protected.append({'path':path,'gitBlob':blob,'priorGitBlob':entry['gitBlob'],'identical':True})
changed=git(repo,'diff','--name-only',prior,canonical).decode().splitlines();unexpected=[p for p in changed if p.startswith(('apps/','scripts/','tests/','.github/','packages/','services/')) or p in ['package.json','package-lock.json','.nvmrc','AGENTS.md']];assert unexpected==[],unexpected
normalized=io.BytesIO()
with tarfile.open(fileobj=normalized,mode='w',format=tarfile.PAX_FORMAT) as tar:
 for name,body in sorted(files.items()):
  item=tarfile.TarInfo(name);item.size=len(body);item.uid=0;item.gid=0;item.uname='';item.gname='';item.mtime=0;item.mode=0o644;tar.addfile(item,io.BytesIO(body))
normal=normalized.getvalue();assert 'sha256:'+sha(normal)==version['archive_storage']['content_hash'];assert len(normal)==version['archive_storage']['size_bytes'];assert len(files)==version['archive_storage']['file_count']==9
initial=json.loads((root/'initial-rejection.json').read_text());assert initial['nativeResult']['error_code']=='INVALID_ARGUMENT';assert initial['canonicalCommit']==canonical and initial['sourceCommit']==site_commit and initial['archiveSha256']==package['archiveSha256']
stop_summary={'gate':{'id':gate['id'],'status':gate['status'],'blocked':gate.get('blocked'),'valueReview':review},'ARCH02':{'id':arch['id'],'status':arch['status'],'blocked':arch['blocked']},'reports':list({x['id']:x for x in stop_reports}.values()),'reviewDoc':{'path':'docs/sprint-reviews/S0-architecture-checkpoint.md','sha256':sha(review_doc.encode()),'bytes':len(review_doc.encode())}}
(root/'stop-record-summary.json').write_text(json.dumps(stop_summary,indent=2)+'\n');(root/'payload-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');(root/'source-comparison.json').write_text(json.dumps(protected,indent=2)+'\n')
result={'result':'passed','verifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'canonicalCommit':canonical,'siteSourceCommit':site_commit,'nativeVersion':3,'nativeActiveOwnerPrivate':True,'url':site['current_live_url'],'boardRevision':99,'done':8,'cards':54,'bugs':66,'productBuilds':0,'passedGates':0,'G0Decision':'stop','threeAnswers':{q:review['answers'][q]['verdict'] for q in review['answers']},'reviewedRevision':review['commit'],'ARCH02Blocked':True,'onlyStaticChanges':changes,'unchangedProtectedInputs':len(protected),'boardSha256':sha(files['dist/board.json']),'moduleMapSha256':sha(files['dist/modules.json']),'snapshotSha256':sha(files['dist/snapshot.json']),'gzipSha256':sha(compressed),'decodedTarSha256':sha(decoded),'normalizedTarSha256':sha(normal),'nativeArchiveContentHash':version['archive_storage']['content_hash'],'archiveBytes':len(normal),'fileCount':len(files),'initialParameterRejectionPreserved':True,'gitCommands':len(commands),'gitFailures':sum(c['exitCode']!=0 for c in commands),'limits':['Read-only metadata/source/payload preservation and verification only; no product implementation or IDE operations.','Prior UI/browser qualification reused through unchanged source; no browser reruns, owner page, HTTP body or native archive download.','No mutation, publication, remote push, audience change or auth bypass by V.','The recorded sprint decision is STOP; verification of its publication does not approve product value or resume affected builds.']}
(root/'verification-result.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
