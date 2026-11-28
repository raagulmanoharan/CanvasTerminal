from pathlib import Path
import json,hashlib,datetime
out=Path('/tmp/canvas-bug055-056-after-review');verified={};runs=[];allImages=None

def sha(f):return hashlib.sha256(Path(f).read_bytes()).hexdigest()
def load(p):
 p=Path(p);verified[str(p)]={'path':str(p),'sha256':sha(p)};return json.loads(p.read_text())
def verify(a):
 assert sha(a['path'])==a['sha256'],a['path'];verified[a['path']]={'path':a['path'],'sha256':a['sha256']}
def model(n,fileId):return next(m for m in n['models'] if m['fileId']==fileId)
for num,runner in [(2,'b658e2d52971fb37cad7d38f9f7caace2a3032904e8d8ed97b037d1ccea36836'),(3,'cc786330478410aa208412ce7ae29d03ab7e76037e52b435bdad2a41e0919bc6')]:
 p=Path(f'/tmp/canvas-arch02-8e69742-normal-run{num}');agg=load(f'/tmp/canvas-arch02-core-verification-8e69742-run{num}.json');bounded=load(f'/tmp/canvas-arch02-8e69742-run{num}-bounded-after-dossier.json')
 for d in agg['dossiers']:verify(d)
 for a in bounded['artifacts']:verify(a)
 report=load(p/'report.json');execution=load(f'/tmp/canvas-arch02-8e69742-normal-run{num}-execution.json')
 assert execution['exitCode']==1 and execution['signal'] is None and execution['attempts']==1
 for a in execution['streams']:verify(a)
 assert report['result']=='failed' and report['sourceDirty'] is False and report['sourceDirtyAfter'] is False
 assert report['architectureProofsVerified']==report['productReleaseGatesPassed']==[]
 assert report['testedCommit']==report['finalCommit']=='8e6974217d9221b4913f21bf6ee43fb64746a36a'
 assert report['runnerSha256']==execution['runnerSha256']==sha(p/'runner.mjs')==runner
 verified[str(p/'runner.mjs')]={'path':str(p/'runner.mjs'),'sha256':runner}
 if allImages is None:allImages=report['images']
 else:assert report['images']==allImages
 assert next(c for c in report['checks'] if c['id']=='A02-04')['result']=='passed'
 insertions=[]
 for label in ['setup','peer']:
  before=load(p/f'formatter-{label}-before.json');installed=load(p/f'formatter-{label}-installed.json');response=load(p/f'formatter-{label}-response.json');fid=installed['fileId'];receipt=installed['receipt'];after=installed['sourceAfter'];beforedb=installed['sourceBefore']
  assert before['authority']==beforedb
  assert response['response']['status']==200 and response['response']['ok'] is True and response['response']['receipt']==receipt
  reqpath=p/installed['request']['artifactPath'];request=load(reqpath);assert sha(reqpath)==installed['request']['digest'];assert request['operationId']==installed['operationId']==receipt['operationId']
  responsepath=p/response['response']['artifactPath'];res=load(responsepath);assert sha(responsepath)==response['response']['sha256'];assert res['value']==receipt
  assert receipt['durability']=='committed' and after['revision']==receipt['revision'] and after['head']==beforedb['head']+1==receipt['revision']['sequence']
  assert next(c for c in after['commits'] if c['operationId']==receipt['operationId'])['receipt']==receipt
  priorfile=next(f for f in beforedb['manifest'] if f['id']==fid);currentfile=next(f for f in after['manifest'] if f['id']==fid);assert currentfile['version']==priorfile['version']+1
  text=installed['expectedText'];assert hashlib.sha256(text.encode()).hexdigest()==currentfile['blob'];assert text.startswith(before['expectedText'])
  for principal in ['alice','bob']:
   n=installed['nativeAfter'][principal];m=model(n,fid);oldm=model(installed['nativeBefore'][principal],fid)
   assert n['pending']==[] and n['draft'] is None and n['fault'] is None and n['revision']==receipt['revision']
   assert m['text']==text and m['version']==oldm['version']+1
   assert any(x['kind']=='commit' and x['operationId']==receipt['operationId'] and x['sequence']==receipt['revision']['sequence'] for x in n['events'])
   assert any(x['id']==receipt['revision']['id'] for x in n['publication'])
  insertions.append({'label':label,'operationId':receipt['operationId'],'sequence':receipt['revision']['sequence'],'fileVersion':currentfile['version'],'textBlob':currentfile['blob']})
 peer=load(p/'formatter-peer-installed.json');pre=load(p/'formatter-before-release.json');post=load(p/'formatter-after-release.json');fid=peer['fileId'];receipt=peer['receipt'];release=post['released'];gate=next(g for g in pre['gate']['entries'] if g['id']==release['id']);assert gate['state']=='reached'
 assert pre['authority']==peer['sourceAfter']==post['authority'];assert pre['peerReceipt']==receipt
 for principal in ['alice','bob']:assert pre[principal]==peer['nativeAfter'][principal]
 assert model(pre['alice'],fid)['version']==gate['payload']['modelVersion']+1
 assert post['installed']['operationId']==peer['operationId'] and post['installed']['at']<=release['at']
 assert post['native']['draft'] is None and post['native']['pending']==[]
 assert any(e['kind']=='writer-rejected' and e.get('code')=='stale_source' and e.get('fileId')==fid for e in post['native']['events'])
 assert any('stale_source: formatter result was cancelled after a model change' in e['message'] for e in report['browserErrors'])
 assert any('Proof-injected formatter-response failure' in e['message'] for e in report['browserErrors'])
 consistent=load(p/'formatter-consistency.json');assert consistent['db']['head']==peer['sourceAfter']['head']+1
 assert consistent['projection']['acknowledgment']['revision']==consistent['revision']==consistent['db']['revision']
 assert consistent['projection']['acknowledgment']['manifestHash']==consistent['manifestHash']==consistent['db']['manifestHash']
 cfile=next(f for f in consistent['db']['manifest'] if f['id']==fid);assert cfile['version']==next(f for f in peer['sourceAfter']['manifest'] if f['id']==fid)['version']+1
 summary={'run':num,'runId':report['runId'],'runnerSha256':runner,'originalOverallExit':1,'originalOverallFailure':report['failure']['message'],'formatter':{'setupAndPeer':insertions,'sameAlicePeerCommitAt':post['installed']['at'],'sameAliceGateReleaseAt':release['at'],'preReleaseExactInstalledState':True,'unchangedAuthorityThroughLocalCancellation':True,'originalLocalCancellationAndInjectedFailureObserved':True,'stableFormatterCommittedNextRevision':consistent['db']['head']},'widgets':[]}
 if num==3:
  for action in ['rename','delete']:
   before=load(p/f'widget-{action}-before.json');reached=load(p/f'widget-{action}-reached.json');peer=load(p/f'widget-{action}-peer-installed.json');settled=load(p/f'widget-{action}-settled.json');payload=reached['payload'];fid=payload['fileId'];olduri=payload['requestedUri'];control=peer['control']
   assert before['native']==reached['initial'];assert not any(x['fileId']==fid for x in before['native']['models']);assert olduri not in before['native']['runtimeIdentity']['canonicalUris']
   ids={x['editorId'] for x in before['native']['runtimeIdentity']['nativeEditors']};constructed=[x for x in reached['during']['runtimeIdentity']['nativeEditors'] if x['editorId'] not in ids]
   assert len(constructed)==1 and constructed==reached['constructed']==[control];assert control['modelId'] is None and control['uri'] is None
   acquired=model(reached['during'],fid);assert acquired['modelId']==payload['modelId'] and acquired['uri']==olduri and acquired['version']==payload['modelVersion'] and acquired['text']=='widget fixture\n'
   assert next(g for g in reached['gateState']['entries'] if g['id']==before['gate'])['state']=='reached'
   assert peer['mutation']['isApplied'] is True;assert peer['authority']['head']==before['authority']['head']+1;assert peer['native']['revision']==peer['authority']['revision'];commit=peer['authority']['commits'][-1]
   assert any(e['kind']=='commit' and e.get('operationId')==commit['operationId'] for e in peer['native']['events'])
   assert any(e['id']==peer['authority']['revision']['id'] for e in peer['native']['publication'])
   if action=='rename':assert next(f for f in peer['native']['files'] if f['id']==fid)['path']!=olduri.removeprefix('file:///workspace/repo/')
   else:assert not any(f['id']==fid for f in peer['native']['files'])
   assert settled['authority']==peer['authority'];assert settled['control']==control and settled['payload']==payload
   assert 'renamed, deleted or replaced while opening' in settled['rejection']
   n=settled['native'];assert not any(e['editorId']==control['editorId'] or e['modelId']==payload['modelId'] or e['uri']==olduri for e in n['runtimeIdentity']['nativeEditors']);assert olduri not in n['runtimeIdentity']['canonicalUris'];assert not any(m['modelId']==payload['modelId'] for m in n['models'])
   released=next(e for e in n['proofControls']['trace'] if e['id']==before['gate'] and e['event']=='released');installed=next(e for e in n['events'] if e['kind']=='commit' and e.get('operationId')==commit['operationId']);assert installed['at']<=released['at']
   wireentry=next(x for x in report['networkOperations'] if x['operationId']==commit['operationId']);wirepath=p/wireentry['artifactPath'];wire=load(wirepath);assert sha(wirepath)==wireentry['digest'];assert len(wire['operations'])==1 and wire['operations'][0]['kind']==action and wire['operations'][0]['fileId']==fid
   summary['widgets'].append({'action':action,'controlEditorId':control['editorId'],'acquiredModelId':payload['modelId'],'fileId':fid,'peerOperationId':commit['operationId'],'peerSequence':peer['authority']['head'],'visibleStaleRejection':settled['rejection'],'exactControlAndAcquiredModelRemoved':True,'sameAlicePeerCommitAt':installed['at'],'sameAliceReleaseAt':released['at']})
 runs.append(summary)
(out/'evidence-checks.json').write_text(json.dumps({'schemaVersion':1,'checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'Retained actual native after evidence only; no runtime operation','runs':runs,'sameSourceImagesAcrossRuns':allImages,'verifiedArtifacts':list(verified.values()),'architectureGateApproval':False},indent=2)+'\n');print(json.dumps({'runs':[{'run':r['run'],'overallExit':r['originalOverallExit'],'formatterVerified':True,'widgetCases':len(r['widgets'])} for r in runs],'verifiedArtifacts':len(verified),'runtimeOperationsByReviewer':0}))
