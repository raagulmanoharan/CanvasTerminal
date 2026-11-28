#!/usr/bin/env python3
"""Independent read-only validation of actual retained failure, not a product test."""
import hashlib
import json
import pathlib

ROOT = pathlib.Path(__file__).parent
RUN = pathlib.Path('/tmp/canvas-arch02-3aacd7c-r01-run1')
Q = pathlib.Path('/tmp/canvas-arch02-3aacd7c-r01-q-evidence')
COMMIT = '3aacd7c9f4d65d0cb23871e427033fc16919e762'
CONTEXT = '2de7062b51d04a8105159ab482a3db9708986e4dc04d794d4d750e3be570f5fa'
RUNNER = '851be762f26a653cf20ea43cf1a05e01ebad16749ff2a8cb48f62e3a81edeee3'
checks = []

def load(n):
    return json.loads((RUN/n).read_text())

def sha(b):
    return hashlib.sha256(b).hexdigest()

def check(n, ok, **data):
    checks.append({'name': n, 'passed': bool(ok), **data})

def files(authority):
    return {x['path']:x for x in authority['manifest']}

def model(state, principal, path):
    return next(x for x in state['clients'][principal]['native']['models'] if x['uri'] == uri(path))

def doc(state, principal, path):
    return next(x for x in state['clients'][principal]['plugin']['documents'] if x['path'] == path)

def uri(path):
    return 'file:///workspace/repo/'+path

report = load('report.json')
build = json.loads(pathlib.Path('/workspace/canvas-ide-integration/.local/arch02-build-3aacd7c/result.json').read_text())
check('exact run provenance', report['testedCommit'] == report['finalCommit'] == COMMIT and
      report['sourceDirty'] is False and report['sourceDirtyAfter'] is False and
      report['sourceContextSha256'] == CONTEXT and report['runnerSha256'] == RUNNER == sha((RUN/'runner.mjs').read_bytes()) and
      all(report['images'][r]['id'] == image['id'] and report['images'][r]['commit'] == COMMIT and
          report['images'][r]['contextSha256'] == CONTEXT for r,image in build['images'].items()),
      commit=report['testedCommit'], runId=report['runId'], runnerSha256=report['runnerSha256'],
      contextSha256=report['sourceContextSha256'], reportSha256=sha((RUN/'report.json').read_bytes()))
check('actual failed diagnostic', report['result'] == 'failed' and report['riskDisposition'] == 'unsafe_accepted_result' and
      [(x['id'],x['result']) for x in report['checks']] == [('R01-00','passed'),('R01-01','passed'),('R01-02','failed')] and
      report['positiveControlPassed'] is True and not report['browserErrors'] and
      not report.get('captureErrors') and not report.get('cleanupErrors'),
      checks=[{'id':x['id'],'result':x['result']} for x in report['checks']],
      failure=report['failure'], browserErrors=report['browserErrors'],
      captureErrors=report.get('captureErrors',[]), cleanupErrors=report.get('cleanupErrors',[]))
check('no gate qualification', all(report[k] == [] for k in
      ['architectureProofsVerified','productReleaseGatesPassed','normalGroupsQualified','mutantsQualified','scratchQualified']),
      requiredMatrix=report['unchangedRequiredMatrix'])

nonce = report['nonce']
definition = f'src/qa-r01-{nonce}-definition.ts'
consumer = f'src/qa-r01-{nonce}-consumer.ts'
paths = [definition,consumer]
def name(kind):
    return f'qRename{kind}_{nonce}'
def fixture(symbol):
    return {definition:f'export function {symbol}(value: number): number {{\n  return value + 1;\n}}\n',
            consumer:f'import {{ {symbol} }} from "./qa-r01-{nonce}-definition";\nexport const qRenameUse_{nonce} = {symbol}(41);\n'}
original = fixture(name('Original'))
current = fixture(name('Current'))
prefix = f'// R01_PEER_{nonce}_'+'P'*256+'\n'
peer_text = {**current,consumer:prefix+current[consumer]}
intended = fixture(name('Raced'))
intended[consumer] = prefix+intended[consumer]
initial = load('r01-initial-state.json')
positive = load('r01-positive-state.json')
peer = load('r01-peer-state.json')
unsafe = load('r01-race-unsafe-observation-state.json')
comparison = load('r01-race-comparison.json')
held = load('r01-race-held.json')
before_release = load('r01-before-release.json')
positive_held = load('r01-positive-held.json')
before = load('bootstrap-consistency.json')['db']

