from pathlib import Path
import subprocess,json,hashlib,datetime,io,tarfile,shutil
root=Path('/workspace/canvas-ide'); out=Path('/tmp/canvas-bug054-independent')
before='db9e178cbe80b6269c1728203bbe55176886ba8b'; after='2296e7848c2ecd2714fcf0350f06d471163347e5'; prior='1a43489de353289889c8334b68a913ea99f9bedb'
paths=['tests/delivery-policy.test.mjs','scripts/lib/delivery-policy.mjs','delivery/board.json']
def sha(b): return hashlib.sha256(b).hexdigest()
def git(*args): return subprocess.check_output(['git',*args],cwd=root)
def save(name,data): (out/name).write_text(json.dumps(data,indent=2)+'\n')
manifest=[]
for label,ref in [('before',before),('after',after)]:
 dest=out/label; dest.mkdir()
 cmd=['git','archive',ref,*paths]; archive=subprocess.run(cmd,cwd=root,capture_output=True)
 assert archive.returncode==0,archive.stderr
 (out/f'{label}-source.tar').write_bytes(archive.stdout)
 with tarfile.open(fileobj=io.BytesIO(archive.stdout)) as tf: tf.extractall(dest,filter='data')
 for p in paths:
  actual=(dest/p).read_bytes(); expected=git('show',f'{ref}:{p}'); assert actual==expected
  manifest.append({'snapshot':label,'commit':ref,'path':str(dest/p),'gitBlob':git('rev-parse',f'{ref}:{p}').decode().strip(),'sha256':sha(actual)})
 save(f'{label}-archive-command.json',{'argv':cmd,'cwd':str(root),'exitCode':archive.returncode,'signal':None,'stderr':archive.stderr.decode(),'archive':str(out/f'{label}-source.tar'),'archiveSha256':sha(archive.stdout)})
diff=git('diff','--no-ext-diff',before,after); (out/'repair.diff').write_bytes(diff)
changed=git('diff','--name-only',before,after).decode().splitlines(); assert changed==['tests/delivery-policy.test.mjs']
a=(out/'before'/paths[0]).read_bytes(); b=(out/'after'/paths[0]).read_bytes(); assert b==a.replace(b'assert.equal(b.cards.length,52)',b'assert.equal(b.cards.length,53)',1)
priorraw=git('show',f'{prior}:delivery/board.json'); priorboard=json.loads(priorraw)
boards=[json.loads((out/s/'delivery/board.json').read_text()) for s in ['before','after']]; assert boards[0]==boards[1]
added=sorted(set(c['id'] for c in boards[0]['cards'])-set(c['id'] for c in priorboard['cards'])); removed=sorted(set(c['id'] for c in priorboard['cards'])-set(c['id'] for c in boards[0]['cards']))
assert added==['CID-006'] and removed==[] and len(priorboard['cards'])==52 and len(boards[0]['cards'])==53
priorg=next(g for g in priorboard['gates'] if g['id']=='G0'); newg=next(g for g in boards[0]['gates'] if g['id']=='G0'); assert newg['dependsOn']==priorg['dependsOn']+['CID-006']
evidence=next(e for e in boards[0]['evidence'] if e['id']=='EV-CID006-packet-v2-review')
proposal=next(x for x in evidence['artifacts'] if x['path'].endswith('/CID-006-patch-v2-proposal.md')); proposalbytes=git('show',f"{before}:{proposal['path']}"); assert sha(proposalbytes)==proposal['sha256']=='670117dcfcc36ffca2978939a790ae9e7bfee0ece664c773cba417e66d939db5'
save('source-comparison.json',{'changedPaths':changed,'onlyCountLiteralChanged':True,'files':manifest,'priorBoard':{'commit':prior,'sha256':sha(priorraw),'count':52},'addedCardIds':added,'removedCardIds':removed,'beforeAfterBoardIdentical':True,'cardCount':53,'gateCount':len(boards[0]['gates']),'releaseState':boards[0]['metadata']['releaseState'],'cid006':next(c for c in boards[0]['cards'] if c['id']=='CID-006'),'g0AddedDependencies':['CID-006'],'g0Status':newg['status'],'proposalReview':evidence,'proposalGitBytesVerified':True})
name='canonical board has complete references and an honest initial release state'
results=[]
for label in ['before','after']:
 argv=['node','--test','--test-isolation=none','--test-reporter=tap','--test-name-pattern=^'+name+'$','tests/delivery-policy.test.mjs']
 start=datetime.datetime.now(datetime.timezone.utc).isoformat(); result=subprocess.run(argv,cwd=out/label,stdout=subprocess.PIPE,stderr=subprocess.STDOUT); end=datetime.datetime.now(datetime.timezone.utc).isoformat()
 logfile=out/f'{label}.log'; logfile.write_bytes(result.stdout)
 item={'argv':argv,'cwd':str(out/label),'sourceCommit':before if label=='before' else after,'nodeVersion':subprocess.check_output(['node','--version']).decode().strip(),'startedAt':start,'finishedAt':end,'exitCode':result.returncode,'signal':None,'log':str(logfile),'logSha256':sha(result.stdout),'truncated':False,'boundary':'isolated exact-source canonical-board test only'}
 save(f'{label}-command.json',item); results.append(item)
assert results[0]['exitCode']==1 and results[1]['exitCode']==0
assert b'53 !== 52' in (out/'before.log').read_bytes()
assert b'# pass 1' in (out/'after.log').read_bytes() and b'# fail 0' in (out/'after.log').read_bytes()
save('result.json',{'before':results[0],'after':results[1]})
print(json.dumps({'beforeExit':results[0]['exitCode'],'afterExit':results[1]['exitCode'],'changedPaths':changed,'count':53,'addedCards':added,'addedG0Dependency':['CID-006']}))
