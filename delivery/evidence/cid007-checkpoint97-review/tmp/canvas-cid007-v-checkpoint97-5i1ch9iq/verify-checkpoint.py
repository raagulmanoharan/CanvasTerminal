from pathlib import Path
import subprocess,tarfile,io,gzip,json,hashlib,datetime
root=Path('/tmp/canvas-cid007-v-checkpoint97-5i1ch9iq');commands=[]
canonical='43a5727e98758dcfde6fdb03fce3f2b6d6bbcaf5';site_commit='96899136fd2b3a4b63826c2d2f9b169683b2355c';prior_canonical='9918f9358ed89dafedf2222c6473dd1d81c256c1';prior_site='1aecfbfcba4a6fd6930b1b292e71fcc24cef0ab2';repo='/workspace/canvas-ide';site_repo='/workspace/sites/canvas-terminal-progress'
sha=lambda b:hashlib.sha256(b).hexdigest()
def git(cwd,*args):
 argv=['git',*args];r=subprocess.run(argv,cwd=cwd,capture_output=True);i=len(commands);(root/f'git-{i:03d}.stdout').write_bytes(r.stdout);(root/f'git-{i:03d}.stderr').write_bytes(r.stderr);commands.append({'argv':argv,'cwd':cwd,'exitCode':r.returncode if r.returncode>=0 else None,'signal':None if r.returncode>=0 else -r.returncode,'stdout':f'git-{i:03d}.stdout','stderr':f'git-{i:03d}.stderr','truncated':False});(root/'command-results.json').write_text(json.dumps(commands,indent=2)+'\n')
 if r.returncode:raise RuntimeError(f'{argv} failed{r.returncode}')
 return r.stdout
publication=json.loads((root/'publication.json').read_text());package=json.loads((root/'package.json').read_text());push=json.loads((root/'source-push.json').read_text());native=json.loads((root/'native-observations.json').read_text());version=next(x['data'] for x in native['operations'] if x['operation']=='get_site_version');site=next(x['data'] for x in native['operations'] if x['operation']=='get_site')
assert publication['canonicalCommit']==package['canonicalCommit']==canonical
assert publication['sourceCommit']==package['sourceCommit']==push['commit_sha']==push['remoteCommit']==site_commit
assert push['exitCode']==push['remoteVerificationExitCode']==0
assert publication['nativeResult']['status']=='succeeded' and publication['nativeResult']['failure_message'] is None
assert publication['nativeResult']['id']==version['deployment_id']
assert publication['nativeResult']['version_id']==version['id'] and version['version_number']==2
assert version['source']['commit_sha']==site_commit
assert site['status']=='active' and site['latest_version_number']==2 and site['current_live_url']==publication['nativeResult']['url']=='https://canvas-terminal-progress-raagul.raagulmanoharan.chatgpt.site'
assert site['current_user_role']=='owner' and site['access_policy']=={'access_mode':'custom','ownerCount':1,'allowedUserCount':1,'nonOwnerUserCount':0,'allowedEditorCount':0,'allowedGroupCount':0,'externalVisitorCount':0}
expected=['.openai/hosting.json','dist/.nojekyll','dist/app.js','dist/board.json','dist/index.html','dist/modules.js','dist/modules.json','dist/snapshot.json','dist/styles.css'];compressed=Path(package['archive']).read_bytes();assert sha(compressed)==package['archiveSha256'];assert len(compressed)==package['bytes'];decoded=gzip.decompress(compressed)
with tarfile.open(fileobj=io.BytesIO(decoded),mode='r:') as tar:
 members=tar.getmembers();assert all(m.isfile() or m.isdir() for m in members);files={m.name:tar.extractfile(m).read() for m in members if m.isfile()}
assert sorted(files)==expected==package['files']
payload_manifest=[]
for name,body in sorted(files.items()):
 assert git(site_repo,'show',f'{site_commit}:{name}')==body
 listed=next(x for x in package['payloads'] if x['path']==name);assert sha(body)==listed['sha256'] and len(body)==listed['bytes'];payload_manifest.append({'path':name,'bytes':len(body),'sha256':sha(body),'matchesSiteGit':True})
changes=git(site_repo,'diff','--name-only',prior_site,site_commit,'--','dist').decode().splitlines();assert changes==['dist/board.json','dist/snapshot.json']
assert git(site_repo,'show',f'{prior_site}:.openai/hosting.json')==files['.openai/hosting.json']
for name in ['app.js','styles.css','modules.js']:
 assert git(repo,'show',f'{canonical}:apps/delivery/{name}')==files['dist/'+name]
for name in ['board.json','modules.json']:
 assert git(repo,'show',f'{canonical}:delivery/{name}')==files['dist/'+name]
html=git(repo,'show',f'{canonical}:apps/delivery/index.html').decode()
for name,before,after in [('board','api/board','./board.json'),('modules','api/modules','./modules.json'),('attribution','','./snapshot.json')]:
 target=f'<meta name="delivery-{name}-url" content="{before}" />';assert html.count(target)==1;html=html.replace(target,f'<meta name="delivery-{name}-url" content="{after}" />')
