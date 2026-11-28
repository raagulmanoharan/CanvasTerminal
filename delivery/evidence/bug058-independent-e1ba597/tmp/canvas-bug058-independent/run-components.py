import pathlib, subprocess, json, hashlib, datetime, re
root=pathlib.Path('/tmp/canvas-bug058-independent'); records=[]
for mode in ['before','after']:
    cwd=root/mode; cmd=['node','--test','--test-isolation=none','packages/theia-source/test/public-workspace-eol.test.mjs']; started=datetime.datetime.now(datetime.timezone.utc).isoformat(); p=subprocess.run(cmd,cwd=cwd,capture_output=True); log=root/f'{mode}.tap'; log.write_bytes(p.stdout+p.stderr)
    text=(p.stdout+p.stderr).decode(); counts={k:int(re.search(rf'^ℹ {k} (\d+)$',text,re.M).group(1)) for k in ['tests','pass','fail']}
    rec={'command':cmd,'cwd':str(cwd),'started':started,'exitCode':p.returncode,'signal':None if p.returncode>=0 else -p.returncode,'log':str(log),'logSha256':hashlib.sha256(log.read_bytes()).hexdigest(),'stdoutBytes':len(p.stdout),'stderrBytes':len(p.stderr),**counts}
    (root/f'{mode}-command.json').write_text(json.dumps(rec,indent=2)+'\n');records.append(rec)
    assert counts==({'tests':25,'pass':2,'fail':23} if mode=='before' else {'tests':25,'pass':25,'fail':0}),rec
    assert p.returncode==(1 if mode=='before' else 0),rec
(root/'component-results.json').write_text(json.dumps(records,indent=2)+'\n');print(json.dumps(records,indent=2))
