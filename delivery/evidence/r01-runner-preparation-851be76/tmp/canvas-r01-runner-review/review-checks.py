#!/usr/bin/env python3
"""Independent R-01 preparation only; no fixture or --execute operations."""
from pathlib import Path
import hashlib
import json
import re
import subprocess

OUT = Path('/tmp/canvas-r01-runner-review')
REPO = Path('/workspace/canvas-ide-theia-collaboration')
REV = '532e91a33765b71cfa5955fb3b8dc8029b441afc'
Q = Path('/tmp/canvas-arch02-R01-preparation')
RUNNER = Path('/tmp/canvas-arch02-independent-R01.mjs')
RUNNER_HASH = '851be762f26a653cf20ea43cf1a05e01ebad16749ff2a8cb48f62e3a81edeee3'
CORE = Path('/tmp/canvas-arch02-independent-BUG060.mjs')
CORE_HASH = 'e0d87d4e1019f82df992cc56b29c789c349b579250957974f6200a1909ae389c'
inputs = []
commands = []
(OUT/'inputs').mkdir()
(OUT/'logs').mkdir()

def sha(data):
    return hashlib.sha256(data).hexdigest()

def retain(label, data, **metadata):
    target = OUT/'inputs'/label
    target.parent.mkdir(parents=True, exist_ok=True)
    assert not target.exists(), str(target)
    target.write_bytes(data)
    inputs.append({'snapshotPath':str(target), 'sha256':sha(data), 'bytes':len(data), **metadata})
    return data

def local(path, label):
    return retain(label, path.read_bytes(), kind='local_input', originalPath=str(path))

def command(name, argv, cwd=REPO, expected=0):
    assert '--execute' not in argv
    assert argv[0] in ['git', 'node', 'diff']
    result = subprocess.run(argv, cwd=cwd, capture_output=True, timeout=30)
    logs = {}
    for stream, value in [('stdout',result.stdout),('stderr',result.stderr)]:
        path = OUT/'logs'/(name+'.'+stream+'.log')
        path.write_bytes(value)
        logs[stream] = {'path':str(path), 'bytes':len(value), 'sha256':sha(value)}
    record = {'name':name,'argv':argv,'cwd':str(cwd),'exitCode':result.returncode,
              'expectedExitCode':expected,'signal':None if result.returncode>=0 else -result.returncode,**logs}
    commands.append(record)
    (OUT/'commands.partial.json').write_text(json.dumps(commands,indent=2)+'\n')
    assert result.returncode == expected, record
    return result.stdout

assert command('source-head-before',['git','rev-parse','HEAD']).decode().strip() == REV
assert command('source-status-before',['git','status','--short']) == b''

flat_bytes = local(Q/'runner-manifest.json','q/runner-manifest.json')
assert sha(flat_bytes) == 'd2e22828bef9079d934f9bd2eb737ca820e30f6c1351aeed8ea4e16ecf9c37de'
flat = json.loads(flat_bytes)
assert len(flat['artifacts']) == 28
seen = set()
for index,item in enumerate(flat['artifacts']):
    path = Path(item['path']); assert str(path) not in seen; seen.add(str(path))
    data = local(path,f'q/artifact-{index:02}/'+path.name)
    assert sha(data) == item['sha256'] and len(data) == item['bytes'], item
packet = json.loads((Q/'runner-preparation.json').read_bytes())
assert packet['sourceInterfaceCommit'] == REV
assert packet['integratedCandidate'] is None and packet['runtimeFixture'] is None
assert packet['executionStatus'] == 'not_run'
assert packet['requiredMatrixUnchanged'] == {'normalGroups':17,'actualMutants':9,'externalScratch':2}
for item in packet['artifacts']:
    assert item in flat['artifacts']

source_manifest = json.loads((Q/'source-manifest.json').read_bytes())
assert len(source_manifest['artifacts']) == 14
for index,item in enumerate(source_manifest['artifacts']):
    origin = item['origin']
    if origin['kind'] == 'git_blob':
        data = command(f'origin-{index:02}', ['git','show',origin['commit']+':'+origin['path']],cwd=Path(origin['repo']))
        retain('origin/git/'+origin['path'],data,kind='git_object',origin=origin)
    else:
        data = local(Path(origin['path']),'origin/installed/'+Path(item['path']).relative_to(Q/'installed').as_posix())
    assert data == Path(item['path']).read_bytes()
    assert sha(data) == item['sha256'] and len(data) == item['bytes']

for path in ['AGENTS.md','proofs/source-collaboration/adapter/README.md']:
    data = command('source-'+Path(path).stem,['git','show',REV+':'+path])
    retain('origin/git/'+path,data,kind='git_object',revision=REV,path=path)
