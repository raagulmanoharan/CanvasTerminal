import pathlib,json,hashlib
base=pathlib.Path('/tmp/canvas-bug061-q-qualified-022-seal')
for name in ['report.json','manifest.json']:
 p=base/name;b=p.read_bytes();d=json.loads(b);print('FILE',str(p),'SHA256',hashlib.sha256(b).hexdigest(),'KEYS',list(d))
 if name=='manifest.json':print('COUNT',len(d.get('files',d.get('artifacts',[]))));print('SAMPLE',json.dumps({k:v[:4] if isinstance(v,list) else v for k,v in d.items()},indent=2))
 else:print(json.dumps(d,indent=2))
print('FILES',json.dumps([str(x.relative_to(base)) for x in base.rglob('*') if x.is_file()],indent=2))