def verify_commit(label, before, expected_paths=None):
    c = load(label+'-commit.json')
    raw_req = (RUN/c['request']['artifactPath']).read_bytes()
    raw_res = (RUN/c['response']['artifactPath']).read_bytes()
    wire = json.loads(raw_req)
    response = json.loads(raw_res)
    receipt = response['value']
    authority = c['authority']
    ok = sha(raw_req) == c['request']['digest'] and wire == c['wire'] and wire['operationId'] == c['operationId']
    ok = ok and sha(raw_res) == c['response']['sha256'] and response['ok'] is True and c['response']['status'] == 200
    ok = ok and receipt == c['response']['receipt'] and receipt['durability'] == 'committed'
    ok = ok and authority['head'] == before['head']+1 and receipt['revision'] == authority['revision']
    ok = ok and len(authority['commits']) == len(before['commits'])+1 and authority['commits'][:-1] == before['commits']
    ok = ok and authority['commits'][-1]['receipt'] == receipt and authority['commits'][-1]['operationId'] == c['operationId']
    ok = ok and c['capturedOperationIds'] == [c['operationId']]
    old_files, new_files = files(before),files(authority)
    if expected_paths is not None:
        affected = {old_files[p]['id'] for p in expected_paths}
        ok = ok and len(wire['operations']) == 1 and wire['operations'][0]['kind'] == 'edit'
        ok = ok and set(wire['operations'][0]['fileIds']) == affected and len(old_files) == len(new_files)
        for path,old in old_files.items():
            new = new_files[path]
            if path not in expected_paths:
                ok = ok and old == new
            else:
                ok = ok and new['version'] == old['version']+1 and all(old[k] == new[k] for k in
                       ['id','path','encoding','eol','eolRevision','utf8Bom','executable'])
    check(label+' actual request receipt SQL',ok,operationId=c['operationId'],head=authority['head'],
          receipt=receipt,requestSha256=sha(raw_req),responseSha256=sha(raw_res),
          preconditions=wire.get('preconditions'),manifestHash=authority['manifestHash'])
    return c

creation = verify_commit('r01-created',before)
check('dedicated creation only', before['head'] == 1 and len(before['manifest']) == 13 and
      len(creation['authority']['manifest']) == 15 and
      len(creation['wire']['operations']) == 2 and all(x['kind'] == 'create' for x in creation['wire']['operations']) and
      {x['path'] for x in creation['wire']['operations']} == set(paths) and
      all(files(creation['authority'])[p] == f for p,f in files(before).items()))
positive_commit = verify_commit('r01-positive',creation['authority'],paths)
peer_commit = verify_commit('r01-peer',positive_commit['authority'],[consumer])
race_commit = verify_commit('r01-race-accepted',peer_commit['authority'],paths)

def verify_state(label,state,texts,commit):
    ok = state['authority'] == state['consistency']['db'] == commit['authority']
    fs = files(state['authority'])
    observations = []
    for path,text in texts.items():
        f = fs[path]
        mounted = state['mounted'][path]
        digest = sha(text.encode())
        ok = ok and mounted['text'] == text and mounted['sourceSha256'] == mounted['theiaSha256'] == f['blob'] == digest
        ok = ok and mounted['bytes'] == f['bytes'] == len(text.encode())
        for principal in ['alice','bob']:
            c = state['clients'][principal]
            n = c['native']
            m,d = model(state,principal,path),doc(state,principal,path)
            ok = ok and n['revision'] == state['authority']['revision'] and n['online'] and n['initialized'] and not n['pending'] and not n['draft'] and not n['fault']
            ok = ok and m['fileId'] == f['id'] and m['text'] == text and m['eol'] == '\n' and m['dirty'] is False
            ok = ok and d['text'] == text and d['uri'] == uri(path) and d['eol'] == 1 and d['languageId'] == 'typescript'
            ok = ok and d['isDirty'] is False and d['isClosed'] is False and m['version'] == d['version']
            ok = ok and any(x.get('kind') == 'commit' and x.get('operationId') == commit['operationId'] and
                           x.get('sequence') == state['authority']['head'] for x in n['events'])
            ok = ok and any(x['id'] == state['authority']['revision']['id'] for x in n['publication'])
            observations.append({'principal':principal,'path':path,'fileId':f['id'],'sourceVersion':f['version'],
                                 'nativeModelId':m['modelId'],'nativeVersion':m['version'],'pluginVersion':d['version'],
                                 'sha256':digest,'dirty':m['dirty']})
    check(label+' SQL mounts native plugin',ok,observations=observations)

verify_state('initial',initial,original,creation)
verify_state('positive',positive,current,positive_commit)
verify_state('peer',peer,peer_text,peer_commit)
verify_state('unsafe',unsafe,comparison['actualTexts'],race_commit)

def offsets(text,range):
    lines=text.split('\n')
    def pos(line,column):
        assert 1 <= line <= len(lines) and 1 <= column <= len(lines[line-1])+1
        return sum(len(x)+1 for x in lines[:line-1])+column-1
    return pos(range['startLineNumber'],range['startColumn']),pos(range['endLineNumber'],range['endColumn'])

