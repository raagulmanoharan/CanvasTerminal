from pathlib import Path
import subprocess,json,hashlib,tarfile,io,datetime
repo=Path('/workspace/canvas-ide-patch-contract');out=Path('/tmp/canvas-cid006-q-0a269dd');candidate='0a269dd0b4c4dfba88c4eea7c29f41fe99f58615';prior='9c8f9ed0a125a1c82c75b4bd635a3b72850a5ea0';base='d859152a2791338c0a506a79e41c620feacfb59f';old=json.loads(Path('/tmp/canvas-cid006-q-9c8f9ed/setup.json').read_text())
def git(*args):return subprocess.check_output(['git',*args],cwd=repo)
def sha(b):return hashlib.sha256(b).hexdigest()
paths=[x['relativePath'] for x in old['inputs']]+['proofs/contracts/patch-v2/evidence/bug-057/diagnostic-expectations.json','proofs/contracts/patch-v2/evidence/bug-057/weakening-probe.mjs'];assert len(paths)==len(set(paths))==69
frozen=[x['relativePath'] for x in old['inputs'] if x['frozenBaselineUnchanged']]
cmd=['git','archive',candidate,*paths];r=subprocess.run(cmd,cwd=repo,capture_output=True);assert r.returncode==0,r.stderr;(out/'source.tar').write_bytes(r.stdout);dest=out/'snapshot';dest.mkdir()
with tarfile.open(fileobj=io.BytesIO(r.stdout)) as tf:tf.extractall(dest,filter='data')
entries=[];changed=[]
oldfiles={x['relativePath']:x for x in old['inputs']}
for name in paths:
 raw=(dest/name).read_bytes();assert raw==git('show',f'{candidate}:{name}')
 if name in frozen:assert raw==git('show',f'{base}:{name}')
 if name in oldfiles and sha(raw)!=oldfiles[name]['sha256']:changed.append(name)
 entries.append({'relativePath':name,'path':str(dest/name),'gitBlob':git('rev-parse',f'{candidate}:{name}').decode().strip(),'sha256':sha(raw),'frozenBaselineUnchanged':True if name in frozen else None})
assert sorted(changed)==sorted(['packages/contracts/type-tests/patch-v2.ts','proofs/contracts/patch-v2/evidence/programs/packed-consumer.mts','proofs/contracts/patch-v2/evidence/programs/support.mts','proofs/contracts/patch-v2/evidence/verify.mjs'])
for name in ['packages/contracts/src/patch-v2.ts','docs/patch-protocol-v2.md']:assert (dest/name).read_bytes()==git('show',f'{prior}:{name}')
fixture=(dest/'packages/contracts/type-tests/patch-v2.ts').read_text();import re
parts=re.split(r'^// CASE: ([a-z0-9_]+)\n',fixture,flags=re.M);names=parts[1::2];assert len(names)==47
expect=json.loads((dest/'proofs/contracts/patch-v2/evidence/bug-057/diagnostic-expectations.json').read_text());assert sorted(names)==sorted(expect)
pre=parts[0].split('// Each CASE')[0];support=(dest/'proofs/contracts/patch-v2/evidence/programs/support.mts').read_text();assert support.startswith(pre.replace("'../src/","'../../../../../packages/contracts/src/"))
packed=(dest/'proofs/contracts/patch-v2/evidence/programs/packed-consumer.mts').read_text();assert packed=='// Compile only: resolve all three exports through an installed tarball.\n'+pre.replace("'../src/","'@canvas/contracts/").rstrip()+'\n'
for name,body in zip(parts[1::2],parts[2::2]):
 assert body.count('@ts-expect-error')==1;without=re.sub(r'^\s*// @ts-expect-error[^\n]*\n','',body,flags=re.M).strip();program=(dest/f'proofs/contracts/patch-v2/evidence/programs/negative-{name}.mts').read_text();assert '@ts-expect-error' not in program and program.strip().endswith(without)
result={'schemaVersion':1,'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'candidate':candidate,'priorCandidate':prior,'frozenBaseline':base,'liveWorktreeHeadAtSnapshot':git('rev-parse','HEAD').decode().strip(),'liveWorktreeStatusAtSnapshot':git('status','--porcelain').decode(),'archiveCommand':{'argv':cmd,'cwd':str(repo),'exitCode':r.returncode,'signal':None,'stderr':r.stderr.decode()},'archiveSha256':sha(r.stdout),'inputs':entries,'inputCount':69,'frozenFileCount':len(frozen),'changedPriorInputPaths':changed,'publicDeclarationAndProtocolUnchanged':True,'fixtureCaseCount':47,'caseNames':names,'allNegativeBodiesMatchFixtureWithoutDirectives':True,'positiveAndPackedPreludeMatchFixture':True,'noTopLevelNodeModules':not(dest/'node_modules').exists(),'compiler':old['compiler'],'compilerVersion':old['compilerVersion'],'nodeVersion':old['nodeVersion']}
(out/'setup.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'candidate':candidate,'inputCount':69,'negativeCases':47,'publicDeclarationsUnchanged':True,'changedPriorInputs':changed}))
