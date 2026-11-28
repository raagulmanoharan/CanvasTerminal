import pathlib,subprocess,json,hashlib
r=pathlib.Path('/tmp/canvas-r01-gate-review-532e91a');repo=pathlib.Path('/workspace/canvas-ide-theia-collaboration');commit='532e91a33765b71cfa5955fb3b8dc8029b441afc';base='2924eb7e68c5c903ff90c34e4528cb242c50655d';sha=lambda b:hashlib.sha256(b).hexdigest()
def git(rel,ref=commit):return subprocess.check_output(['git','show',ref+':'+rel],cwd=repo)
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True).strip()==commit;assert not subprocess.check_output(['git','status','--porcelain'],cwd=repo,text=True)
s=r/'snapshot';s.mkdir();(s/'package.json').write_text('{"type":"module"}\n');m=s/'node_modules';m.mkdir()
for p in pathlib.Path('/tmp/canvas-bug060-independent-f173f23/after/node_modules').iterdir():(m/p.name).symlink_to(p,target_is_directory=True)
files=['packages/theia-source/package.json','packages/theia-source/src/browser/frontend-module.js','packages/theia-source/src/browser/proof-controls.js','packages/theia-source/src/browser/bulk.js','packages/theia-source/src/common/positions.js','packages/theia-source/test/workspace-admission-gate.test.mjs','packages/theia-source/patches/manifest.json','proofs/source-collaboration/adapter/README.md','proofs/source-collaboration/adapter/evidence/R-01-batch-gate-author.json']
for rel in files:
 p=s/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(git(rel));assert p.read_bytes()==(repo/rel).read_bytes()
# Byte-identical prior composed single-file regression; its self-declared prior candidate label remains preserved and actual source hashes identify this new execution.
prior=pathlib.Path('/tmp/canvas-bug060-gate-review-2924eb7/snapshot/composed-public-gate.mjs');(s/'composed-public-gate.mjs').write_bytes(prior.read_bytes())
unchanged=['packages/theia-source/src/browser/bulk.js','packages/theia-source/src/common/positions.js','packages/theia-source/patches/generate.mjs','packages/theia-source/patches/manifest.json','packages/theia-source/test/public-workspace-version.test.mjs','packages/theia-source/test/public-workspace-eol.test.mjs','apps/theia/package-lock.json','proofs/source-collaboration/adapter/evidence/BUG-060-gate-author.json','proofs/source-collaboration/adapter/evidence/BUG-060-gate-tests.tap']
for rel in unchanged:assert git(rel)==git(rel,base)
# Only the one documented arm-validation test changes; the earlier fourteen named gate test bodies and assertions stay byte-identical.
old=git('packages/theia-source/test/workspace-admission-gate.test.mjs',base).decode();new=git('packages/theia-source/test/workspace-admission-gate.test.mjs').decode();cut=old.index("test('admission gate requires")
assert old[:cut]==new[:cut]
oldTail=old[cut:];newTail=new[cut:new.index("\ntest('whole-batch observation")]
expected=oldTail.replace("test('admission gate requires enabled instrumentation, explicit FileId and pause mode'", "test('admission gate requires enabled instrumentation, valid optional FileId and pause mode'").replace("[undefined, null, '', '  ', 7]","[null, '', '  ', 7]")
assert expected.rstrip()==newTail.rstrip()
manifest=json.loads(git('packages/theia-source/patches/manifest.json'));verified=[]
for x in manifest['files']:
 p=repo/'apps/theia/node_modules'/x['package']/x['path'];assert sha(p.read_bytes())==x['afterSha256'];verified.append({'path':str(p),'sha256':x['afterSha256']})
record={'candidate':commit,'base':base,'cleanAtSetup':True,'snapshotInputs':[{'path':str(s/rel),'sha256':sha(git(rel))} for rel in files],'unchangedPriorInputs':[{'path':rel,'sha256':sha(git(rel))} for rel in unchanged],'priorGateTests':'Fourteen test bodies unchanged; only final arm-validation title and undefined-FileId negative intentionally amended. Original15-case evidence unchanged.','priorComposedProbe':{'path':str(prior),'sha256':sha(prior.read_bytes()),'copy':str(s/'composed-public-gate.mjs'),'candidateLabelNote':'Probe keeps original2924 label as an unchanged input; actual source hashes and outer command/setup bind this run to532e91a.'},'installedNativePostimages':verified};(r/'setup.json').write_text(json.dumps(record,indent=2)+'\n');print(json.dumps({'candidate':commit,'unchangedPreviousGateCases':14,'intentionalOptionalFileIdAmendment':1,'patchPostimages':34}))
