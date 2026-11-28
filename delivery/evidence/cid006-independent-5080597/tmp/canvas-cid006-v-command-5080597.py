import hashlib, json, pathlib, subprocess
root = pathlib.Path('/workspace/canvas-ide')
expected = '50805979a8d4990c4ff0bb773a8018944769b3c3'
approved = '355cae582fed508d790681314a895df871572516'
def git(*args):
    return subprocess.check_output(['git', *args], cwd=root)
head = git('rev-parse', 'HEAD').decode().strip()
status = git('status', '--short').decode()
assert head == expected, (head, expected)
assert status == '', status
manifest_bytes = (root / 'proofs/contracts/patch-v2/evidence/manifest.json').read_bytes()
manifest_hash = hashlib.sha256(manifest_bytes).hexdigest()
assert manifest_hash == 'c01295e58c25a26d81ea0d8be7bc7df84eb72ac9d3cf4fb8c0634b6c448fe4c5'
inputs = json.loads(manifest_bytes)['testedInputs']
assert len(inputs) == 69, len(inputs)
for entry in inputs:
    name = entry['file']
    current = (root / name).read_bytes()
    integrated = git('show', expected + ':' + name)
    prior = git('show', approved + ':' + name)
    assert current == integrated == prior, name
    assert hashlib.sha256(current).hexdigest() == entry['sha256'], name
scopes = ['packages/contracts', 'docs/patch-protocol-v2.md', 'docs/architecture-contracts.md', 'docs/source-protocol-v2.md', 'proofs/contracts/patch-v2']
scoped_diff = git('diff', '--name-only', approved, expected, '--', *scopes).decode()
assert scoped_diff == '', scoped_diff
subprocess.run(['git', 'diff', '--check', approved, expected, '--', *scopes], cwd=root, check=True)
print(json.dumps({'result': 'passed', 'integratedCommit': head, 'approvedCommit': approved, 'workingTreeClean': True, 'testedInputsMatched': len(inputs), 'scopedDiff': [], 'diffCheckPassed': True, 'manifestSha256': manifest_hash}, sort_keys=True))
