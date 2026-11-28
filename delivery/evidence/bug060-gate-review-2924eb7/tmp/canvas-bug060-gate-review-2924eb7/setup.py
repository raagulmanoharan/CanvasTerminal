import pathlib,json,subprocess,hashlib
r=pathlib.Path('/tmp/canvas-bug060-gate-review-2924eb7');repo=pathlib.Path('/workspace/canvas-ide-theia-collaboration');commit='2924eb7e68c5c903ff90c34e4528cb242c50655d';base='f173f2328ea0969596e01f6f37e7de1f411090cc';sha=lambda b:hashlib.sha256(b).hexdigest()
def git(rel,ref=commit):return subprocess.check_output(['git','show',ref+':'+rel],cwd=repo)
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True).strip()==commit;assert not subprocess.check_output(['git','status','--porcelain'],cwd=repo,text=True)
s=r/'snapshot';s.mkdir();(s/'package.json').write_text('{"type":"module"}\n');modules=s/'node_modules';modules.mkdir()
for e in pathlib.Path('/tmp/canvas-bug060-independent-f173f23/after/node_modules').iterdir():(modules/e.name).symlink_to(e,target_is_directory=True)
files=['packages/theia-source/package.json','packages/theia-source/src/browser/frontend-module.js','packages/theia-source/src/browser/proof-controls.js','packages/theia-source/src/browser/bulk.js','packages/theia-source/src/common/positions.js','packages/theia-source/test/workspace-admission-gate.test.mjs','packages/theia-source/patches/manifest.json','proofs/source-collaboration/adapter/README.md','proofs/source-collaboration/adapter/evidence/BUG-060-gate-author.json']
for rel in files:
 p=s/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(git(rel));assert (repo/rel).read_bytes()==p.read_bytes()
unchanged=['packages/theia-source/src/browser/bulk.js','packages/theia-source/src/common/positions.js','packages/theia-source/patches/generate.mjs','packages/theia-source/patches/manifest.json','packages/theia-source/test/public-workspace-version.test.mjs','packages/theia-source/test/public-workspace-eol.test.mjs','apps/theia/package-lock.json']
for rel in unchanged:assert git(rel)==git(rel,base)
manifest=json.loads(git('packages/theia-source/patches/manifest.json'));installed=repo/'apps/theia/node_modules';verified=[]
for x in manifest['files']:
 p=installed/x['package']/x['path'];assert sha(p.read_bytes())==x['afterSha256'];verified.append({'path':str(p),'sha256':x['afterSha256']})
record={'candidate':commit,'mappingBase':base,'cleanAtSetup':True,'files':[{'path':str(s/rel),'sha256':sha(git(rel))} for rel in files],'unchangedInputsFromReviewedMapping':[{'path':rel,'sha256':sha(git(rel))} for rel in unchanged],'installedNativePostimages':verified,'boundary':'Private snapshot and previously reviewed native dependency copies. Actual source installation read-only; no browser/HTTP/SQL/container operations.'};(r/'setup.json').write_text(json.dumps(record,indent=2)+'\n');print(json.dumps({'candidate':commit,'snapshotFiles':len(files),'unchangedMappingInputs':len(unchanged),'nativePostimages':len(verified)}))
