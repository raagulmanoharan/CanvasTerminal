import pathlib,hashlib
p=pathlib.Path('/tmp/canvas-arch02-independent-R01-f9866e9.mjs');b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='cf98a01f569100fa5b309aa02028df7ebc588c16593291f4470685d6c59e6914';lines=b.decode().splitlines()
for a,z in [(284,353),(416,443)]:
 print('FROZENRUNNERLINES',a,z)
 for i in range(a-1,min(z,len(lines))):print(str(i+1)+': '+lines[i])
