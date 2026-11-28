import pathlib,subprocess,json,hashlib,shutil
r=pathlib.Path('/tmp/canvas-bug060-independent-f173f23');repo=pathlib.Path('/workspace/canvas-ide-theia-collaboration');commit='f173f2328ea0969596e01f6f37e7de1f411090cc';base='e1ba5975257f20c8b46b0a2e5b3602a1c457b08e';frozen=pathlib.Path('/tmp/canvas-bug058-independent/after/node_modules');sha=lambda b:hashlib.sha256(b).hexdigest()
def git(rel,ref=commit):return subprocess.check_output(['git','show',ref+':'+rel],cwd=repo)
manifest=json.loads(git('packages/theia-source/patches/manifest.json'));old=json.loads(git('packages/theia-source/patches/manifest.json',base));prior={(x['package'],x['path']):x for x in old['files']};unchanged=[];changed=[]
for x in manifest['files']:
 k=x['package'],x['path']
 if k in prior and x==prior[k]:unchanged.append(k);continue
 p=pathlib.Path('/tmp/canvas-source-audit')/x['package'].replace('@','').replace('/','-')/'package'/x['path'];data=p.read_bytes();assert sha(data)==x['beforeSha256'];out=data.decode()
 for c in x['replacements']:assert out.count(c['before'])==1;out=out.replace(c['before'],c['after'])
 assert sha(out.encode())==x['afterSha256'];changed.append((x,out))
assert len(unchanged)==30 and len(changed)==4
for mode in ['before','after']:
 dest=r/mode;dest.mkdir();(dest/'package.json').write_text('{"type":"module"}\n');modules=dest/'node_modules';modules.mkdir()
 for e in frozen.iterdir():
  if e.name=='@theia' and mode=='after':
   (modules/'@theia').mkdir()
   for c in e.iterdir():
    target=modules/'@theia'/c.name
    if c.name=='plugin-ext':shutil.copytree(c,target,symlinks=True)
    else:target.symlink_to(c,target_is_directory=True)
  else:(modules/e.name).symlink_to(e,target_is_directory=True)
 for rel in ['packages/theia-source/package.json','packages/theia-source/src/browser/bulk.js','packages/theia-source/src/common/positions.js','packages/theia-source/test/public-workspace-version.test.mjs','packages/theia-source/test/public-workspace-eol.test.mjs']:
  p=dest/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(git(rel))
 if mode=='after':
  for x,out in changed:(modules/x['package']/x['path']).write_text(out)
 for x in manifest['files']:
  if mode=='after':assert sha((modules/x['package']/x['path']).read_bytes())==x['afterSha256']
assert git('packages/theia-source/src/browser/bulk.js')==git('packages/theia-source/src/browser/bulk.js',base)
for rel in ['packages/theia-source/patches/generate.mjs','packages/theia-source/patches/manifest.json','proofs/source-collaboration/adapter/README.md','proofs/source-collaboration/adapter/evidence/BUG-060-mapping-author.json','apps/theia/package-lock.json']:
 p=r/'source'/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(git(rel))
report={'commit':commit,'baseline':base,'dependencies':'Private exact published/patched source copies; existing installed external dependencies read-only. No shared installation changes.','unchangedPatches':len(unchanged),'reconstructedChanged':[{'package':x['package'],'path':x['path'],'beforeSha256':x['beforeSha256'],'afterSha256':x['afterSha256']} for x,out in changed],'allPostimagesVerified':len(manifest['files']),'bulkUnchanged':sha(git('packages/theia-source/src/browser/bulk.js')),'testSha256':sha(git('packages/theia-source/test/public-workspace-version.test.mjs')),'unchangedIndependentProbe':sha(pathlib.Path('/tmp/canvas-workspace-version-review/version-probe-v2.mjs').read_bytes())};(r/'setup.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
