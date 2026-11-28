import pathlib,subprocess,json,hashlib,datetime,re,collections
r=pathlib.Path('/tmp/canvas-arch02-composition-3aacd7c');repo=pathlib.Path('/workspace/canvas-ide-integration');C='3aacd7c9f4d65d0cb23871e427033fc16919e762';B='8e6974217d9221b4913f21bf6ee43fb64746a36a';I='532e91a33765b71cfa5955fb3b8dc8029b441afc';K='50805979a8d4990c4ff0bb773a8018944769b3c3';M='32434dde9d0def97de7628ced14370a1e773eeb6';sha=lambda b:hashlib.sha256(b).hexdigest()
def git(*args):return subprocess.check_output(['git',*args],cwd=repo)
def tree(ref):
 result={}
 for line in git('ls-tree','-r','-z','--full-tree',ref).split(b'\0'):
  if not line:continue
  head,path=line.split(b'\t',1);mode,kind,oid=head.decode().split();result[path.decode()]={'mode':mode,'type':kind,'oid':oid}
 return result
assert git('rev-parse','HEAD').decode().strip()==C;assert git('status','--porcelain')==b''
trees={k:tree(k) for k in [C,B,I,K,M]};t=trees[C];comparisons=[]
def group(name,base,predicate):
 paths=sorted({p for p in t if predicate(p)}|{p for p in trees[base] if predicate(p)});bad=[p for p in paths if t.get(p)!=trees[base].get(p)]
 comparisons.append({'group':name,'base':base,'count':len(paths),'mismatches':bad,'paths':[{'path':p,**t[p]} for p in paths if p in t]});assert not bad,(name,bad)
adapter=lambda p:p.startswith(('apps/theia/','packages/theia-source/','proofs/source-collaboration/adapter/'))
group('all adapter, native patches, Theia app and adapter proof sources/evidence',I,adapter)
group('source authority and shared source runtime',B,lambda p:p.startswith(('services/source/','packages/source-runtime/')))
group('gateway and orchestration/build/routing code',B,lambda p:p.startswith(('proofs/source-collaboration/gateway/','proofs/workspace-routing/','scripts/proofs/')) or p=='proofs/source-collaboration/README.md')
group('accepted contracts and patch proof programs/evidence',K,lambda p:p.startswith(('packages/contracts/','proofs/contracts/patch-v2/')) or p=='docs/patch-protocol-v2.md')
changed=[p for p in sorted(set(t)|set(trees[B])) if t.get(p)!=trees[B].get(p)]
allowed_docs={'README.md','docs/patch-protocol-v2.md','docs/proofs/ARCH-02-source-review.md','docs/proofs/ARCH-04-implementation-packet.md'}
def allowed(p):return adapter(p) or p.startswith(('delivery/evidence/','proofs/contracts/patch-v2/','packages/contracts/')) or p in allowed_docs or p in ['delivery/board.json','tests/delivery-policy.test.mjs']
unexpected=[p for p in changed if not allowed(p)];assert not unexpected,unexpected
protected=[p for p in sorted(set(t)|set(trees[B])) if not allowed(p)];assert all(t.get(p)==trees[B].get(p) for p in protected)
main_paths=[p for p in changed if not adapter(p) and not p.startswith(('packages/contracts/','proofs/contracts/patch-v2/')) and p!='tests/delivery-policy.test.mjs'];assert all(t[p]==trees[M][p] for p in main_paths)
assert t['tests/delivery-policy.test.mjs']==trees[K]['tests/delivery-policy.test.mjs']
# Batch-read exact Git blob bytes once; no worktree state can stand in for missing committed evidence.
board=json.loads(git('show',C+':delivery/board.json'));artifacts={}
for e in board['evidence']:
 for a in e.get('artifacts',[]):
  path=a['path'];assert path in t and t[path]['type']=='blob' and t[path]['mode']=='100644',(path,t.get(path));assert not path.startswith('/') and '..' not in pathlib.PurePosixPath(path).parts
  if path in artifacts:assert artifacts[path]==a['sha256']
  artifacts[path]=a['sha256']
cid=json.loads(pathlib.Path('/tmp/canvas-cid006-q-integration-5080597/continuity.json').read_text())
required_paths=set(artifacts)|{x['relativePath'] for x in cid['inputs']}|allowed_docs
package_paths=[p for p in t if pathlib.PurePosixPath(p).name in ['package.json','package-lock.json','.npmrc','.nvmrc'] and '/evidence/' not in p];required_paths.update(package_paths)
oids=list(dict.fromkeys(t[p]['oid'] for p in sorted(required_paths)));out=git('cat-file','--batch',input=None) if False else None
proc=subprocess.run(['git','cat-file','--batch'],cwd=repo,input=('\n'.join(oids)+'\n').encode(),capture_output=True);assert proc.returncode==0 and not proc.stderr
blobs={};pos=0
for oid in oids:
 end=proc.stdout.index(b'\n',pos);head=proc.stdout[pos:end].decode().split();assert head[0]==oid and head[1]=='blob';size=int(head[2]);pos=end+1;blobs[oid]=proc.stdout[pos:pos+size];pos+=size;assert proc.stdout[pos:pos+1]==b'\n';pos+=1
assert pos==len(proc.stdout)
artifact_records=[]
for path,expected in sorted(artifacts.items()):
 actual=sha(blobs[t[path]['oid']]);assert actual==expected,(path,actual,expected);assert sha((repo/path).read_bytes())==expected;artifact_records.append({'path':path,'sha256':actual,'gitBlob':t[path]['oid']})
