import pathlib,json,hashlib
b=pathlib.Path('/tmp/canvas-arch02-R01-f9866e9-preparation')
for n in ['report.json','binding-proof.json','exact-diff.patch']:
 p=b/n;data=p.read_bytes();print('FILE',n,'SHA256',hashlib.sha256(data).hexdigest());print(data.decode())
m=json.loads((b/'manifest.json').read_text());print('MANIFESTKEYS',list(m));print('FILES',json.dumps(m,indent=2))
