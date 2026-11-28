from pathlib import Path
import subprocess, tarfile, io, gzip, json, hashlib, datetime
root=Path('/tmp/canvas-cid007-v-hosted-ic0zx_i2');commands=[]
site_repo='/workspace/sites/canvas-terminal-progress';canonical_repo='/workspace/canvas-ide'
site_commit='1aecfbfcba4a6fd6930b1b292e71fcc24cef0ab2';canonical_commit='9918f9358ed89dafedf2222c6473dd1d81c256c1'
archive_path=Path('/tmp/canvas-tracker-site-1aecfbf.tar.gz');native=json.loads((root/'native-observations.json').read_text());version=next(x['data'] for x in native['operations'] if x['operation']=='get_site_version');site=next(x['data'] for x in native['operations'] if x['operation']=='get_site')
def sha(b):return hashlib.sha256(b).hexdigest()
def git(repo,*args):
 argv=['git',*args];r=subprocess.run(argv,cwd=repo,capture_output=True);i=len(commands)
 (root/f'git-{i:03d}.stdout').write_bytes(r.stdout);(root/f'git-{i:03d}.stderr').write_bytes(r.stderr)
 commands.append({'argv':argv,'cwd':repo,'exitCode':r.returncode if r.returncode>=0 else None,'signal':None if r.returncode>=0 else -r.returncode,'stdout':f'git-{i:03d}.stdout','stderr':f'git-{i:03d}.stderr','truncated':False})
 if r.returncode:raise RuntimeError(f'{argv} failed with {r.returncode}')
 return r.stdout
compressed=archive_path.read_bytes();raw=gzip.decompress(compressed)
expected_files=['.openai/hosting.json','dist/.nojekyll','dist/app.js','dist/board.json','dist/index.html','dist/modules.js','dist/modules.json','dist/snapshot.json','dist/styles.css']
with tarfile.open(fileobj=io.BytesIO(raw),mode='r:') as tar:
 members=tar.getmembers();files={item.name:tar.extractfile(item).read() for item in members if item.isfile()}
 assert sorted(files)==expected_files
 assert all(item.isfile() or item.isdir() for item in members)
 assert len(files)==version['archive_storage']['file_count']==9
 git_paths=git(site_repo,'ls-tree','-r','--name-only',site_commit).decode().splitlines()
 assert set(expected_files).issubset(git_paths)
 assert set(git_paths)-set(expected_files)=={'README.md','publication-inputs.json'}
 for extra in ['README.md','publication-inputs.json']:
  body=git(site_repo,'show',f'{site_commit}:{extra}');(root/('site-'+extra)).write_bytes(body)
 for name,content in files.items():assert git(site_repo,'show',f'{site_commit}:{name}')==content,name
manifest=[]
for name,content in sorted(files.items()):manifest.append({'path':name,'sha256':sha(content),'bytes':len(content),'siteCommit':site_commit,'siteGitPayloadIdentical':True})
for name in ['app.js','styles.css','modules.js']:
 assert files['dist/'+name]==git(canonical_repo,'show',f'{canonical_commit}:apps/delivery/{name}'),name
for name in ['board.json','modules.json']:
 assert files['dist/'+name]==git(canonical_repo,'show',f'{canonical_commit}:delivery/{name}'),name
html=git(canonical_repo,'show',f'{canonical_commit}:apps/delivery/index.html').decode()
for name,before,after in [('board','api/board','./board.json'),('modules','api/modules','./modules.json'),('attribution','','./snapshot.json')]:
 target=f'<meta name="delivery-{name}-url" content="{before}" />';assert html.count(target)==1;html=html.replace(target,f'<meta name="delivery-{name}-url" content="{after}" />')
assert files['dist/index.html']==html.encode()
assert files['dist/.nojekyll']==b''
assert files['.openai/hosting.json']==git(canonical_repo,'show',f'{canonical_commit}:hosting/tracker/.openai/hosting.json')
snapshot=json.loads(files['dist/snapshot.json']);board=json.loads(files['dist/board.json'])
assert snapshot=={'schemaVersion':1,'repository':'raagulmanoharan/CanvasTerminal','sourceCommit':canonical_commit,'sourceDirty':False,'boardRevision':92,'boardSha256':sha(files['dist/board.json']),'modulesSha256':sha(files['dist/modules.json'])}
assert board['revision']==92
assert version['source']['commit_sha']==site_commit
assert version['version_number']==1
assert site['status']=='active' and site['current_live_url']=='https://canvas-terminal-progress-raagul.raagulmanoharan.chatgpt.site'
assert site['current_user_role']=='owner'
assert site['access_policy']=={'access_mode':'custom','ownerCount':1,'allowedUserCount':1,'nonOwnerUserCount':0,'allowedEditorCount':0,'allowedGroupCount':0,'externalVisitorCount':0}
# Conventional canonical tar normalization: same exact nine payloads, sorted regular files,
# no directory entries, PAX format, uid/gid0, blank owner/group, mtime0, mode0644.
normalized=io.BytesIO()
with tarfile.open(fileobj=normalized,mode='w',format=tarfile.PAX_FORMAT) as tar:
 for name,content in sorted(files.items()):
  item=tarfile.TarInfo(name);item.size=len(content);item.uid=0;item.gid=0;item.uname='';item.gname='';item.mtime=0;item.mode=0o644
  tar.addfile(item,io.BytesIO(content))
canonical_tar=normalized.getvalue();(root/'independent-canonical-payload.tar').write_bytes(canonical_tar)
assert len(canonical_tar)==version['archive_storage']['size_bytes']==942080
assert 'sha256:'+sha(canonical_tar)==version['archive_storage']['content_hash']
(root/'payload-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');(root/'command-results.json').write_text(json.dumps(commands,indent=2)+'\n')
result={'result':'passed','observedUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'canonicalCommit':canonical_commit,'siteSourceCommit':site_commit,'url':site['current_live_url'],'versionNumber':1,'archiveInput':str(archive_path),'gzipSha256':sha(compressed),'decodedGitTarSha256':sha(raw),'decodedGitTarBytes':len(raw),'normalizedTarSha256':sha(canonical_tar),'nativeStorageContentHash':version['archive_storage']['content_hash'],'nativeStorageSizeBytes':version['archive_storage']['size_bytes'],'nativeStorageFileCount':version['archive_storage']['file_count'],'allNinePayloadsMatchSiteGit':True,'allEightStaticFilesMatchCanonicalBuild':True,'normalization':'PAX format; nine sorted regular files; no directory entries; uid/gid0; empty user/group; mtime0; mode0644','hashComparison':'Full SHA-256 equality to native version storage metadata; no assumptions from partial digest or file count alone','snapshot':snapshot,'gitCommands':len(commands),'gitFailures':sum(item['exitCode']!=0 for item in commands),'boundaries':['Independent V read-only native Site/version metadata and local Git/archive inspection only','Stored-content commitment exactly matches independently reconstructed canonical tar payload','No direct stored-payload download, owner browser visit, served HTTP body check, access bypass, remote mutation, publish, server or provider call']}
(root/'provenance-result.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result,indent=2))
