import pathlib,subprocess,json,hashlib,datetime,os,collections
r=pathlib.Path('/tmp/canvas-arch02-composition-f9866e9');repo=pathlib.Path('/workspace/canvas-ide-integration')
C='f9866e9b40188a6a9fc54d24749502afd60bbd9a';B='3aacd7c9f4d65d0cb23871e427033fc16919e762';I='022223463d4e32fa557f9b47af9ecef1720b2d32';M='9918f9358ed89dafedf2222c6473dd1d81c256c1'
sha=lambda b:hashlib.sha256(b).hexdigest()
def git(*args):return subprocess.check_output(['git',*args],cwd=repo)
def tree(ref):
 out={}
 for row in git('ls-tree','-r','-z','--full-tree',ref).split(b'\0'):
  if not row:continue
  h,p=row.split(b'\t',1);m,k,o=h.decode().split();out[p.decode()]={'mode':m,'type':k,'gitBlob':o}
 return out
before={'head':git('rev-parse','HEAD').decode().strip(),'status':git('status','--porcelain=v1').decode()};assert before=={'head':C,'status':''},before
refs={v:tree(v) for v in [C,B,I,M]};t=refs[C];comparisons=[]
adapter=lambda p:p.startswith(('apps/theia/','packages/theia-source/','proofs/source-collaboration/adapter/'))
authority=lambda p:p.startswith(('services/source/','packages/source-runtime/'))
gateway=lambda p:p.startswith(('proofs/source-collaboration/gateway/','proofs/workspace-routing/','scripts/proofs/')) or p=='proofs/source-collaboration/README.md'
contracts=lambda p:p.startswith(('packages/contracts/','proofs/contracts/patch-v2/')) or p=='docs/patch-protocol-v2.md'
protected=lambda p:authority(p) or gateway(p) or contracts(p)
def compare(name,base,pred):
 paths=sorted(p for p in set(t)|set(refs[base]) if pred(p));bad=[p for p in paths if t.get(p)!=refs[base].get(p)]
 x={'group':name,'baseline':base,'count':len(paths),'mismatches':bad,'paths':[{'path':p,**t[p]} for p in paths if p in t]};comparisons.append(x);assert not bad,(name,bad)
compare('adapter, native patch generator/manifest, Theia app and adapter proof programs/evidence',I,adapter)
compare('source authority and shared source runtime unchanged',B,authority)
compare('gateway, routing and orchestration unchanged',B,gateway)
compare('accepted contracts and patch proofs unchanged',B,contracts)
compare('remaining delivery/value/tracker/docs/evidence/config paths',M,lambda p:not adapter(p) and not protected(p) and p!='package.json')
# Exhaustive category membership is unique except mutually declared unchanged groups; package root is intentional composition.
allpaths=set().union(*(set(v) for v in refs.values()));cat={}
for p in sorted(allpaths):
 if adapter(p):g='adapter022'
 elif authority(p):g='authority3aac'
 elif gateway(p):g='gateway3aac'
 elif contracts(p):g='contracts3aac'
 elif p=='package.json':g='rootScriptUnion'
 else:g='main9918'
 cat[p]=g
# Read all candidate immutable blob bytes once, retaining only safe digests and declared small source excerpts.
oids=list(dict.fromkeys(x['gitBlob'] for x in t.values()));q=subprocess.run(['git','cat-file','--batch'],cwd=repo,input=('\n'.join(oids)+'\n').encode(),capture_output=True);assert q.returncode==0 and not q.stderr
blobs={};pos=0
for oid in oids:
 e=q.stdout.index(b'\n',pos);h=q.stdout[pos:e].decode().split();assert h[0]==oid and h[1]=='blob';n=int(h[2]);pos=e+1;blobs[oid]=q.stdout[pos:pos+n];pos+=n;assert q.stdout[pos:pos+1]==b'\n';pos+=1
assert pos==len(q.stdout)
records=[]
for p,x in sorted(t.items()):
 assert x['type']=='blob',(p,x)
 b=blobs[x['gitBlob']];f=repo/p
 if x['mode']=='120000':w=os.readlink(f).encode()
 else:assert x['mode'] in ['100644','100755'],(p,x);w=f.read_bytes()
 assert w==b,(p,sha(w),sha(b))
 records.append({'path':p,**x,'bytes':len(b),'sha256':sha(b),'worktreeBytesMatch':True,'category':cat[p]})
(r/'git-path-manifest.json').write_text(json.dumps({'candidate':C,'count':len(records),'files':records},indent=2)+'\n')
def obj(ref,p):return json.loads(git('show',ref+':'+p))
pb,pm,pc=[obj(x,'package.json') for x in [B,M,C]]
sourceAliases={k:v for k,v in pb['scripts'].items() if k not in pm['scripts']};trackerAliases={k:v for k,v in pm['scripts'].items() if k not in pb['scripts']}
assert set(sourceAliases)=={'check:source-components','check:source-native','proof:source:build','proof:source:start','proof:source:status','proof:source:logs','proof:source:stop'}
assert set(trackerAliases)=={'build:delivery-site','progress:generate'}
expected=json.loads(json.dumps(pm));expected['scripts'].update(sourceAliases);assert pc==expected
assert all(pc['scripts'][k]==v for k,v in pb['scripts'].items());assert {k:v for k,v in pb.items() if k!='scripts'}=={k:v for k,v in pc.items() if k!='scripts'}
packagePaths=[p for p in t if pathlib.PurePosixPath(p).name in ['package.json','package-lock.json','.npmrc','.nvmrc'] and '/evidence/' not in p]
packages=[]
for p in sorted(packagePaths):
 if p=='package.json':classification='exact main9918 package plus unchanged seven3aac source-proof aliases'
 else:assert t[p]==refs[B].get(p),(p,'unexpected dependency/config change');classification='byte-identical prior reviewed3aac'
 packages.append({'path':p,'sha256':sha(blobs[t[p]['gitBlob']]),'gitBlob':t[p]['gitBlob'],'classification':classification})
