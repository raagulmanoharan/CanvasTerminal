from pathlib import Path
import json,hashlib,subprocess
p=Path('/tmp/canvas-arch02-8e69742-normal'); out=Path('/tmp/canvas-bug055-independent')
def load(f):return json.loads(Path(f).read_text())
def digest(b):return hashlib.sha256(b).hexdigest()
mapp=Path('/tmp/canvas-arch02-BUG055-artifact-map.json'); m=load(mapp)
verified=[]
for a in m['artifacts']:
 data=Path(a['path']).read_bytes();assert digest(data)==a['sha256'];verified.append(a)
r=load(p/'report.json'); a=load(p/'failure-alice-native.json'); draft=load(p/'failure-alice-draft.json'); db=load(p/'failure-database.json'); req=load(p/'source-append-request-10.json'); peer=load(p/'source-append-response-bob-9.json')['value']; rejection=load(p/'source-append-response-alice-10.json')
assert r['runnerSha256']==digest((p/'runner.mjs').read_bytes())==m['runnerSha256']
release=next(x for x in a['proofControls']['trace'] if x['event']=='released' and x['kind']=='formatter-response')
publication=next(x for x in a['publication'] if x['id']==peer['revision']['id'])
commit=next(x for x in a['events'] if x['kind']=='commit' and x['operationId']==peer['operationId'])
assert release['at'] < publication['at'] <= commit['at']
assert req['preconditions']==[{'fileId':'fixture-3','expectedVersion':release['payload']['fileVersion']}]
assert rejection=={'ok':False,'error':{'code':'stale_source','retryable':False,'message':'File version changed'}}
assert db['head']==peer['revision']['sequence']==11
assert not any(x['operationId']==req['operationId'] for x in db['commits'])
assert next(x for x in db['commits'] if x['operationId']==peer['operationId'])['receipt']==peer
assert draft['reason']=='stale_source' and draft['rejected']==req['operationId'] and draft['operations']==[req]
assert '// formatter_peer_bc7d85e58449\n' in draft['rendered']['fixture-3']
assert [x['id'] for x in r['checks'] if x['result']=='passed']==['A02-00','A02-01','A02-02','A02-03']
assert r['checks'][-1]['id']=='A02-04' and r['checks'][-1]['result']=='failed'
source=(p/'runner.mjs').read_text();clean=next(l for l in source.splitlines() if l.startswith('async function clean('));oldcall=next(l for l in source.splitlines() if 'await insert(b,path,`// formatter_peer_' in l)
modelPath='packages/theia-source/src/browser/model.js'; model=subprocess.check_output(['git','show',f"{r['testedCommit']}:{modelPath}"],cwd='/workspace/canvas-ide-integration');(out/'model-8e69742.js').write_bytes(model)
result={'testedCommit':r['testedCommit'],'runnerSha256':r['runnerSha256'],'artifactMapSha256':digest(mapp.read_bytes()),'verifiedArtifacts':verified,'sameAliceClock':{'release':release['at'],'peerPublication':publication['at'],'peerCommitNotification':commit['at']},'peerOperationId':peer['operationId'],'rejectedFormatterOperationId':req['operationId'],'expectedFileVersion':req['preconditions'][0]['expectedVersion'],'authorityHead':db['head'],'formatterCommitted':False,'originalDraftRetained':True,'visibleNotification':'Independently inspected retained failure-alice.png: File version changed is visible.','rawFailure':r['failure'],'oldCleanHelper':clean,'oldReleaseSequence':oldcall,'source':{'path':modelPath,'commit':r['testedCommit'],'sha256':digest(model),'formatResponseAwaitsProofGate':True,'applyFormatChecksNativeModelVersion':True},'classification':'verifier_synchronization_error','evidenceLimit':'No sampled clean() snapshot or stableBefore value is retained. The exact stale-head sample is not directly proved; the missing pre-release installed-peer condition is directly proved by one Alice-clock trace. Host response timestamps and Bob timestamps are not used for cross-clock latency claims.','executionBoundary':'Read-only retained-artifact assertions and exact Git source reads; no browser, database, Docker, service, or fixture operations.'}
(out/'evidence-inspection.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'verifiedArtifactHashes':len(verified),'sameAliceClock':result['sameAliceClock'],'classification':result['classification'],'formatterCommitted':False,'originalDraftRetained':True}))
