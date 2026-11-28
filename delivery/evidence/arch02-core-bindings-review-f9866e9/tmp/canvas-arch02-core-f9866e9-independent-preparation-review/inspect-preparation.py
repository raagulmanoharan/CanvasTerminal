import pathlib,json,hashlib
b=pathlib.Path('/tmp/canvas-arch02-core-f9866e9-preparation')
for n in ['report.json','exact-diff.patch','binding-proof.json','commands.json']:
 p=b/n;data=p.read_bytes();print('FILE',n,'SHA256',hashlib.sha256(data).hexdigest());print(data.decode())
m=json.loads((b/'manifest.json').read_text());print('MANIFEST',json.dumps(m,indent=2))