board=obj(C,'delivery/board.json');assert t['delivery/board.json']==refs[M]['delivery/board.json']
artifacts={};registrations=0
for ev in board['evidence']:
 for a in ev.get('artifacts',[]):
  p=a['path'];assert p in t and t[p]['mode']=='100644' and t[p]['type']=='blob',(p,t.get(p));assert not pathlib.PurePosixPath(p).is_absolute() and '..' not in pathlib.PurePosixPath(p).parts
  assert p not in artifacts or artifacts[p]==a['sha256'];artifacts[p]=a['sha256'];registrations+=1
artifactRows=[]
for p,h in sorted(artifacts.items()):
 b=blobs[t[p]['gitBlob']];assert sha(b)==h,(p,sha(b),h);assert sha((repo/p).read_bytes())==h;artifactRows.append({'path':p,'sha256':h,'gitBlob':t[p]['gitBlob']})
(r/'registered-artifact-checks.json').write_text(json.dumps({'records':len(board['evidence']),'registrations':registrations,'uniqueArtifacts':len(artifacts),'allExactGitAndWorktree':True,'files':artifactRows},indent=2)+'\n')
changed=[p for p in sorted(set(t)|set(refs[B])) if t.get(p)!=refs[B].get(p)];repair=[p for p in changed if adapter(p)];assert len(repair)==11
assert repair==git('diff','--name-only','532e91a33765b71cfa5955fb3b8dc8029b441afc',I).decode().splitlines()
changes=[{'path':p,'category':cat[p],'before':refs[B].get(p),'after':t.get(p)} for p in changed]
(r/'declared-changes.json').write_text(json.dumps({'baseline':B,'candidate':C,'count':len(changes),'changes':changes},indent=2)+'\n')
patch=obj(C,'packages/theia-source/patches/manifest.json');priorPatch=obj(B,'packages/theia-source/patches/manifest.json')
# Verify whole native manifest byte-identical022; show only previously reviewed deltas relative to3aac.
assert t['packages/theia-source/patches/manifest.json']==refs[I]['packages/theia-source/patches/manifest.json']
(r/'root-package-composition.json').write_text(json.dumps({'sourceAliases':sourceAliases,'trackerAliases':trackerAliases,'dependenciesEnginesOrdinaryChecksUnchanged':True,'candidate':pc,'dependencyAndRuntimeConfig':packages},indent=2)+'\n')
# Existing immutable V seals remain available/hash-bound; do not attribute old executions to integrated commit.
prior=[('/tmp/canvas-arch02-composition-3aacd7c/review.json','34eedd65db26d72801ce7ff91397979e30af321d85f05c7e88525f084903b0bf'),('/tmp/canvas-bug064-after-0222234-independent-review/review.json','f760db932c35b31247df9e4ff82d540a031574d6ecd71ba783b5fe336523712e'),('/tmp/canvas-bug061-q-probes-022-independent-review/review.json','3f5dbaa8f80f4e611d7795338bf840fc4c0d7b13194410c48a264ff855ff3136'),('/tmp/canvas-v-independent-r01-review-20261128/review.json','5595ae3d356ea134573b40a4b9edadc1f6e257ad9b5d0b78c1f965fccd031fdb')]
seals=[]
for p,h in prior:actual=sha(pathlib.Path(p).read_bytes());assert actual==h;seals.append({'path':p,'sha256':actual})
gates=[{k:g.get(k) for k in ['id','status','valueReview']} for g in board['gates']]
assert all(g['valueReview'] is None for g in gates)
after={'head':git('rev-parse','HEAD').decode().strip(),'status':git('status','--porcelain=v1').decode()};assert before==after
result={'candidate':C,'priorIntegrated':B,'approvedAdapter':I,'reviewedTrackerValueMain':M,'cleanBeforeAfter':before,'comparisons':comparisons,'partitionCounts':dict(collections.Counter(cat[p] for p in t)),'totalGitPaths':len(t),'allWorktreeBytesMatchGit':True,'changedPaths':len(changed),'repairChangedPaths':repair,'unexpectedDifferences':[],'dependencyAndRuntimeConfigCount':len(packages),'rootPackageComposition':{'sourceAliases':sourceAliases,'trackerAliases':trackerAliases,'allOtherFieldsUnchanged':True},'registeredEvidence':{'records':len(board['evidence']),'registrations':registrations,'uniqueArtifacts':len(artifacts),'allExactGitAndWorktree':True},'board':{'revision':board['revision'],'releaseState':board['metadata']['releaseState'],'verifiedProductBuilds':board['metadata']['verifiedProductBuilds'],'cards':[{k:c.get(k) for k in ['id','status','gateStatus','verification']} for c in board['cards'] if c['id'] in ['ARCH-02','ARCH-03','ARCH-04']],'bugs':[{k:b.get(k) for k in ['id','status','severity']} for b in board['bugs'] if b['id'] in ['BUG-061','BUG-064']],'gates':gates},'priorSeals':seals,'componentSuitesRerun':False,'runtimeAcceptance':False}
(r/'composition.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({k:result[k] for k in ['candidate','totalGitPaths','partitionCounts','changedPaths','repairChangedPaths','unexpectedDifferences','dependencyAndRuntimeConfigCount','rootPackageComposition','registeredEvidence','board','componentSuitesRerun','runtimeAcceptance']},indent=2))
