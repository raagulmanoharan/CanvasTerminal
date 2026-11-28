import pathlib,json,hashlib
b=pathlib.Path('/tmp/canvas-arch02-f9866e9-r01-not-run-preservation')
for n in ['status.json','manifest.json']:
 p=b/n;data=p.read_bytes();print('FILE',n,'SHA256',hashlib.sha256(data).hexdigest());print(data.decode())
