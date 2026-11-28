import pathlib,subprocess,json,shutil,hashlib,datetime
r=pathlib.Path('/tmp/canvas-workspace-version-review');e=pathlib.Path('/tmp/canvas-bug058-independent');repo=pathlib.Path('/workspace/canvas-ide-theia-collaboration');deps=repo/'apps/theia/node_modules';sha=lambda b:hashlib.sha256(b).hexdigest();commit='e1ba5975257f20c8b46b0a2e5b3602a1c457b08e'
inv=json.loads((r/'source-inventory.json').read_text())
extra=['@theia/plugin-ext/src/plugin/document-data.ts','@theia/plugin-ext/lib/plugin/document-data.js','@theia/plugin-ext/src/plugin/editors-and-documents.ts','@theia/plugin-ext/lib/plugin/editors-and-documents.js','@theia/plugin-ext/src/plugin/file-system-event-service-ext-impl.ts','@theia/plugin-ext/lib/plugin/file-system-event-service-ext-impl.js','@theia/plugin-ext/src/plugin/languages/code-action.ts','@theia/plugin-ext/src/plugin/languages/rename.ts','@theia/plugin-ext/lib/plugin/types-impl.js','@theia/plugin-ext/package.json','@theia/monaco-editor-core/package.json','@canvas/source-runtime/package.json','@theia/monaco-editor-core/esm/vs/editor/editor.api.d.ts']
for rel in extra:
 p=deps/rel;dest=r/'source'/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(p.read_bytes());inv.append({'source':str(p),'snapshot':str(dest),'sha256':sha(p.read_bytes())})
for rel in ['packages/theia-source/src/browser/frontend-module.js','packages/theia-source/src/browser/model.js']:
 p=repo/rel;dest=r/'source'/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(p.read_bytes());inv.append({'source':str(p),'snapshot':str(dest),'sha256':sha(p.read_bytes())})
(r/'source-inventory.json').write_text(json.dumps(inv,indent=2)+'\n')
cmd=['rg','-n','fromWorkspaceEdit\\(',str(deps/'@theia'),'--glob','*.ts','--glob','*.js','--glob','!*.map','--glob','!*.d.ts'];p=subprocess.run(cmd,cwd=repo,capture_output=True);log=r/'callers.log';log.write_bytes(p.stdout+p.stderr);assert p.returncode==0
(r/'callers-command.json').write_text(json.dumps({'command':cmd,'cwd':str(repo),'exitCode':p.returncode,'signal':None,'log':str(log),'sha256':sha(log.read_bytes())},indent=2)+'\n')
# Preserve the author attempt explicitly excluded from assertion counts, including its empty output.
attempt=e/'author-ignored-attempt';attempt.mkdir();attempts=[]
for name in ['public-api-final-status.json','public-api-final.tap','public-api-final-direct.tap','harness-import-failure.tap','manifest.json']:
 p=repo/'.local/BUG-058-before'/name;dest=attempt/name;shutil.copyfile(p,dest);attempts.append({'source':str(p),'snapshot':str(dest),'sha256':sha(dest.read_bytes()),'bytes':dest.stat().st_size})
(attempt/'provenance.json').write_text(json.dumps({'boundary':'Builder records only. Empty stdout attempt is not credited as assertions; independent actual child before/after executions are recorded separately.','files':attempts},indent=2)+'\n')
# Capture committed source/manifest inputs so packaging need not depend on live worktree paths.
for rel in ['packages/theia-source/patches/generate.mjs','packages/theia-source/patches/manifest.json','packages/theia-source/patches/apply.mjs','packages/theia-source/package.json','proofs/source-collaboration/adapter/README.md','proofs/source-collaboration/adapter/evidence/BUG-058-author.json','apps/theia/package-lock.json']:
 data=subprocess.check_output(['git','show',commit+':'+rel],cwd=repo);dest=e/'candidate-source'/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(data)
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True).strip()==commit
assert subprocess.check_output(['git','status','--porcelain'],cwd=repo,text=True)==''
manifest=json.loads((repo/'packages/theia-source/patches/manifest.json').read_text());verified=[]
for x in manifest['files']:
 p=deps/x['package']/x['path'];assert sha(p.read_bytes())==x['afterSha256'];verified.append({'path':str(p),'sha256':x['afterSha256']})
for x in inv:assert sha(pathlib.Path(x['source']).read_bytes())==x['sha256']
for mode in ['before','after']:
 a=(e/mode/'packages/theia-source/test/public-workspace-eol.test.mjs').read_bytes();assert sha(a)=='23c92172e18b1f321f71045ee6e07cdd537d3b834353e76d39d8b351c125bf15'
variant_expected={'baseline':(4,3,1),'public-only':(5,2,1),'frontend-only':(5,2,1),'both':(7,0,0)}
for mode,(pas,fai,code) in variant_expected.items():
 data=json.loads((r/f'{mode}-result.json').read_text());cmd=json.loads((r/f'{mode}-command.json').read_text());assert (data['passed'],data['failed'],cmd['exitCode'])==(pas,fai,code);assert data['probeSha256']==sha((r/'version-probe-v2.mjs').read_bytes())
post={'candidate':commit,'cleanAfter':True,'nodeVersion':subprocess.check_output(['node','--version'],text=True).strip(),'installedPatchFilesVerified':verified,'sourceInventoryUnchanged':len(inv),'unchangedProbeVariants':variant_expected,'checks':'All exact before/after assertions, caller audit and source hashes are local only; no native service or browser execution.'}
(r/'postcheck.json').write_text(json.dumps(post,indent=2)+'\n');(e/'postcheck.json').write_text(json.dumps(post,indent=2)+'\n');print(json.dumps({'candidate':commit,'cleanAfter':True,'patchFiles':len(verified),'sourceFiles':len(inv),'probeVariants':variant_expected}))
