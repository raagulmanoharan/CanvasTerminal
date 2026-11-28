import pathlib,json,hashlib
paths=['/workspace/canvas-ide-integration/.local/arch02-build-f9866e9/result.json','/workspace/canvas-ide-integration/.local/arch02-build-f9866e9/source-manifest.json','/tmp/canvas-arch02-build-f9866e9-execution.json','/tmp/canvas-arch02-foundation-f9866e9/result.json','/tmp/canvas-source-checkpoint-f9866e9.json']
for p in paths:
 b=pathlib.Path(p).read_bytes();d=json.loads(b);print('FILE',p,'SHA256',hashlib.sha256(b).hexdigest(),'BYTES',len(b),'KEYS',list(d))
 if p.endswith('source-manifest.json'):
  small={k:v for k,v in d.items() if k not in ['files','sources','entries']};print(json.dumps(small,indent=2));print('SAMPLE',json.dumps({k:v[:3] for k,v in d.items() if isinstance(v,list)},indent=2))
 else:print(json.dumps(d,indent=2))
p=pathlib.Path('/workspace/canvas-ide-integration/.local/arch02-build-f9866e9');print('BUILDARTIFACTS',json.dumps([{'name':x.name,'bytes':x.stat().st_size} for x in sorted(p.iterdir()) if x.is_file()],indent=2))
