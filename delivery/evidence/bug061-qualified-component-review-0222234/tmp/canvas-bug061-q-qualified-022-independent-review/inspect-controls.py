import pathlib,json
b=pathlib.Path('/tmp/canvas-bug061-q-qualified-022-seal');print((b/'controls-executor.py').read_text());print('DECLARED', (b/'negative-controls.json').read_text())
for d in sorted((b/'controls').iterdir()):
 if d.name in ['Q61-NC1','Q61-NC2','Q61-NC3','Q61-NC4','Q61-NC5','Q61-NC6']:continue
 print('NATIVECONTROL',d.name);print((d/'declared-mutant.diff').read_text());print((d/'stdout').read_text());print('BINDINGS',(d/'mutant-inputs.json').read_text())
