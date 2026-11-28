#!/usr/bin/env python3
"""Independent preparation checks only. Never pass --execute or access a fixture."""
from pathlib import Path
import hashlib
import json
import re
import subprocess

OUT = Path('/tmp/canvas-bug060-runner-review')
REPO = Path('/workspace/canvas-ide-theia-collaboration')
REV = '2924eb7e68c5c903ff90c34e4528cb242c50655d'
BASE = Path('/tmp/canvas-arch02-independent-BUG059-corrected-v2.mjs')
CANDIDATE = Path('/tmp/canvas-arch02-independent-BUG060.mjs')
EXPECTED_BASE = 'dc4da2bb6364bc5c9416a5273d5055af1078d792e414c2cff935f5152a861d80'
EXPECTED_CANDIDATE = 'e0d87d4e1019f82df992cc56b29c789c349b579250957974f6200a1909ae389c'
inputs = []
commands = []
(OUT/'inputs').mkdir()
(OUT/'logs').mkdir()

def sha(data):
    return hashlib.sha256(data).hexdigest()

def retain(label, data, **metadata):
    target = OUT/'inputs'/label
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    result = {'snapshotPath':str(target), 'bytes':len(data), 'sha256':sha(data), **metadata}
    inputs.append(result)
    return data

def local(path, label=None):
    return retain(label or path.name, path.read_bytes(), kind='local_input', originalPath=str(path))

def git(path):
    result = subprocess.run(['git','show',REV+':'+path], cwd=REPO, capture_output=True, check=True)
    assert result.stdout, 'Git-object capture must not be silently empty: '+path
    return retain('source/'+path,result.stdout,kind='git_object',revision=REV,path=path)

def command(name, argv, expected=0):
    assert '--execute' not in argv
    result = subprocess.run(argv, cwd=REPO, capture_output=True, timeout=30)
    stdout = OUT/'logs'/(name+'.stdout.log')
    stderr = OUT/'logs'/(name+'.stderr.log')
    stdout.write_bytes(result.stdout); stderr.write_bytes(result.stderr)
    record = {'name':name,'argv':argv,'cwd':str(REPO),'exitCode':result.returncode,
              'expectedExitCode':expected,'signal':None if result.returncode>=0 else -result.returncode,
              'stdout':{'path':str(stdout),'bytes':len(result.stdout),'sha256':sha(result.stdout)},
              'stderr':{'path':str(stderr),'bytes':len(result.stderr),'sha256':sha(result.stderr)}}
    commands.append(record)
    (OUT/'commands.partial.json').write_text(json.dumps(commands,indent=2)+'\n')
    assert result.returncode==expected, record
    return result.stdout

base = local(BASE)
candidate = local(CANDIDATE)
assert sha(base)==EXPECTED_BASE
assert sha(candidate)==EXPECTED_CANDIDATE
prior_packet = json.loads(local(Path('/tmp/canvas-arch02-BUG059-correction-preparation-v2.json')))
for name in ['canvas-arch02-scratch-regressions.mjs', 'canvas-arch02-aggregate.mjs',
             'canvas-arch02-acceptance-plan-v3.md']:
    data = local(Path('/tmp')/name)
    expected = next(x for x in prior_packet['artifacts'] if x['path']=='/tmp/'+name)
    assert sha(data)==expected['sha256'] and len(data)==expected['bytes']
local(Path('/tmp/canvas-arch02-BUG060-continuity.json'))
packet_bytes = local(Path('/tmp/canvas-arch02-BUG060-preparation.json'))
assert sha(packet_bytes)=='b50cfb32da0ad83bfaabc26240304961e8c6a89080f8cc967536e1c83c209f06'
packet = json.loads(packet_bytes)
assert packet['sourceInterfaceCommit']==REV and packet['integratedRuntimeCandidate'] is None
for item in [packet['diff'],*packet['artifacts']]:
    data=local(Path(item['path']),'q-packet/'+Path(item['path']).name)
    assert sha(data)==item['sha256'] and len(data)==item['bytes']

text = candidate.decode()
start = text.index('async function publicWorkspaceEditVersionRegression(){')
end = text.index("try {\n  await check('A02-00'",start)
reconstructed = text[:start]+text[end:]
invocation = '    const publicWorkspaceEditVersion=await publicWorkspaceEditVersionRegression();\n'
assert reconstructed.count(invocation)==1
reconstructed = reconstructed.replace(invocation,'',1)
old = 'compoundError,publicWorkspaceEditVersion};'
assert reconstructed.count(old)==1
reconstructed = reconstructed.replace(old,'compoundError};',1)
assert reconstructed.encode()==base
normal_groups = re.findall(r"await check\('(A02-\d\d)'",text)
assert normal_groups==[f'A02-{i:02}' for i in range(17)]
helper = text[start:end]
assert 'const compoundBefore=database()' in reconstructed
assert text.index('const compoundBefore=database()') < text.index(invocation)