gate = held['gate']
check('actual native rename and held payload',gate['payload'] == before_release['gate']['payload'] == comparison['raceOutcome']['payload'] and
      gate['payload']['sourceRevision'] == positive['authority']['revision'] and
      load('r01-race-raw-held.json')['actualOldName'] == name('Current') and
      load('r01-positive-raw-held.json')['actualOldName'] == name('Original') and
      len(gate['payload']['edits']) == 3 and all(e['versionId'] is None and e['modelVersion'] == 2 for e in gate['payload']['edits']),
      actualVersionIds=[e['versionId'] for e in gate['payload']['edits']],
      sourceBasis=gate['payload']['sourceRevision'], nativeModelVersions=[e['modelVersion'] for e in gate['payload']['edits']])
counterfactual,selected = {},{}
for path in paths:
    edits = [e for e in gate['payload']['edits'] if e['uri'] == uri(path)]
    spans = [(offsets(peer_text[path],e['range']),e['text']) for e in edits]
    selected[path] = [peer_text[path][a:b] for (a,b),_ in spans]
    counterfactual[path] = peer_text[path]
    for (a,b),replacement in sorted(spans,reverse=True):
        counterfactual[path] = counterfactual[path][:a]+replacement+counterfactual[path][b:]
check('independent intended and stale calculations',intended == comparison['intended'] and
      counterfactual == comparison['actualTexts'] == comparison['counterfactual'] and intended != counterfactual,
      selectedAfterPeer=selected, actualSha256={p:sha(v.encode()) for p,v in comparison['actualTexts'].items()},
      intendedSha256={p:sha(v.encode()) for p,v in intended.items()})
check('peer only causal transition',all(model(peer,p,definition) == model(positive,p,definition) and
      doc(peer,p,definition) == doc(positive,p,definition) for p in ['alice','bob']) and
      peer['authority'] == before_release['peer']['authority'] and
      [e['principal'] for e in report['networkOperations']] == ['alice','alice','bob','alice'],
      networkOperations=report['networkOperations'],
      sourceVersionsBefore={p:files(positive['authority'])[p]['version'] for p in paths},
      sourceVersionsAfterPeer={p:files(peer['authority'])[p]['version'] for p in paths},
      admittedPreconditions=race_commit['wire']['preconditions'])

callback_summary = {}
callback_ok = True
for principal in ['alice','bob']:
    native=unsafe['callbacks'][principal]['native']
    plugin=unsafe['callbacks'][principal]['plugin']['events']
    identities=unsafe['identities'][principal]
    callback_ok = callback_ok and all(x['sameYText'] and x['sameDocument'] and x['sameHistory'] for x in identities)
    for path,text in comparison['actualTexts'].items():
        callback_ok = callback_ok and next(x for x in native[-1] if x['uri']==uri(path))['text'] == text
        callback_ok = callback_ok and next(x for x in plugin[-1]['documents'] if x['path']==path)['text'] == text
    callback_summary[principal] = {'nativeSnapshots':len(native),'pluginEvents':len(plugin),
                                    'identitiesRetained':all(x['sameYText'] and x['sameDocument'] and x['sameHistory'] for x in identities)}
check('retained callback observations and identities',callback_ok,observations=callback_summary,
      limit='Last observed snapshots checked; does not qualify full atomic-publication matrix')
check('final authority and no recovery',load('failure-authority.json') == race_commit['authority'] == load('failure-final-consistency.json')['db'] and
      report['finding']['freshRecoveryAttempted'] is False and report['activeGateId'] is None and
      len(report['networkOperations']) == 4 and not list(RUN.glob('r01-recovery*')),
      finalHead=race_commit['authority']['head'],finalRevision=race_commit['authority']['revision'])

provider=load('r01-positive-provider.json')
check('actual curated provider runtime attribution', provider['extension']['id'] == 'vscode.typescript-language-features' and
      provider['extension']['version'] == '1.108.2' and provider['runtime']['version'] == '5.9.3' and
      provider['buildContext'] == CONTEXT and provider['imageId'] == build['images']['theia']['id'] and
      len(provider['processes']) > 0,extension=provider['extension'],runtime=provider['runtime'],
      processes=provider['processes'],attributionLimit=provider['attributionLimit'])

output={'kind':'independent_retained_runtime_failure_review','runtimeExecutedByReviewer':False,
        'expectedProductDisposition':'unsafe_accepted_result','checks':checks,
        'pass':sum(x['passed'] for x in checks),'fail':sum(not x['passed'] for x in checks)}
(ROOT/'outcome-checks.json').write_text(json.dumps(output,indent=2)+'\n')
print(json.dumps({'classification':output['expectedProductDisposition'],'pass':output['pass'],'fail':output['fail'],
                  'checks':[{'name':c['name'],'passed':c['passed']} for c in checks]},indent=2))
raise SystemExit(0 if not output['fail'] else 1)
