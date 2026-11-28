from pathlib import Path
import subprocess,json,hashlib,tarfile,io,datetime
repo=Path('/workspace/canvas-ide-patch-contract');out=Path('/tmp/canvas-cid006-q-9c8f9ed');candidate='9c8f9ed0a125a1c82c75b4bd635a3b72850a5ea0';source='6a656b81f1d5f7a9f3bee07538986c2ad15e6e3e';base='d859152a2791338c0a506a79e41c620feacfb59f'
def git(*args):return subprocess.check_output(['git',*args],cwd=repo)
def sha(data):return hashlib.sha256(data).hexdigest()
assert git('rev-parse','HEAD').decode().strip()==candidate
assert git('status','--porcelain')==b''
frozen=['packages/contracts/src/index.ts','packages/contracts/src/source-v2.ts','packages/contracts/type-tests/identities.ts','packages/contracts/type-tests/transactions.ts','packages/contracts/type-tests/source-v2.ts','tests/contracts/boundaries.test.mjs','packages/contracts/package.json','packages/contracts/tsconfig.json','package.json','package-lock.json','docs/architecture-contracts.md','docs/source-protocol-v2.md']
programs=git('ls-tree','-r','--name-only',candidate,'proofs/contracts/patch-v2/evidence/programs').decode().splitlines()
paths=frozen+['packages/contracts/src/patch-v2.ts','packages/contracts/type-tests/patch-v2.ts','docs/patch-protocol-v2.md','proofs/contracts/patch-v2/evidence/verify.mjs']+programs
assert len(paths)==len(set(paths))==67
argv=['git','archive',candidate,*paths];a=subprocess.run(argv,cwd=repo,capture_output=True);assert a.returncode==0,a.stderr
(out/'source.tar').write_bytes(a.stdout);dest=out/'snapshot';dest.mkdir()
with tarfile.open(fileobj=io.BytesIO(a.stdout)) as tf:tf.extractall(dest,filter='data')
entries=[]
for name in paths:
 raw=(dest/name).read_bytes();assert raw==git('show',f'{candidate}:{name}')==git('show',f'{source}:{name}')
 if name in frozen: assert raw==git('show',f'{base}:{name}')
 entries.append({'relativePath':name,'path':str(dest/name),'sha256':sha(raw),'gitBlob':git('rev-parse',f'{candidate}:{name}').decode().strip(),'sameAsProgramCommit':True,'frozenBaselineUnchanged':True if name in frozen else None})
proposalpath='delivery/evidence/cid006-packet-review-v2/tmp/canvas-arch04-packet-39a22f5/CID-006-patch-v2-proposal.md';proposal=git('show',f'{candidate}:{proposalpath}');assert sha(proposal)=='670117dcfcc36ffca2978939a790ae9e7bfee0ece664c773cba417e66d939db5';(out/'approved-proposal.md').write_bytes(proposal)
decl=(dest/'packages/contracts/src/patch-v2.ts').read_text();assert sha((decl[decl.index('import type'):].strip()+'\n').encode())=='e1a98df89052c99ce8c0229b8fcb4a3a053e79520e4e4032444fb2b0bf048604'
compiler=repo/'node_modules/typescript';assert compiler.is_dir() and not (repo/'node_modules').is_symlink();meta=json.loads((compiler/'package.json').read_text());assert meta['version']=='5.9.3'
compiler_files=[{'relativePath':str(p.relative_to(compiler)),'sha256':sha(p.read_bytes())} for p in sorted(compiler.rglob('*')) if p.is_file()]
(out/'compiler-package.json').write_bytes((compiler/'package.json').read_bytes())
(out/'compiler-inventory.json').write_text(json.dumps({'root':str(compiler),'version':meta['version'],'files':compiler_files},indent=2)+'\n')
builder=json.loads(git('show',f'{candidate}:proofs/contracts/patch-v2/evidence/committed/result.json'));expected={x['file']:x['sha256'] for x in builder['inputs']};assert len(expected)==67
for e in entries:assert expected[e['relativePath']]==e['sha256']
result={'schemaVersion':1,'createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'candidate':candidate,'programCommit':source,'frozenBaseline':base,'sourceDirtyBefore':False,'archiveCommand':{'argv':argv,'cwd':str(repo),'exitCode':a.returncode,'signal':None,'stderr':a.stderr.decode()},'archive':str(out/'source.tar'),'archiveSha256':sha(a.stdout),'inputCount':len(entries),'frozenFileCount':len(frozen),'inputs':entries,'approvedProposalSha256':sha(proposal),'approvedDeclarationBlockSha256':'e1a98df89052c99ce8c0229b8fcb4a3a053e79520e4e4032444fb2b0bf048604','builder67InputHashesIndependentlyMatched':True,'compiler':str(compiler/'bin/tsc'),'nodeVersion':subprocess.check_output(['node','--version']).decode().strip(),'npmVersion':subprocess.check_output(['npm','--version']).decode().strip(),'compilerVersion':subprocess.check_output(['node',str(compiler/'bin/tsc'),'--version']).decode().strip(),'noSnapshotNodeModulesCreated':not(dest/'node_modules').exists(),'reviewedBuilderRunnerNotExecuted':'Its root-check invokes broader tests/build outside this bounded compiler assignment; the independent runner exercises only compiler/packed boundaries.'}
(out/'setup.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'candidate':candidate,'inputs':len(entries),'frozenFilesUnchanged':len(frozen),'compilerVersion':result['compilerVersion'],'topLevelNodeModulesCreated':False}))
