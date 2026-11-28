#!/usr/bin/env python3
"""Verify sealed Q artifacts by reading bytes only. Does not run codec or fixture."""
import base64
import hashlib
import json
import pathlib

ROOT=pathlib.Path(__file__).parent
Q=pathlib.Path('/tmp/canvas-arch02-3aacd7c-r01-q-evidence')
RUN=pathlib.Path('/tmp/canvas-arch02-3aacd7c-r01-run1')
read=lambda p:json.loads(pathlib.Path(p).read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
checks=[]
def check(name,ok,**data):
    checks.append({'name':name,'passed':bool(ok),**data})

dossier=read(Q/'dossier.json')
manifest=read(Q/'manifest.json')
observed=[]
for item in manifest['files']:
    p=pathlib.Path(item['path'])
    if not p.is_absolute():
        p=Q/p
    actual={'path':str(p),'exists':p.is_file(),'expectedSha256':item['sha256'],'expectedBytes':item['bytes']}
    if p.is_file():
        b=p.read_bytes()
        actual.update(actualSha256=sha(b),actualBytes=len(b))
    actual['passed']=actual.get('actualSha256')==item['sha256'] and actual.get('actualBytes')==item['bytes']
    observed.append(actual)
(ROOT/'q-sealed-artifact-checks.json').write_text(json.dumps(observed,indent=2)+'\n')
check('Q exact sealed manifest and dossier',sha((Q/'dossier.json').read_bytes())=='4605cfc18f3309f3e640dc81158257283d7ca6ca83e30628f2aec9b689c0a3d4' and
      sha((Q/'manifest.json').read_bytes())=='ec3671520d8d5be88eec856d7db8e8d4bb3c4c69c4a2407c0541263f3437c855' and
      len(observed)==manifest['fileCount']==125 and all(x['passed'] for x in observed),
      manifestSha256=sha((Q/'manifest.json').read_bytes()),dossierSha256=sha((Q/'dossier.json').read_bytes()),
      entries=len(observed),details='q-sealed-artifact-checks.json')

authority=read(RUN/'failure-authority.json')
state=read(RUN/'r01-race-unsafe-observation-state.json')
sql=read(Q/'final-sql-full-state.json')
mounts=read(Q/'final-mount-bytes.json')
replay=read(Q/'offline-replay.json')
comparison=read(RUN/'r01-race-comparison.json')
snapshot=base64.b64decode(sql['snapshotBase64'])
update=state['consistency']['snapshot']['update']
api=bytes(update if isinstance(update,list) else [update[str(i)] for i in range(len(update))])
check('retained actual SQL/API snapshot bytes',snapshot==api and len(snapshot)==9997 and
      sha(snapshot)==replay['sqlSnapshot']['sha256']=='45361d7885aa514b356fa2515b0aadbb3d9e1f1ef7401bc2a6cb375c7cdf1f4e',
      bytes=len(snapshot),sha256=sha(snapshot),note='Independent byte comparison; Q codec replay not rerun')
check('final full SQL authority unchanged',all(sql[k]==authority[k] for k in ['head','revision','manifest','manifestHash']) and
      [{k:c[k] for k in ['sequence','operationId','receipt','manifestHash']} for c in sql['commits']]==authority['commits'] and
      sql['projectionError'] is None and sql['projectionAck']['revision']==sql['revision'] and
      sql['projectionAck']['manifestHash']==sql['manifestHash'],head=sql['head'],revision=sql['revision'],
      manifestFiles=len(sql['manifest']),orderedCommits=len(sql['commits']),outbox=sql['outbox'])
mounted=[]
mount_ok=True
for f in sql['manifest']:
    a=base64.b64decode(mounts['source'][f['path']]['base64'])
    b=base64.b64decode(mounts['theia'][f['path']]['base64'])
    ok=a==b and len(a)==f['bytes'] and sha(a)==f['blob']
    if f['path'] in comparison['actualTexts']:
        ok=ok and a==comparison['actualTexts'][f['path']].encode()
    mount_ok=mount_ok and ok
    mounted.append({'path':f['path'],'bytes':len(a),'sha256':sha(a),'passed':ok})
check('all fifteen actual mounted byte captures',mount_ok and len(mounted)==15,observations=mounted)
replay_records=[]
for c,r in zip(sql['commits'],replay['orderedCommitReplay'],strict=True):
    actual=sha(base64.b64decode(c['updateBase64']))
    ok=(c['sequence']==r['sequence'] and c['operationId']==r['operationId'] and c['revisionId']==r['revisionId'] and
        actual==r['updateSha256'] and c['manifestHash']==r['manifestHash'])
    replay_records.append({'sequence':c['sequence'],'operationId':c['operationId'],'updateSha256':actual,'passed':ok})
replay_command_path=Q/'offline-replay-command.json'
replay_command=read(replay_command_path)
check('Q offline replay attribution and retained bytes',replay['result']=='passed' and len(replay_records)==5 and
      all(x['passed'] for x in replay_records) and replay_command['exitCode']==0,
      observations=replay_records,commandRecord=str(replay_command_path),actualExitCode=replay_command['exitCode'],
      attribution='Executed by Q on retained bytes only; reviewer inspected output and hashes, did not rerun')

report=read(RUN/'report.json')
codec=read(Q/'codec-identity.json')
codec_records=[]
for filename,expected in codec['files'].items():
    archive=pathlib.Path(codec['runtimeDirectory'])/filename
    retained=Q/('git-codec-'+filename.replace('.','-')+'.stdout')
    digest=sha(archive.read_bytes())
    ok=digest==expected['sha256']==report['verifierRuntime']['files'][filename] and archive.read_bytes()==retained.read_bytes()
    codec_records.append({'path':filename,'sha256':digest,'passed':ok})
check('actual verifier codec archive exact retained Git bytes',all(x['passed'] for x in codec_records),observations=codec_records,
      yjsVersion=report['verifierRuntime']['yjsVersion'],lib0Version=report['verifierRuntime']['lib0Version'])
command=read(Q/'execution-command.json')
release=read(Q/'fixture-release.json')
check('single failed primary command and explicit release',command['exitCode']==1 and dossier['command']['executions']==1 and
      command['runnerSha256']==report['runnerSha256'] and release['finalHead']==sql['head']==5 and
      release['finalRevision']==sql['revision'] and release['unchangedSinceFrozenRunnerFailure'] is True and
      release['noFurtherFixtureOperationsByQ'] is True and release['browsersClosedAndPidsAbsent'] is True,
      command=command,release=release)

output={'kind':'sealed_Q_artifact_integrity_review','fixtureOperationsByReviewer':False,'checks':checks,
        'pass':sum(x['passed'] for x in checks),'fail':sum(not x['passed'] for x in checks)}
(ROOT/'seal-checks.json').write_text(json.dumps(output,indent=2)+'\n')
print(json.dumps({'pass':output['pass'],'fail':output['fail'],'checks':[{k:c[k] for k in ['name','passed']} for c in checks]},indent=2))
raise SystemExit(0 if not output['fail'] else 1)
