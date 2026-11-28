from pathlib import Path
import json,subprocess,hashlib,datetime
p=Path('/tmp/canvas-cid006-q-integration-5080597');repo=Path('/workspace/canvas-ide');commit='50805979a8d4990c4ff0bb773a8018944769b3c3';setup=json.loads(Path('/tmp/canvas-cid006-q-0a269dd/setup.json').read_text())
def git(*args):return subprocess.check_output(['git',*args],cwd=repo)
def sha(b):return hashlib.sha256(b).hexdigest()
assert git('rev-parse','HEAD').decode().strip()==commit;assert git('status','--porcelain')==b''
entries=[]
for e in setup['inputs']:
 raw=git('show',f"{commit}:{e['relativePath']}");assert sha(raw)==e['sha256'];assert (repo/e['relativePath']).read_bytes()==raw
 entries.append({'relativePath':e['relativePath'],'sha256':e['sha256'],'gitBlob':git('rev-parse',f"{commit}:{e['relativePath']}").decode().strip(),'matchesExecuted0aSnapshot':True})
recordpath=Path('/tmp/canvas-cid006-integration-5080597/result.json');r=json.loads(recordpath.read_text());assert r['commit']==commit and r['command']==['npm','run','check'] and r['exitCode']==0 and r['signal'] is None and r['truncated'] is False and r['statusAfter']==''
for a in r['artifacts']:assert sha(Path(a['path']).read_bytes())==a['sha256']
log=Path('/tmp/canvas-cid006-integration-5080597/check.log').read_text();assert 'ℹ tests 73' in log and 'ℹ pass 73' in log and 'ℹ fail 0' in log
for text in ['board:validate','eval:catalog','typecheck:contracts','tsc -p packages/contracts/tsconfig.json','Delivery UI built in dist/delivery. This is the delivery dashboard, not the IDE product build.']:assert text in log,text
assert git('status','--porcelain')==b''
result={'schemaVersion':1,'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'integratedCommit':commit,'executedCompilerSnapshot':'0a269dd0b4c4dfba88c4eea7c29f41fe99f58615','reviewedFinalBuilderCandidate':'355cae582fed508d790681314a895df871572516','inputs':entries,'matchedInputCount':69,'frozenBaselineFileCount':12,'liveIntegratedWorktreeBytesMatchGit':True,'cleanBeforeAndAfter':True,'rootCheck':{'actor':'L','independentlyInspectedNotRerun':True,'record':str(recordpath),'recordSha256':sha(recordpath.read_bytes()),'exitCode':0,'signal':None,'truncated':False,'checkLog':r['artifacts'][0],'tests':73,'pass':73,'fail':0,'boardCatalogContractTypecheckAndDeliveryBuildPassed':True,'productBuildClaim':False},'inheritedIndependentQChecks':'Full fixture, positive support,47 precise CLI negatives, actual offline tarball consumer,3 runtime import rejections and6 unchanged weakening controls executed on0a inputs; all69 match integrated508.','noRuntimeGateApproval':True}
(p/'continuity.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'integratedCommit':commit,'matchedInputs':69,'rootCheckObservedExit':0,'rootTestsPass':73,'worktreeClean':True,'reranCompilerOrRuntime':False}))
