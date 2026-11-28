from pathlib import Path
p=Path('/tmp/canvas-arch02-f9866e9-r01-root-final-logs')
for f in sorted(p.iterdir()):
 if f.is_file():print('FILE',f.name);print(f.read_text())
