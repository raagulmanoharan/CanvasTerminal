import pathlib, subprocess, shutil, hashlib, json, os
root=pathlib.Path('/tmp/canvas-bug058-independent'); repo=pathlib.Path('/workspace/canvas-ide-theia-collaboration'); deps=repo/'apps/theia/node_modules'
commit='e1ba5975257f20c8b46b0a2e5b3602a1c457b08e'; baseline='97da066d6ad37fc5c1cc7cb82c8ccb414c129421'
sha=lambda data:hashlib.sha256(data).hexdigest()
def git(path, ref=commit): return subprocess.check_output(['git','show',f'{ref}:{path}'],cwd=repo)
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True).strip()==commit
assert not subprocess.check_output(['git','status','--porcelain'],cwd=repo,text=True)
files=['packages/theia-source/package.json','packages/theia-source/src/browser/bulk.js','packages/theia-source/src/common/positions.js','packages/theia-source/test/public-workspace-eol.test.mjs']
manifest=json.loads(git('packages/theia-source/patches/manifest.json')); prior=json.loads(git('packages/theia-source/patches/manifest.json',baseline))
old={(x['package'],x['path']):x for x in prior['files']}; unchanged=0; reconstructed=[]
for x in manifest['files']:
    key=(x['package'],x['path']); data=(deps/x['package']/x['path']).read_bytes(); assert sha(data)==x['afterSha256']
    if key in old: assert x==old[key]; unchanged+=1
    else:
        source=pathlib.Path('/tmp/canvas-source-audit')/x['package'].replace('@','').replace('/','-')/'package'/x['path']; before=source.read_bytes(); assert sha(before)==x['beforeSha256']; out=before.decode()
        for change in x['replacements']:
            assert out.count(change['before'])==1; out=out.replace(change['before'],change['after'])
        assert out.encode()==data
        reconstructed.append({'path':x['path'],'source':str(source),'beforeSha256':sha(before),'afterSha256':sha(data)})
for mode in ['before','after']:
    dest=root/mode; dest.mkdir(); (dest/'package.json').write_text('{"type":"module"}\n'); modules=dest/'node_modules'; modules.mkdir()
    for entry in deps.iterdir():
        if entry.name=='@theia':
            (modules/'@theia').mkdir()
            for child in entry.iterdir():
                target=modules/'@theia'/child.name
                if child.name=='plugin-ext': shutil.copytree(child,target,symlinks=True)
                else: target.symlink_to(child,target_is_directory=child.is_dir())
        elif not entry.name.startswith('.'):
            (modules/entry.name).symlink_to(entry,target_is_directory=entry.is_dir())
    for file in files:
        target=dest/file; target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(git(file)); assert (repo/file).read_bytes()==target.read_bytes()
    if mode=='before':
        for rec in reconstructed:
            (modules/'@theia/plugin-ext'/rec['path']).write_bytes(pathlib.Path(rec['source']).read_bytes())
# Snapshot exact source references that support the adjacent version investigation.
review=pathlib.Path('/tmp/canvas-workspace-version-review'); (review/'source').mkdir()
references=[]
for rel in ['@theia/plugin-ext/src/plugin/text-editors.ts','@theia/plugin-ext/lib/plugin/text-editors.js','@theia/plugin-ext/src/plugin/type-converters.ts','@theia/plugin-ext/lib/plugin/type-converters.js','@theia/plugin-ext/src/main/browser/text-editors-main.ts','@theia/plugin-ext/lib/main/browser/text-editors-main.js','@theia/plugin-ext/src/main/browser/languages-main.ts','@theia/plugin-ext/lib/main/browser/languages-main.js','@theia/plugin-ext/src/common/plugin-api-rpc.ts','@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js']:
    p=deps/rel; dest=review/'source'/rel; dest.parent.mkdir(parents=True,exist_ok=True); dest.write_bytes(p.read_bytes()); references.append({'source':str(p),'snapshot':str(dest),'sha256':sha(p.read_bytes())})
for rel in ['packages/theia-source/src/browser/bulk.js','packages/theia-source/src/browser/session.js','packages/theia-source/src/common/positions.js']:
    p=repo/rel; dest=review/'source'/rel; dest.parent.mkdir(parents=True,exist_ok=True); dest.write_bytes(git(rel)); references.append({'source':str(p),'snapshot':str(dest),'sha256':sha(dest.read_bytes())})
setup={'candidate':commit,'baseline':baseline,'clean':True,'nativePatchCount':len(manifest['files']),'unchangedPreviousPatches':unchanged,'newReconstructed':reconstructed,'test':{'path':files[-1],'sha256':sha(git(files[-1]))},'dependencies':{name:json.loads((deps/name/'package.json').read_text())['version'] for name in ['@theia/plugin-ext','@theia/monaco-editor-core','@theia/core','@canvas/source-runtime','yjs']},'sourceReferences':references,'boundary':'Private before/after packages; all shared installed dependency files are read-only. No browser/service/database/network operations.'}
(root/'setup.json').write_text(json.dumps(setup,indent=2)+'\n'); (review/'source-inventory.json').write_text(json.dumps(references,indent=2)+'\n');print(json.dumps({k:v for k,v in setup.items() if k!='sourceReferences'}))