cid_inputs=[]
for x in cid['inputs']:
 p=x['relativePath'];actual=sha(blobs[t[p]['oid']])
 if p=='package.json':
  assert t[p]==trees[B][p]
  oldPackage=json.loads(git('show',K+':package.json'));newPackage=json.loads(blobs[t[p]['oid']]);addedScripts={k:v for k,v in newPackage['scripts'].items() if k not in oldPackage['scripts']}
  assert set(addedScripts)=={'check:source-components','check:source-native','proof:source:build','proof:source:start','proof:source:status','proof:source:logs','proof:source:stop'}
  expectedPackage=json.loads(json.dumps(oldPackage));expectedPackage['scripts'].update(addedScripts);assert newPackage==expectedPackage
  cid_inputs.append({'path':p,'sha256':actual,'gitBlob':t[p]['oid'],'matchesAccepted508':False,'accepted508Sha256':x['sha256'],'classification':'Only seven already-reviewed source-proof command aliases; exact8e root package bytes, unchanged dependencies/engines/check/typecheck/package resolution.','addedReviewedAliases':addedScripts})
 else:
  assert actual==x['sha256'];assert t[p]==trees[K][p];cid_inputs.append({'path':p,'sha256':actual,'gitBlob':t[p]['oid'],'matchesAccepted508':True})
assert len(cid_inputs)==69 and sum(x['matchesAccepted508'] for x in cid_inputs)==68
package_records=[]
for p in package_paths:
 if p=='packages/contracts/package.json':
  assert t[p]==trees[K][p];old=json.loads(git('show',B+':'+p));new=json.loads(blobs[t[p]['oid']]);expected=json.loads(json.dumps(old));expected['exports']['./patch-v2.js']={'types':'./src/patch-v2.ts'};assert new==expected;classification='accepted type-only export only; no dependency/runtime export'
 else:assert t[p]==trees[B][p],p;classification='byte-identical to8e'
 package_records.append({'path':p,'sha256':sha(blobs[t[p]['oid']]),'gitBlob':t[p]['oid'],'classification':classification})
foundation_path=pathlib.Path('/tmp/canvas-arch02-foundation-3aacd7c/result.json');foundation=json.loads(foundation_path.read_text());assert foundation['commit']==C and foundation['exitCode']==0 and foundation['signal'] is None and not foundation['truncated'] and foundation['statusAfter']==''
for a in foundation['artifacts']:assert sha(pathlib.Path(a['path']).read_bytes())==a['sha256']
log=pathlib.Path(foundation['artifacts'][0]['path']).read_text();assert re.search(r'^ℹ tests 79$',log,re.M) and re.search(r'^ℹ pass 79$',log,re.M) and re.search(r'^ℹ fail 0$',log,re.M);assert 'Board valid: 53 cards, 10 gates.' in log and 'Delivery UI built' in log
assert git('rev-parse','HEAD').decode().strip()==C and git('status','--porcelain')==b''
result={'candidate':C,'baseline':B,'adapter':I,'contracts':K,'mainMetadataSource':M,'cleanBeforeAndAfter':True,'comparisons':comparisons,'additionalProtectedPathsExact':len(protected),'unexpectedSourceDifferences':unexpected,'declaredChangedPaths':changed,'changedMainMetadataDocsEvidencePaths':len(main_paths),'dependencyAndRuntimeConfigPaths':package_records,'cid006InputContinuity':{'inventoryCount':69,'byteIdenticalToAccepted508':68,'reviewedRootAliasException':1,'inputs':cid_inputs},'registeredEvidence':{'records':len(board['evidence']),'uniqueArtifactsVerifiedFromGitAndWorktree':len(artifact_records),'artifacts':artifact_records},'documentationChanges':[{'path':p,'sha256':sha(blobs[t[p]['oid']]),'matchesMain':t[p]==trees[M][p],'classification':'accepted type/spec' if p=='docs/patch-protocol-v2.md' else 'documentation/planning/evidence pointers only; no runtime approval inferred'} for p in sorted(allowed_docs)],'board':{'revision':board['revision'],'releaseState':board['metadata']['releaseState'],'verifiedProductBuilds':board['metadata']['verifiedProductBuilds'],'cards':[{k:c.get(k) for k in ['id','status','gateStatus','verification']} for c in board['cards'] if c['id'] in ['CID-006','ARCH-02','ARCH-03','ARCH-04']]},'foundation':{'executedBy':'root L; independently inspected here, not rerun','resultPath':str(foundation_path),'resultSha256':sha(foundation_path.read_bytes()),'exitCode':0,'tests':79,'pass':79,'fail':0,'otherChecks':'contracts typecheck, catalog structure, board/evidence validation, delivery UI build','log':foundation['artifacts'][0]},'runtimeAcceptance':False}
(r/'composition.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'candidate':C,'groups':[{k:x[k] for k in ['group','count','mismatches']} for x in comparisons],'additionalProtectedPathsExact':len(protected),'changedPaths':len(changed),'mainDocsMetadataEvidencePaths':len(main_paths),'dependencyPaths':len(package_records),'cid006Inputs':{'total':len(cid_inputs),'identical':68,'reviewedRootAliasException':1},'registeredEvidenceArtifacts':len(artifact_records),'foundationTests':79,'unexpected':unexpected,'clean':True},indent=2))
