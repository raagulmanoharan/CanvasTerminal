#!/usr/bin/env python3
"""Planning evidence only: read exact Git objects/dependencies; write /tmp inventory."""
import hashlib
import json
from pathlib import Path
import subprocess

OUT = Path('/tmp/canvas-arch04-packet-39a22f5')
REPO = Path('/workspace/canvas-ide-integration')
RUNTIME = '8e6974217d9221b4913f21bf6ee43fb64746a36a'
SOURCE = '39a22f5a543c89a1972574bd86530177a6b80a8f'
PATCH = '50805979a8d4990c4ff0bb773a8018944769b3c3'
BUILDER = '355cae582fed508d790681314a895df871572516'
DEPS = Path('/workspace/canvas-ide-theia-collaboration/apps/theia/node_modules')
records = []

def digest(data):
    return hashlib.sha256(data).hexdigest()

def command(argv, cwd=REPO, acceptable=(0,)):
    result = subprocess.run(argv, cwd=cwd, capture_output=True)
    item = {'argv': argv, 'cwd': str(cwd), 'exitCode': result.returncode,
            'stdout': result.stdout.decode(), 'stderr': result.stderr.decode()}
    records.append(item)
    if result.returncode not in acceptable:
        raise RuntimeError(item)
    return result.stdout

runtime_paths = [
    'AGENTS.md', 'docs/build-specification.md', 'docs/architecture-contracts.md',
    'docs/source-protocol-v2.md', 'docs/proofs/ARCH-02-implementation-packet.md',
    'docs/proofs/ARCH-02-runtime-packet.md', 'docs/proofs/ARCH-03-fault-seams.md',
    'docs/proofs/ARCH-03-implementation-packet.md', 'evals/acceptance.v1.json',
    'packages/contracts/src/index.ts', 'packages/contracts/src/source-v2.ts',
    'packages/source-runtime/index.js', 'packages/source-runtime/index.d.ts',
    'packages/source-runtime/package.json', 'packages/source-runtime/package-lock.json',
    'services/source/src/authority.js', 'services/source/src/candidate.js',
    'services/source/src/cas.js', 'services/source/src/errors.js',
    'services/source/src/schema.sql', 'services/source/src/server.js',
    'services/source/src/projector.js', 'services/source/src/main.js',
    'services/source/package.json', 'services/source/package-lock.json',
    'services/source/Dockerfile', 'services/source/README.md',
    'packages/theia-source/src/browser/frontend-module.js',
    'packages/theia-source/src/browser/session.js',
    'packages/theia-source/src/browser/bulk.js',
    'packages/theia-source/src/browser/history.js',
    'packages/theia-source/src/browser/lifecycle.js',
    'packages/theia-source/src/browser/model.js',
    'packages/theia-source/src/browser/pending-store.js',
    'packages/theia-source/src/browser/publication.js',
    'packages/theia-source/src/browser/proof-controls.js',
    'packages/theia-source/package.json', 'apps/theia/package.json',
    'apps/theia/package-lock.json',
    'proofs/source-collaboration/gateway/gateway.mjs',
    'scripts/proofs/source-collaboration-build.mjs',
]
patch_paths = ['packages/contracts/src/patch-v2.ts',
               'packages/contracts/type-tests/patch-v2.ts',
               'packages/contracts/package.json', 'docs/patch-protocol-v2.md']
installed_paths = [
    'diff/package.json', 'diff/LICENSE', 'diff/lib/diff/base.js',
    'diff/lib/diff/array.js', '@theia/scm/package.json',
    '@theia/scm/src/browser/dirty-diff/diff-computer.ts',
    '@theia/workspace/package.json', '@theia/workspace/src/browser/diff-service.ts',
    '@theia/core/package.json', '@theia/core/src/common/resource.ts',
]
sources = []
for revision, paths in [(RUNTIME, runtime_paths), (PATCH, patch_paths)]:
    for path in paths:
        result = subprocess.run(['git', 'show', revision + ':' + path], cwd=REPO,
                                capture_output=True, check=True)
        data = result.stdout
        if not data:
            raise RuntimeError('Git-object stdout was unexpectedly empty: ' + path)
        sources.append({'kind': 'git_object', 'revision': revision, 'path': path,
                        'bytes': len(data), 'sha256': digest(data)})
