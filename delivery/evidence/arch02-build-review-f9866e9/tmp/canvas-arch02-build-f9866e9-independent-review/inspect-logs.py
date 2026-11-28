import pathlib,json,subprocess,re
repo=pathlib.Path('/workspace/canvas-ide-integration');d=repo/'.local/arch02-build-f9866e9';result=json.loads((d/'result.json').read_text());print('BUILDRESULT',json.dumps({k:v for k,v in result.items() if k!='manifest'},indent=2))
for name in ['source.log','gateway.log','theia.log']:
 s=(d/name).read_text();lines=s.splitlines();print('LOG',name,'LINES',len(lines));print('\n'.join(lines[-32:]));print('WARNERRORMATCHES',json.dumps([x for x in lines if re.search('warn|error|patched|Verified|patches',x,re.I)],indent=2))
p=pathlib.Path('/tmp/canvas-arch02-foundation-f9866e9/check.log');s=p.read_text();print('FOUNDATIONTAIL','\n'.join(s.splitlines()[-30:]));print('FOUNDATIONKEYS',json.dumps([x for x in s.splitlines() if re.search('valid|Catalog|catalog|tests |pass |fail |typecheck|Delivery UI built',x)],indent=2))
print('BUILDRUNNERSOURCE');print(subprocess.check_output(['git','show','f9866e9:scripts/proofs/source-collaboration-build.mjs'],cwd=repo,text=True))