assert files['dist/index.html']==html.encode() and files['dist/.nojekyll']==b''
assert files['.openai/hosting.json']==git(repo,'show',f'{canonical}:hosting/tracker/.openai/hosting.json')
board=json.loads(files['dist/board.json']);mapping=json.loads(files['dist/modules.json']);snapshot=json.loads(files['dist/snapshot.json'])
assert snapshot=={'schemaVersion':1,'repository':'raagulmanoharan/CanvasTerminal','sourceCommit':canonical,'sourceDirty':False,'boardRevision':97,'boardSha256':sha(files['dist/board.json']),'modulesSha256':sha(files['dist/modules.json'])}
assert board['revision']==97 and len(board['cards'])==54 and sum(c['status']=='done' for c in board['cards'])==8 and len(board['bugs'])==65
assert all(g.get('valueReview') is None for g in board['gates']) and len(board['gates'])==10
assert not any(g['status']=='passed' for g in board['gates'])
assert next(c for c in board['cards'] if c['id']=='CID-007')['status']=='done'
native_bug=next(b for b in board['bugs'] if b['id']=='BUG-061');assert native_bug['status'] not in ['closed','duplicate'] and native_bug['severity']=='S1' and native_bug['fixCommit'] is None and native_bug['verification'] is None
assert next(c for c in board['cards'] if c['id']=='ARCH-02')['status']=='building'
assert next(g for g in board['gates'] if g['id']=='G0')['status']=='blocked'
protected=[]
old_manifest=json.loads(Path('/tmp/canvas-cid007-v-continuity-0287rgpv/source-manifest.json').read_text())
for entry in old_manifest:
 path=entry['path']
 if path in ['delivery/board.json','docs/PROGRESS.md','README.md','docs/delivery-tracker-publication.md']:continue
 blob=git(repo,'rev-parse',f'{canonical}:{path}').decode().strip();assert blob==entry['gitBlob'],path;protected.append({'path':path,'gitBlob':blob,'priorGitBlob':entry['gitBlob'],'identical':True})
canonical_changes=git(repo,'diff','--name-only',prior_canonical,canonical).decode().splitlines()
unexpected=[p for p in canonical_changes if p.startswith(('apps/','scripts/','tests/','.github/','packages/','services/')) or p in ['package.json','package-lock.json','.nvmrc','AGENTS.md']];assert unexpected==[],unexpected
normalized=io.BytesIO()
with tarfile.open(fileobj=normalized,mode='w',format=tarfile.PAX_FORMAT) as tar:
 for name,body in sorted(files.items()):
  item=tarfile.TarInfo(name);item.size=len(body);item.uid=0;item.gid=0;item.uname='';item.gname='';item.mtime=0;item.mode=0o644;tar.addfile(item,io.BytesIO(body))
normalized_bytes=normalized.getvalue();assert 'sha256:'+sha(normalized_bytes)==version['archive_storage']['content_hash'];assert len(normalized_bytes)==version['archive_storage']['size_bytes'];assert len(files)==version['archive_storage']['file_count']==9
(root/'independent-normalized-archive.tar').write_bytes(normalized_bytes)
for path in ['scripts/lib/delivery-policy.mjs','scripts/progress.mjs','apps/delivery/modules.js','delivery/board.json','delivery/modules.json','docs/PROGRESS.md','package.json']:
 body=git(repo,'show',f'{canonical}:{path}');target=root/'source'/path;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(body)
board_commit=git(repo,'log','-1','--format=%H',canonical,'--','delivery/board.json').decode().strip()
(root/'payload-manifest.json').write_text(json.dumps(payload_manifest,indent=2)+'\n');(root/'source-comparison.json').write_text(json.dumps(protected,indent=2)+'\n');(root/'canonical-changed-paths.json').write_text(json.dumps(canonical_changes,indent=2)+'\n')
result={'result':'passed','verifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'canonicalCommit':canonical,'siteSourceCommit':site_commit,'nativeVersionNumber':2,'nativeActiveOwnerPrivate':True,'url':site['current_live_url'],'boardRevision':97,'done':8,'cards':54,'bugs':65,'sprintValueReviews':0,'BUG061Status':native_bug['status'],'G0':'blocked','ARCH02':'building','boardSha256':sha(files['dist/board.json']),'modulesSha256':sha(files['dist/modules.json']),'snapshotSha256':sha(files['dist/snapshot.json']),'gzipSha256':sha(compressed),'decodedTarSha256':sha(decoded),'normalizedTarSha256':sha(normalized_bytes),'nativeStorageContentHash':version['archive_storage']['content_hash'],'archiveBytes':len(normalized_bytes),'fileCount':9,'onlyStaticChanges':changes,'unchangedProtectedInputs':len(protected),'lastBoardCommit':board_commit,'gitCommands':len(commands),'gitFailures':sum(c['exitCode']!=0 for c in commands),'publicationContract':'Prior reviewed Sites native successful-result plus URL contract; service-confirmed publication with exact source/payload stored-content metadata hash binding','limits':['No browser rerun, owner-browser visit, served HTTP body or direct stored archive download','No remote Git network operation or publication by V; push/remote success metadata independently inspected','Local browser checks retain prior actual203 results through unchanged991/43 source bytes; no humanUX/G0 claim']}
(root/'verification-result.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
