import pathlib,json,subprocess,datetime,sys
root=pathlib.Path(__file__).parent
records=json.loads((root/'command-index.json').read_text())
argv=sys.argv[1:]
i=len(records)+1
prefix=f'{i:02d}'
start=datetime.datetime.now(datetime.timezone.utc).isoformat()
r=subprocess.run(argv,capture_output=True)
(root/(prefix+'-stdout.txt')).write_bytes(r.stdout)
(root/(prefix+'-stderr.txt')).write_bytes(r.stderr)
record={'argv':argv,'cwd':str(pathlib.Path.cwd()),'started_at':start,'completed_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'actual_exit_code':r.returncode,'stdout_file':prefix+'-stdout.txt','stderr_file':prefix+'-stderr.txt'}
(root/(prefix+'-command.json')).write_text(json.dumps(record,indent=2)+'\n')
records.append(record)
(root/'command-index.json').write_text(json.dumps(records,indent=2)+'\n')
print(json.dumps(record))
sys.stdout.buffer.write(r.stdout)
sys.stderr.buffer.write(r.stderr)
sys.exit(r.returncode)