for name,expected in [
    ('canvas-arch02-scratch-regressions.mjs','6fadcc802a92cf51fe3d975ad697ae706de5e5b87a5b902a3867df253bf42d86'),
    ('canvas-arch02-aggregate.mjs','b2518c5b967f151cba5692630ec1aead9e61627c712950e1100366da27ba925e'),
    ('canvas-arch02-acceptance-plan-v3.md','63e1a89a6721e89aa89657ebc1df9970f19735d825fe9922a9279546a4710f90'),
]:
    assert sha(local(Path('/tmp')/name,'matrix/'+name)) == expected

runner = RUNNER.read_bytes(); assert sha(runner) == RUNNER_HASH
core = CORE.read_bytes(); assert sha(core) == CORE_HASH
text = runner.decode(); normal_text = core.decode()
assert re.findall(r"await check\('(R01-\d\d)'", text) == ['R01-00','R01-01','R01-02']
assert not re.findall(r"await check\('(A02-\d\d)'", text)
assert re.findall(r"await check\('(A02-\d\d)'", normal_text) == [f'A02-{i:02}' for i in range(17)]
assert text.index("if(!flags.has('execute'))") < text.index('const state=JSON.parse')
assert "const variant='none'" in text
assert "assert.equal(beforeCreation.head,1" in text
assert "assert.equal(beforeCreation.manifest.length,13)" in text
assert "if(report.riskDisposition!=='unsafe_accepted_result')" in text
assert text.index("throw Error('R01_UNSAFE: genuine native rename") < text.index("diagnosticStage='fresh-current-state-control'")

node_version = command('node-version',['node','--version']).decode().strip()
assert node_version.startswith('v24.')
outputs={}
for name,path in [('runner',RUNNER),('core',CORE),('scratch',Path('/tmp/canvas-arch02-scratch-regressions.mjs')),
                  ('aggregate',Path('/tmp/canvas-arch02-aggregate.mjs'))]:
    command(name+'-syntax',['node','--check',str(path)])
    outputs[name]=json.loads(command(name+'-inert',['node',str(path)]))
assert outputs['runner']['executionStatus']=='not_run'
assert outputs['runner']['unchangedRequiredMatrix']=={'normal':17,'actualMutants':9,'externalScratch':2}
assert outputs['core']['executionStatus']=='not_run'
assert len(outputs['core']['preparedCoreGroups'])==17
assert len(outputs['core']['variantOracles'])==9
assert outputs['scratch']['status']=='not_run' and outputs['scratch']['cases']==['mode600','interrupt-cleanup']
assert outputs['aggregate']['status']=='not_run'
command('q-oracle-syntax',['node','--check',str(Q/'runner-oracle.test.mjs')])
command('q-oracle-self-check',['node','--test','--test-isolation=none',str(Q/'runner-oracle.test.mjs')])
command('v-observation-syntax',['node','--check',str(OUT/'observation-controls.test.mjs')])
command('v-observation-self-check',['node','--test','--test-isolation=none',str(OUT/'observation-controls.test.mjs')])
command('preserved-draft-to-final-diff',['diff','-u',str(OUT/'draft-observed.mjs'),str(RUNNER)],expected=1)
assert command('source-head-after',['git','rev-parse','HEAD']).decode().strip()==REV
assert command('source-status-after',['git','status','--short'])==b''
for item in inputs:
    if item['kind']=='local_input':
        assert sha(Path(item['originalPath']).read_bytes())==item['sha256'],item

result = {'schemaVersion':1,'kind':'independent_risk_runner_preparation_checks',
          'reviewer':'/root/source_contract','role':'V','result':'passed_static_and_inert_only',
          'sourceCommit':REV,'runnerSha256':RUNNER_HASH,'coreRunnerSha256':CORE_HASH,
          'qFlatManifestEntriesVerified':len(flat['artifacts']),'sourceOriginsVerified':14,
          'normalGroups':17,'actualMutants':9,'externalScratchCases':['mode600','interrupt-cleanup'],
          'nodeVersion':node_version,'commands':commands,'inputs':inputs,
          'qVerifierSelfChecks':10,'independentVerifierObservationControls':9,
          'runtimeExecuted':False,'sourceChanged':False,'architectureProofsVerified':[],
          'productReleaseGatesPassed':[],
          'limits':['No --execute, fixture, browser, Docker, database, or network operation.',
                    'Literal/synthetic oracle controls test only the verifier, not native product behavior.',
                    'Source component correctness remains SF separate responsibility; reviewed interface bytes bound here.',
                    'An authorized exclusive fresh integrated fixture remains required for the genuine native diagnostic.']}
(OUT/'checks.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'result':result['result'],'inputs':len(inputs),'commands':len(commands),
                  'path':str(OUT/'checks.json'),'sha256':sha((OUT/'checks.json').read_bytes())}))
