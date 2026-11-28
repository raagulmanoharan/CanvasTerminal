import pathlib,json
b=pathlib.Path('/tmp/canvas-bug061-q-qualified-022-seal')
for p in ['positive/helper-output/Q61-D03-during-resolve.json','positive/helper-output/Q61-D11.json','positive/helper-output/Q61-D16.json','positive/native-output/Q61-N00.json','positive/native-output/Q61-N02.json','positive/native-output/Q61-N04-before-resolve.json','positive/native-output/Q61-N05.json','positive/native-output/Q61-N11.json','positive/native-output/Q61-N12.json']:
 d=json.loads((b/p).read_text());print('FILE',p,'KEYS',list(d));print(json.dumps(d,indent=2))
for d in sorted((b/'controls').iterdir()):
 a=json.loads((d/'result.json').read_text());meta=json.loads((d/'mutant-inputs.json').read_text());print('CONTROL',d.name,'FAIL',a['failure']['message'],'MUTATION',json.dumps(meta['controlledMutant'],separators=(',',':')))
 if d.name.startswith('Q61-NC-NATIVE-'):print((d/'declared-mutant.diff').read_text())
