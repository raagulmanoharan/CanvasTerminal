#!/usr/bin/env python3
"""Read-only review of retained inputs. Never touches runtime fixtures."""
import datetime
import hashlib
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).parent
COMMIT = '3aacd7c9f4d65d0cb23871e427033fc16919e762'
REPO = pathlib.Path('/workspace/canvas-ide-integration')
BUILD = REPO / '.local/arch02-build-3aacd7c'
CONTEXT = '2de7062b51d04a8105159ab482a3db9708986e4dc04d794d4d750e3be570f5fa'
results = []

def sha(data):
    return hashlib.sha256(data).hexdigest()

def check(name, ok, **observation):
    results.append({'name': name, 'passed': bool(ok), **observation})

def load(path):
    return json.loads(pathlib.Path(path).read_text())

for name in ('/tmp/canvas-r01-runner-review/manifest.json',
             '/tmp/canvas-arch02-R01-preparation/runner-manifest.json',
             '/tmp/canvas-arch02-composition-3aacd7c/artifact-manifest.json'):
    manifest_path = pathlib.Path(name)
    manifest = load(manifest_path)
    entries = []
    for item in manifest['artifacts']:
        path = pathlib.Path(item['path'])
        if not path.is_absolute():
            path = pathlib.Path(manifest.get('root', manifest_path.parent)) / path
        observed = {'path': str(path), 'exists': path.is_file(), 'expectedSha256': item['sha256']}
        if path.is_file():
            data = path.read_bytes()
            observed.update(bytes=len(data), actualSha256=sha(data))
        observed['passed'] = observed.get('actualSha256') == item['sha256'] and (
            'bytes' not in item or observed.get('bytes') == item['bytes'])
        entries.append(observed)
    label = manifest_path.parent.name
    (ROOT / (label+'-manifest-check.json')).write_text(json.dumps(entries, indent=2)+'\n')
    check('retained manifest '+label, all(x['passed'] for x in entries), entries=len(entries),
          manifestPath=name, manifestSha256=sha(manifest_path.read_bytes()),
          details=label+'-manifest-check.json')

build = load(BUILD / 'result.json')
manifest = load(BUILD / 'source-manifest.json')
calculated_context = sha(json.dumps(manifest['files'], separators=(',', ':'), ensure_ascii=False).encode())
check('build result exact manifest', build['manifest'] == manifest and manifest['commit'] == COMMIT and
      manifest['sourceUncommitted'] is False and manifest['contextSha256'] == CONTEXT == calculated_context,
      contextSha256=manifest['contextSha256'], calculatedContextSha256=calculated_context,
      fileCount=len(manifest['files']), resultSha256=sha((BUILD / 'result.json').read_bytes()),
      manifestSha256=sha((BUILD / 'source-manifest.json').read_bytes()))
check('build completed', build['completed'] is True and len(build['results']) == 3 and
      all(x['exitCode'] == 0 and x['rawExitCode'] == 0 and x['signal'] is None for x in build['results']),
      observed=[{key: r[key] for key in ('role', 'exitCode', 'rawExitCode', 'signal', 'finishedAt')}
                for r in build['results']], images=build['images'])
for r in build['results']:
    path = BUILD / ('Dockerfile.'+r['role']+'.used')
    check('used Dockerfile '+r['role'], path.is_file() and sha(path.read_bytes()) == r['dockerfile']['sha256'],
          path=str(path), sha256=sha(path.read_bytes()) if path.is_file() else None)

build_process = load('/tmp/canvas-arch02-build-3aacd7c-execution.json')
start_process = load('/tmp/canvas-arch02-start-3aacd7c-r01-execution.json')
check('root build retained process record', build_process['exitCode'] == 0 and build_process['commit'] == COMMIT,
      record=build_process)
check('root startup retained process record', start_process['exitCode'] == 0 and
      start_process['commit'] == COMMIT and start_process['variant'] == 'none' and
      start_process['imageOverrides'] == build['images'], record=start_process)

pins = load('/tmp/canvas-arch02-R01-preparation/runner-preparation.json')['artifacts']
source_pins = [(x['path'].split('/source/',1)[1], x['sha256']) for x in pins
               if '/source/packages/theia-source/src/browser/' in x['path']]
source_pins.append(('scripts/proofs/source-collaboration-build.mjs', manifest['buildRunnerSha256']))
source_checks = []
for index, (path, expected) in enumerate(source_pins):
    argv = ['git', '-C', str(REPO), 'show', COMMIT+':'+path]
    start = datetime.datetime.now(datetime.timezone.utc).isoformat()
    proc = subprocess.run(argv, capture_output=True)
    stem = 'git-source-'+str(index)
    (ROOT / (stem+'-stdout.bin')).write_bytes(proc.stdout)
    (ROOT / (stem+'-stderr.txt')).write_bytes(proc.stderr)
    command = {'argv':argv, 'startedAt':start, 'finishedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
               'actualExitCode':proc.returncode, 'stdout':stem+'-stdout.bin', 'stderr':stem+'-stderr.txt'}
    (ROOT / (stem+'-command.json')).write_text(json.dumps(command,indent=2)+'\n')
    item = {'path':path, 'expectedSha256':expected, 'gitBlobSha256':sha(proc.stdout),
            'worktreeSha256':sha((REPO/path).read_bytes()), 'actualExitCode':proc.returncode,
            'passed':proc.returncode == 0 and sha(proc.stdout) == expected == sha((REPO/path).read_bytes())}
    source_checks.append(item)
check('exact reviewed source pins', all(x['passed'] for x in source_checks), observations=source_checks)

foundation_path = pathlib.Path('/tmp/canvas-arch02-foundation-3aacd7c/result.json')
foundation = load(foundation_path)
log_path = pathlib.Path(foundation['artifacts'][0]['path'])
log_bytes = log_path.read_bytes()
log = log_bytes.decode()
totals = {key:int(re.findall(r'^(?:#|ℹ) '+key+r' (\d+)$',log,re.M)[-1]) for key in ('tests','pass','fail')}
check('root foundation retained result', foundation['commit'] == COMMIT and foundation['exitCode'] == 0 and
      totals == {'tests':79,'pass':79,'fail':0} and sha(log_bytes) == foundation['artifacts'][0]['sha256'],
      totals=totals, resultPath=str(foundation_path), resultSha256=sha(foundation_path.read_bytes()),
      logPath=str(log_path), logSha256=sha(log_bytes), attribution='Root execution; reviewer did not rerun')

output = {'kind':'retained_input_integrity_check', 'runtimeExecuted':False, 'checks':results,
          'pass':sum(x['passed'] for x in results), 'fail':sum(not x['passed'] for x in results)}
(ROOT/'read-checks.json').write_text(json.dumps(output,indent=2)+'\n')
print(json.dumps(output,indent=2))
raise SystemExit(0 if not output['fail'] else 1)
