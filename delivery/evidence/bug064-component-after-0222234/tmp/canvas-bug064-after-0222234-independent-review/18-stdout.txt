from pathlib import Path
import shutil
import json

source = Path('/workspace/canvas-ide-theia-collaboration/packages/theia-source')
native = Path('/tmp/canvas-bug061-builder-native/node_modules/@theia/monaco-editor-core')
base = Path('/tmp/canvas-bug061-builder-mutants')
cases = [
    ('response-only-capture', 'native rename captures before'),
    ('omit-second-file', 'native rename captures before'),
    ('refresh-reused-result', 'reused provider WorkspaceEdit'),
    ('omit-lazy-discovery', 'native lazy action retains discovery basis before-resolve'),
    ('swallow-lazy-guard', 'native stale lazy initiating state'),
    ('drop-conversion-transfer', 'native same-candidate lazy resolution accepts unrelated'),
    ('blanket-head-guard', 'unrelated committed changes after compute'),
    ('eager-eol-history', 'guarded EOL nested-flush staleness'),
]
paths = ['contrib/rename/browser/rename.js', 'contrib/codeAction/browser/codeAction.js', 'contrib/codeAction/common/types.js', 'contrib/editorState/browser/editorState.js']
def replace(path, before, after):
    text = path.read_text()
    if text.count(before) != 1:
        raise RuntimeError(f'Nonunique mutant anchor: {path}: {before}')
    path.write_text(text.replace(before, after))
for name, pattern in cases:
    case = base / name
    if case.exists():
        raise RuntimeError(f'Will not replace prior evidence: {case}')
    shutil.copytree(source, case / 'source', ignore=shutil.ignore_patterns('node_modules'))
    (case / 'source/node_modules').symlink_to('/workspace/canvas-ide-theia-collaboration/apps/theia/node_modules', target_is_directory=True)
    for path in paths:
        dest = case / 'native/esm/vs/editor' / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(native / 'esm/vs/editor' / path, dest)
    guard = case / 'source/src/browser/provider-edits.js'
    rename = case / 'native/esm/vs/editor/contrib/rename/browser/rename.js'
    types = case / 'native/esm/vs/editor/contrib/codeAction/common/types.js'
    if name == 'response-only-capture':
        replace(rename, 'const sourceCapture = sourceAdapter ? await sourceAdapter.beginWorkspaceEdit() : undefined;', 'const sourceCapture = undefined;')
        replace(rename, 'sourceAdapter.guardWorkspaceEdit(sourceCapture, result)', 'sourceAdapter.guardWorkspaceEdit(await sourceAdapter.beginWorkspaceEdit(), result)')
    elif name == 'omit-second-file':
        replace(guard, 'for (const path of paths) {', 'for (const path of [...paths].slice(0, 1)) {')
    elif name == 'refresh-reused-result':
        replace(guard, 'this.actionOwners = new WeakMap();', 'this.actionOwners = new WeakMap(); this.reusedResults = new WeakMap();')
        replace(guard, 'this.contexts.set(wrapped, context); this.contexts.set(wrapped.edits, context);', 'const old = this.reusedResults.get(result); if (old) this.contexts.get(old).captures = context.captures; this.reusedResults.set(result, wrapped);\n    this.contexts.set(wrapped, context); this.contexts.set(wrapped.edits, context);')
    elif name == 'omit-lazy-discovery':
        replace(guard, 'this.wrapWorkspaceEdit(next, edit, capture, checkOwner)', 'this.wrapWorkspaceEdit(next, edit, undefined, checkOwner)')
    elif name == 'swallow-lazy-guard':
        replace(types, 'const sourceCapture = sourceGuard ? await sourceGuard.beginResolve() : undefined;', 'let sourceCapture; try { sourceCapture = sourceGuard ? await sourceGuard.beginResolve() : undefined; } catch (error) { onUnexpectedExternalError(error); return this; }')
    elif name == 'drop-conversion-transfer':
        replace(guard, 'convert(input) { return this.transfer(input, Array.isArray(input) ? input : ResourceEdit.convert(input)); }', 'convert(input) { return Array.isArray(input) ? input : ResourceEdit.convert(input); }')
    elif name == 'blanket-head-guard':
        replace(guard, 'for (const capture of context.captures) {', "for (const capture of context.captures) { if (capture.files !== this.session.files) throw stale('Mutant blanket source head guard');")
    elif name == 'eager-eol-history':
        replace(case / 'source/src/browser/history.js', 'if (!checkFreshness) installHistory();', 'installHistory();')
    (case / 'case.json').write_text(json.dumps({'name': name, 'testNamePattern': pattern, 'boundary': 'controlled component negative control only'}, indent=2) + '\n')
(base / 'cases.json').write_text(json.dumps(cases, indent=2) + '\n')
print(json.dumps({'preparedCases': len(cases), 'path': str(base)}))
