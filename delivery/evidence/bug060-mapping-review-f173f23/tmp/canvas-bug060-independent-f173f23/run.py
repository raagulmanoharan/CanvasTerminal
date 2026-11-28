import pathlib,subprocess,json,hashlib,datetime,re
r=pathlib.Path('/tmp/canvas-bug060-independent-f173f23');records=[]
commands=[('public-before',['node','--test','--test-isolation=none','packages/theia-source/test/public-workspace-version.test.mjs'],r/'before'),('public-and-eol-after',['node','--test','--test-isolation=none','packages/theia-source/test/public-workspace-version.test.mjs','packages/theia-source/test/public-workspace-eol.test.mjs'],r/'after'),('unchanged-probe-after',['node','/tmp/canvas-workspace-version-review/version-probe-v2.mjs','--dependencies='+str(r/'after/node_modules'),'--out='+str(r/'unchanged-probe-after-result.json')],r)]
for name,cmd,cwd in commands:
 started=datetime.datetime.now(datetime.timezone.utc).isoformat();p=subprocess.run(cmd,cwd=cwd,capture_output=True);log=r/(name+'.log');log.write_bytes(p.stdout+p.stderr);record={'name':name,'command':cmd,'cwd':str(cwd),'started':started,'exitCode':p.returncode,'signal':None if p.returncode>=0 else -p.returncode,'log':str(log),'sha256':hashlib.sha256(log.read_bytes()).hexdigest(),'stdoutBytes':len(p.stdout),'stderrBytes':len(p.stderr)}
 if name!='unchanged-probe-after':
  record['counts']={k:int(re.search(rf'^ℹ {k} (\d+)$',log.read_text(),re.M).group(1)) for k in ['tests','pass','fail']}
 else:
  data=json.loads((r/'unchanged-probe-after-result.json').read_text());record['counts']={'pass':data['passed'],'fail':data['failed']}
 (r/(name+'-command.json')).write_text(json.dumps(record,indent=2)+'\n');records.append(record);print(json.dumps(record))
(r/'commands.json').write_text(json.dumps(records,indent=2)+'\n')
assert records[0]['exitCode']==1 and records[0]['counts']=={'tests':11,'pass':4,'fail':7}
assert records[1]['exitCode']==0 and records[1]['counts']=={'tests':36,'pass':36,'fail':0}
assert records[2]['exitCode']==0 and records[2]['counts']=={'pass':7,'fail':0}
