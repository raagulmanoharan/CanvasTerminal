import pathlib,subprocess,json,hashlib,datetime,re
r=pathlib.Path('/tmp/canvas-r01-gate-review-532e91a');records=[]
for name,cmd in [('gate-tests',['node','--test','--test-isolation=none','packages/theia-source/test/workspace-admission-gate.test.mjs']),('unchanged-composed',['node','composed-public-gate.mjs'])]:
 started=datetime.datetime.now(datetime.timezone.utc).isoformat();p=subprocess.run(cmd,cwd=r/'snapshot',capture_output=True);log=r/(name+'.log');log.write_bytes(p.stdout+p.stderr);record={'name':name,'actualCandidate':'532e91a33765b71cfa5955fb3b8dc8029b441afc','command':cmd,'cwd':str(r/'snapshot'),'started':started,'exitCode':p.returncode,'signal':None if p.returncode>=0 else -p.returncode,'log':str(log),'sha256':hashlib.sha256(log.read_bytes()).hexdigest(),'stdoutBytes':len(p.stdout),'stderrBytes':len(p.stderr)}
 if name=='gate-tests':record['counts']={k:int(re.search(rf'^ℹ {k} (\d+)$',log.read_text(),re.M).group(1)) for k in ['tests','pass','fail']}
 else:
  data=json.loads((r/'composed-result.json').read_text());record['counts']={'pass':data['passed'],'fail':data['failed']};record['unchangedProbeLabelNote']='Probe intentionally retains its original2924 candidate label; sourceHashes.frontend and this exact snapshot identify the532 run.'
 (r/(name+'-command.json')).write_text(json.dumps(record,indent=2)+'\n');records.append(record);print(json.dumps(record))
(r/'commands.json').write_text(json.dumps(records,indent=2)+'\n');assert records[0]['exitCode']==0 and records[0]['counts']=={'tests':28,'pass':28,'fail':0};assert records[1]['exitCode']==0 and records[1]['counts']=={'pass':3,'fail':0}
