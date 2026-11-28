import pathlib,json
b=pathlib.Path('/tmp/canvas-bug061-q-qualified-022-seal')
for n in ['positive/positive-command.json','positive/positive-result.json','positive/positive.stdout','positive/positive.stderr','controls-executor-command.json','controls-result.json','controls-executor.py']:
 print('FILE',n);print((b/n).read_text())
for d in sorted((b/'controls').iterdir()):
 print('CONTROL',d.name)
 for n in ['command.json','result.json','declared-mutant.diff']:
  print('FILE',n);print((d/n).read_text())
 lines=(d/'stdout').read_text().splitlines();print('STDOUT_FAILURE', '\n'.join(x for x in lines if any(k in x for k in ['✖','Assertion','Missing','ERR_ASSERTION','actual:','expected:','tests ','pass ','fail '])));print('STDERR', (d/'stderr').read_text())
