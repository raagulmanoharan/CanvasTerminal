import pathlib,json,hashlib,re,difflib,subprocess,shutil
r=pathlib.Path('/tmp/canvas-arch02-r01-f9866e9-independent-preparation-review');b=pathlib.Path('/tmp/canvas-arch02-R01-f9866e9-preparation');repo=pathlib.Path('/workspace/canvas-ide-integration');C='f9866e9b40188a6a9fc54d24749502afd60bbd9a';sha=lambda x:hashlib.sha256(x).hexdigest()
def git(*a):return subprocess.check_output(['git',*a],cwd=repo)
assert git('rev-parse','HEAD').decode().strip()==C and git('status','--porcelain')==b''
assert sha((b/'report.json').read_bytes())=='ffd1036fae7ad77790232d4fa9468ba68e676cb6f23ee0fcffa6e849e288a0e0';assert sha((b/'manifest.json').read_bytes())=='f225d17e49f64ec7447cf93e2a42a31254ba8f3ac66a0915fb855e66c6479eb6'
m=json.loads((b/'manifest.json').read_text());assert len(m['files'])==10
for x in m['files']:
 data=(b/x['path']).read_bytes();assert len(data)==x['bytes'] and sha(data)==x['sha256']
original=pathlib.Path('/tmp/canvas-arch02-independent-R01.mjs').read_bytes();candidate=pathlib.Path('/tmp/canvas-arch02-independent-R01-f9866e9.mjs').read_bytes();assert sha(original)=='851be762f26a653cf20ea43cf1a05e01ebad16749ff2a8cb48f62e3a81edeee3';assert sha(candidate)=='cf98a01f569100fa5b309aa02028df7ebc588c16593291f4470685d6c59e6914';assert original==(b/'original-runner.mjs').read_bytes() and candidate==(b/'successor-runner.mjs').read_bytes()
sourcePins=json.loads(re.search(rb'const sourceInterfacePins=(\{.*?\});',candidate,re.S).group(1));oldPins=json.loads(re.search(rb'const sourceInterfacePins=(\{.*?\});',original,re.S).group(1));assert set(sourcePins)==set(oldPins)=={'packages/theia-source/src/browser/frontend-module.js','packages/theia-source/src/browser/proof-controls.js','packages/theia-source/src/browser/bulk.js'}
changes=[]
for p in ['packages/theia-source/src/browser/frontend-module.js','packages/theia-source/src/browser/bulk.js']:
 h=sha(git('show',C+':'+p));assert sourcePins[p]==h and sha((repo/p).read_bytes())==h;changes.append((json.dumps(p)+': '+json.dumps(oldPins[p]),json.dumps(p)+': '+json.dumps(h)))
p='packages/theia-source/src/browser/proof-controls.js';assert sourcePins[p]==oldPins[p]==sha(git('show',C+':'+p))
changes.extend([("report.sourceInterface={commit:'532e91a33765b71cfa5955fb3b8dc8029b441afc'","report.sourceInterface={commit:'"+C+"'"),('node /tmp/canvas-arch02-independent-R01.mjs --execute','node /tmp/canvas-arch02-independent-R01-f9866e9.mjs --execute')]);expected=original.decode()
for old,new in changes:assert expected.count(old)==1;expected=expected.replace(old,new,1)
assert candidate==expected.encode();reverse=candidate.decode()
for old,new in reversed(changes):assert reverse.count(new)==1;reverse=reverse.replace(new,old,1)
assert reverse.encode()==original
patch=''.join(difflib.unified_diff(original.decode().splitlines(keepends=True),candidate.decode().splitlines(keepends=True),fromfile='/tmp/canvas-arch02-independent-R01.mjs',tofile='/tmp/canvas-arch02-independent-R01-f9866e9.mjs'));assert patch==(b/'exact-diff.patch').read_text()
proof=json.loads((b/'binding-proof.json').read_text());assert proof['testedCandidatePreparedFor']==C and proof['sourcePins']==sourcePins and proof['diffSha256']==sha(patch.encode());assert proof['successor']['sha256']==sha(candidate) and proof['original']['sha256']==sha(original)
core=pathlib.Path('/tmp/canvas-arch02-independent-BUG060.mjs').read_bytes();assert sha(core)=='e0d87d4e1019f82df992cc56b29c789c349b579250957974f6200a1909ae389c';assert sha(pathlib.Path('/tmp/canvas-arch02-3aacd7c-r01-q-evidence/dossier.json').read_bytes())=='4605cfc18f3309f3e640dc81158257283d7ca6ca83e30628f2aec9b689c0a3d4'
for p,h in [('/tmp/canvas-arch02-composition-f9866e9/review.json','b7f1684e4959dc463e422c4999ff13b29de4e4945efcbd7cc07ad5d9e80854bf'),('/tmp/canvas-arch02-build-f9866e9-independent-review/review.json','71d44c93090899ebe51d055315670167069730fb409b0b77d02746247f9197d0')]:assert sha(pathlib.Path(p).read_bytes())==h
build=json.loads(pathlib.Path(proof['buildMetadataReadOnly']['path']).read_text());assert sha(pathlib.Path(proof['buildMetadataReadOnly']['path']).read_bytes())==proof['buildMetadataReadOnly']['sha256'];assert build['manifest']['commit']==C and build['manifest']['contextSha256']==proof['buildMetadataReadOnly']['contextSha256'] and build['images']==proof['buildMetadataReadOnly']['images'] and len(build['manifest']['files'])==228
commands=json.loads((b/'commands.json').read_text());print('QPREPARATIONCOMMANDS',json.dumps(commands,indent=2));inert=json.loads((b/'inert.stdout').read_text());assert inert['executionStatus']=='not_run' and inert['unchangedRequiredMatrix']=={'normal':17,'actualMutants':9,'externalScratch':2};assert not (b/'inert.stderr').read_bytes() and not (b/'syntax.stderr').read_bytes() and not (b/'syntax.stdout').read_bytes()
# No execute/inert/syntax invocation by V. Q actual preparation command receipts preserved.
shutil.copytree(b,r/'Q-preparation-copy');checks={'candidate':C,'originalRunnerSha256':sha(original),'successorSha256':sha(candidate),'sourcePins':sourcePins,'exactUniqueLiteralChanges':4,'allOtherBytesUnchangedForwardAndReverse':True,'diffSha256':sha(patch.encode()),'QPreparationFilesVerified':10,'coreRunnerAndUnsafeDossierUnchanged':True,'currentSourceClean':True,'contextSha256':build['manifest']['contextSha256'],'images':build['images'],'QInertExecutionStatus':inert['executionStatus'],'executedByV':False,'runtimeAuthorizedByThisReview':False}
(r/'binding-checks.json').write_text(json.dumps(checks,indent=2)+'\n');print(json.dumps(checks,indent=2))
