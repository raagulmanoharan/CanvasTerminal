from pathlib import Path
import argparse,subprocess,json,hashlib,datetime,re,shutil
ap=argparse.ArgumentParser();ap.add_argument('--snapshot',required=True);ap.add_argument('--output',required=True);ap.add_argument('--compiler',required=True);ap.add_argument('--package-checks',action='store_true');ap.add_argument('--negative',action='append',default=[]);a=ap.parse_args()
root=Path(a.snapshot);out=Path(a.output);out.mkdir();(out/'logs').mkdir();(out/'configs').mkdir();programs=root/'proofs/contracts/patch-v2/evidence/programs';commands=[];checks=[];result={'schemaVersion':1,'role':'Q','boundary':'real TypeScript compiler and local packed-package boundary only','snapshot':str(root),'compiler':a.compiler,'commands':commands,'checks':checks,'startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()}
def sha(b):return hashlib.sha256(b).hexdigest()
def run(name,argv,cwd=root,expected=0):
 start=datetime.datetime.now(datetime.timezone.utc).isoformat();p=subprocess.run(argv,cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=120);end=datetime.datetime.now(datetime.timezone.utc).isoformat();log=out/'logs'/f'{name}.log';log.write_bytes(p.stdout)
 row={'name':name,'argv':argv,'cwd':str(cwd),'startedAt':start,'finishedAt':end,'exitCode':p.returncode,'signal':None if p.returncode>=0 else -p.returncode,'expectedExitCode':expected,'log':str(log),'logSha256':sha(p.stdout),'truncated':False};commands.append(row);assert p.returncode==expected,(name,p.returncode,p.stdout.decode());return p.stdout.decode()
def compile(name,file,negative=False):
 options={'target':'ES2023','module':'NodeNext','moduleResolution':'NodeNext','strict':True,'noEmit':True,'allowImportingTsExtensions':True,'skipLibCheck':True,'types':[]};config=out/'configs'/f'{name}.json';config.write_text(json.dumps({'compilerOptions':options,'files':[str(file)]},indent=2)+'\n')
 text=run(name,['node',a.compiler,'--pretty','false','-p',str(config)],expected=2 if negative else 0)
 diagnostics=[{'file':m.group(1),'line':int(m.group(2)),'column':int(m.group(3)),'code':int(m.group(4)),'message':m.group(5)} for m in re.finditer(r'^(.+)\((\d+),(\d+)\): error TS(\d+): (.+)$',text,re.M)]
 if negative:
  assert diagnostics,name
  for d in diagnostics:assert Path(d['file']).name==file.name and d['code'] in [2322,2345,2353,2739,2740,2741,2820],(name,d)
 else:assert not diagnostics,(name,diagnostics)
 checks.append({'name':name,'passed':True,'negative':negative,'diagnostics':diagnostics,'interpretation':'actual isolated shape/assignment rejection; named-boundary specificity reviewed separately' if negative else 'actual positive compilation'})
try:
 assert run('compiler-version',['node',a.compiler,'--version']).strip()=='Version 5.9.3'
 if a.package_checks:
  run('all-contract-fixtures',['node',a.compiler,'--pretty','false','-p',str(root/'packages/contracts/tsconfig.json')]);checks.append({'name':'all-contract-fixtures','passed':True,'includes':'unchanged v1/source-v2 and new patch-v2 positive/expected-negative fixtures'})
  compile('positive',programs/'positive.mts')
  cache=out/'npm-cache';packdir=out/'packed';packdir.mkdir();packed=run('npm-pack',['npm','--cache',str(cache),'--offline','pack','--json','--ignore-scripts','--pack-destination',str(packdir)],root/'packages/contracts');inventory=json.loads(packed);assert len(inventory)==1
  (out/'package-inventory.json').write_text(json.dumps(inventory,indent=2)+'\n');tarball=packdir/inventory[0]['filename'];result['tarball']={'path':str(tarball),'sha256':sha(tarball.read_bytes())}
  consumer=out/'consumer';consumer.mkdir();(consumer/'package.json').write_text('{"name":"cid006-independent-consumer","private":true,"type":"module"}\n');shutil.copy2(programs/'packed-consumer.mts',consumer/'consumer.mts');shutil.copy2(programs/'packed-runtime.mjs',consumer/'runtime.mjs')
  run('npm-install-packed',['npm','--cache',str(cache),'install','--offline','--ignore-scripts','--no-audit','--no-fund','--package-lock=false',str(tarball)],consumer)
  installed=consumer/'node_modules/@canvas/contracts';assert installed.is_dir() and not installed.is_symlink()
  package_files=[]
  for item in inventory[0]['files']:
   original=(root/'packages/contracts'/item['path']).read_bytes();actual=(installed/item['path']).read_bytes();assert original==actual
   package_files.append({'path':str(installed/item['path']),'relativePath':item['path'],'sha256':sha(actual)})
  result['installedPackage']={'directory':str(installed),'symlink':False,'files':package_files}
  compile('packed-consumer',consumer/'consumer.mts');runtime=run('runtime-import-rejection',['node',str(consumer/'runtime.mjs')],consumer);assert runtime.count('runtime import correctly unavailable')==3
  checks.append({'name':'packed-type-only-exports','passed':True,'runtimeEntriesRejected':['index.js','source-v2.js','patch-v2.js'],'expectedError':'ERR_PACKAGE_PATH_NOT_EXPORTED','allInstalledPackageBytesMatchSnapshot':True})
 for i,name in enumerate(a.negative):
  file=programs/f'negative-{name}.mts';assert '@ts-expect-error' not in file.read_text();compile('negative-'+name,file,True)
  if (i+1)%8==0:print(f'Completed {i+1} isolated negative compilations',flush=True)
 result['passed']=True
except BaseException as e:
 result['passed']=False;result['failure']={'type':type(e).__name__,'message':str(e)};raise
finally:
 result['finishedAt']=datetime.datetime.now(datetime.timezone.utc).isoformat();(out/'result.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'passed':result.get('passed'),'checks':len(checks),'commands':len(commands),'output':str(out)}),flush=True)