for path in installed_paths:
    data = (DEPS / path).read_bytes()
    sources.append({'kind': 'installed_dependency', 'absolutePath': str(DEPS / path),
                    'path': path, 'bytes': len(data), 'sha256': digest(data)})

command(['git', 'diff', '--exit-code', '--name-only', SOURCE, RUNTIME, '--',
         'services/source/src', 'packages/source-runtime/index.js',
         'packages/source-runtime/index.d.ts'])
command(['git', 'diff', '--exit-code', '--name-only', BUILDER, PATCH, '--'] + patch_paths)
for location, expected in [(REPO, RUNTIME),
                           (Path('/workspace/canvas-ide-patch-contract'), BUILDER),
                           (Path('/workspace/canvas-ide-source-authority'), SOURCE)]:
    head = command(['git', 'rev-parse', 'HEAD'], location).decode().strip()
    if head != expected:
        raise RuntimeError(f'Unexpected observed worktree HEAD: {location}: {head}')
    if command(['git', 'status', '--short'], location):
        raise RuntimeError(f'Unexpected dirty planning input worktree: {location}')
git_version = command(['git', '--version']).decode().strip()
if not git_version.startswith('git version '):
    raise RuntimeError('Git version capture failed')
diff_version = json.loads((DEPS / 'diff/package.json').read_text())['version']
if diff_version != '5.2.2':
    raise RuntimeError('Different installed diff dependency')

previous_handoff = json.loads((OUT / 'handoff.json').read_text())
for item in previous_handoff['artifacts']:
    data = Path(item['path']).read_bytes()
    if digest(data) != item['sha256'] or len(data) != item['bytes']:
        raise RuntimeError('A preserved CID-006 artifact changed: ' + item['path'])
preserved = []
for name in ['CID-006-patch-v2-proposal.md', 'CID-006-patch-v2-proposal.v1.md',
             'CHANGELOG.md', 'handoff.json', 'handoff.v1.json', 'sources.json', 'sources.tsv']:
    data = (OUT / name).read_bytes()
    preserved.append({'path': str(OUT / name), 'bytes': len(data), 'sha256': digest(data)})

result = {
    'mode': 'planning_only', 'packetRevision': 2,
    'runtimeImplementationAuthorized': False,
    'runtimeRevision': RUNTIME, 'sourceServiceRevision': SOURCE,
    'acceptedPatchRevision': PATCH, 'patchBuilderRevision': BUILDER,
    'arch03PacketSha256': '757cf8b29f120e514cae6b022235451d20c00ca105b43ec176492a108fa1289d',
    'arch03Status': 'planning reviewed; runtime prerequisite remains unaccepted',
    'sources': sources, 'sourceCount': len(sources),
    'checks': records,
    'preservedProposalArtifacts': preserved,
    'dependencyObservation': {
        'gitVersion': git_version, 'installedDiffVersion': diff_version,
        'diffLockIntegrity': 'sha512-vtcDfH3TOjP8UekytvnHH1o1P4FcUdt4eQ1Y+Abap1tk/OB2MWQvcwS2ClCd1zuIhc3JKOx6p3kod8Vfys3E+A==',
        'futureRuntimeMustRecordActualGitBinaryAndObjectFormat': True,
    },
    'inspectionNotes': [
        'Only read-only repository/dependency inspection and /tmp planning artifacts were performed.',
        'No build, test, database, container, browser, fixture, provider or network operation was performed for this packet.',
        'One read used nonexistent source-frontend-module.js; rg resolved frontend-module.js. This was an inspection pathname error, not a product defect.',
        'An initial /tmp document patch failed context matching before applying; the corrected bounded patches succeeded.',
        'No additional public contract gap was found; exact ARCH-03 implementation symbols and accepted native fixes must be reconciled before runtime assignment.',
    ],
}
text = json.dumps(result, indent=2) + '\n'
(OUT / 'sources.arch04.v2.json').write_text(text)
print(json.dumps({'sourceCount': len(sources), 'checks': len(records),
                  'sha256': digest(text.encode()),
                  'path': str(OUT / 'sources.arch04.v2.json')}))