source_paths = [
    'AGENTS.md','packages/theia-source/src/browser/frontend-module.js',
    'packages/theia-source/src/browser/proof-controls.js',
    'packages/theia-source/src/browser/bulk.js',
    'packages/theia-source/src/browser/session.js',
    'packages/theia-source/src/browser/publication.js',
    'packages/theia-source/src/browser/history.js',
    'packages/theia-source/src/browser/model.js',
    'packages/theia-source/src/browser/proof-observer.js',
    'packages/theia-source/patches/manifest.json',
    'packages/theia-source/patches/generate.mjs',
    'proofs/source-collaboration/adapter/proof-extension/extension.cjs',
    'proofs/source-collaboration/adapter/README.md',
    'proofs/source-collaboration/adapter/evidence/BUG-060-gate-author.json',
]
source_data = {path:git(path) for path in source_paths}
for item in packet['artifacts']:
    if 'repositoryPath' in item:
        assert item['commit']==REV
        assert source_data[item['repositoryPath']]==Path(item['path']).read_bytes()
author = json.loads(source_data['proofs/source-collaboration/adapter/evidence/BUG-060-gate-author.json'])
for relative,expected in author['hashes'].items():
    path='packages/theia-source/'+relative
    data=source_data[path] if path in source_data else git(path)
    assert sha(data)==expected
for name,expected in author['artifacts'].items():
    data=git('proofs/source-collaboration/adapter/evidence/'+name)
    assert sha(data)==expected

manifest = json.loads(source_data['packages/theia-source/patches/manifest.json'])
dependencies = [
    ('@theia/plugin-ext','src/main/browser/text-editors-main.ts'),
    ('@theia/plugin-ext','lib/main/browser/text-editors-main.js'),
    ('@theia/plugin-ext','src/plugin/text-editors.ts'),
    ('@theia/plugin-ext','src/plugin/type-converters.ts'),
    ('@theia/plugin-ext','lib/plugin/type-converters.js'),
    ('@theia/plugin-ext','src/main/browser/languages-main.ts'),
    ('@theia/plugin-ext','lib/main/browser/languages-main.js'),
    ('@theia/monaco-editor-core','esm/vs/editor/browser/services/bulkEditService.js'),
]
for package,path in dependencies:
    full=REPO/'apps/theia/node_modules'/package/path
    data=local(full,'installed/'+package+'/'+path)
    entry=next((item for item in manifest['files'] if item['package']==package and item['path']==path),None)
    if entry is not None:
        assert sha(data)==entry['afterSha256']

assert command('source-head',['git','rev-parse','HEAD']).decode().strip()==REV
assert command('source-status-before',['git','status','--short'])==b''
node_version=command('node-version',['node','--version']).decode().strip()
assert node_version.startswith('v24.'),node_version
outputs={}
for label,path in [('baseline',BASE),('candidate',CANDIDATE),
                   ('scratch',Path('/tmp/canvas-arch02-scratch-regressions.mjs')),
                   ('aggregator',Path('/tmp/canvas-arch02-aggregate.mjs'))]:
    command(label+'-syntax',['node','--check',str(path)])
    outputs[label]=json.loads(command(label+'-inert',['node',str(path)]))
assert outputs['baseline']==outputs['candidate']
assert outputs['candidate']['executionStatus']=='not_run'
assert outputs['candidate']['preparedCoreGroups']==normal_groups
assert len(outputs['candidate']['variantOracles'])==9
assert outputs['scratch']['status']=='not_run'
assert outputs['scratch']['cases']==['mode600','interrupt-cleanup']
assert outputs['aggregator']['status']=='not_run'
command('bounded-runner-diff',['diff','-u',str(BASE),str(CANDIDATE)],expected=1)
assert command('source-status-after',['git','status','--short'])==b''
for item in inputs:
    if item['kind']=='local_input':
        assert sha(Path(item['originalPath']).read_bytes())==item['sha256'],item

result={
    'schemaVersion':1,'kind':'independent_runner_preparation_checks','reviewer':'/root/source_contract',
    'role':'V','result':'passed_static_and_inert_only','sourceCommit':REV,
    'runnerSha256':EXPECTED_CANDIDATE,'baselineSha256':EXPECTED_BASE,
    'allPriorRunnerBytesReconstructed':True,'normalGroups':normal_groups,
    'actualMutantRequirements':list(outputs['candidate']['variantOracles']),
    'externalScratchRequirements':outputs['scratch']['cases'],
    'nodeVersion':node_version,'commands':commands,'inputs':inputs,
    'runtimeExecuted':False,'architectureProofsVerified':[],'productReleaseGatesPassed':[],
    'limits':['No --execute invocation, fixture, Docker, database, browser or network operation.',
              'Installed dependency hashes support static API inspection; source mapping and gate component review belongs separately to SF.',
              'These checks qualify runner preparation only; future exact integrated native execution remains required.'],
}
(OUT/'checks.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({'result':result['result'],'inputs':len(inputs),'commands':len(commands),
                  'normalGroups':len(normal_groups),'mutants':len(outputs['candidate']['variantOracles']),
                  'scratch':len(outputs['scratch']['cases']),'path':str(OUT/'checks.json'),
                  'sha256':sha((OUT/'checks.json').read_bytes())}))
