import pathlib,json,hashlib
for s in ['/tmp/canvas-arch02-f9866e9-r01-root-final-head.json','/tmp/canvas-arch02-f9866e9-r01-root-stop.json']:
 p=pathlib.Path(s);b=p.read_bytes();d=json.loads(b);print('RECORD',s,'SHA256',hashlib.sha256(b).hexdigest(),'KEYS',list(d));print(json.dumps(d,indent=2))
p=pathlib.Path('/tmp/canvas-arch02-f9866e9-r01-root-final-logs');print('LOGDIRECTORY',p.exists(),json.dumps([{'name':x.name,'bytes':x.stat().st_size,'sha256':hashlib.sha256(x.read_bytes()).hexdigest()} for x in sorted(p.iterdir()) if x.is_file()],indent=2) if p.is_dir() else '')
