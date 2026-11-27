import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {Client} from 'pg';
const exec=promisify(execFile),runId=`f-${Date.now()}-${randomBytes(3).toString('hex')}`;
const directory=await mkdtemp('/tmp/canvas-source-proof-');
const revision=(await exec('git',['rev-parse','HEAD'])).stdout.trim();
const dirty=(await exec('git',['status','--porcelain'])).stdout.trim();
await writeFile(join(directory,'source-evidence.json'),JSON.stringify({revision,dirty,runId,node:process.version,command:'node --test --test-isolation=none test/integration.mjs',runtime:'actual PostgreSQL18.7, local CAS/projection and Hocuspocus; not crash/provider acceptance'},null,2));
const label=`canvas.source.f.run=${runId}`,network=`canvas-source-${runId}`,volume=`canvas-source-pg-${runId}`,container=`canvas-source-pg-${runId}`;
const image='docker.io/library/postgres:18.7-bookworm@sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763';
const password=randomBytes(24).toString('hex');
await writeFile(join(directory,'postgres.env'),`POSTGRES_USER=canvas_admin\nPOSTGRES_PASSWORD=${password}\nPOSTGRES_DB=canvas_source\n`,{mode:0o600});
await writeFile(join(directory,'owned.json'),JSON.stringify({runId,network,volume,container,image}),{mode:0o600});
const docker=(...args)=>exec('docker',args,{maxBuffer:2*1024**2});
let passed=false;
try {
  await docker('network','create','--label',label,network);
  await docker('volume','create','--label',label,volume);
  await docker('run','-d','--platform','linux/amd64','--name',container,'--label',label,'--network',network,'-p','127.0.0.1::5432','--env-file',join(directory,'postgres.env'),'-v',`${volume}:/var/lib/postgresql`,image,'-c','fsync=on','-c','synchronous_commit=on','-c','full_page_writes=on');
  await writeFile(join(directory,'runtime-observations.json'),JSON.stringify({imageId:(await docker('inspect','--format','{{.Image}}',container)).stdout.trim(),platform:(await docker('image','inspect','--format','{{.Os}}/{{.Architecture}}',image)).stdout.trim(),mounts:JSON.parse((await docker('inspect','--format','{{json .Mounts}}',container)).stdout),owner:(await docker('inspect','--format','{{index .Config.Labels "canvas.source.f.run"}}',container)).stdout.trim()},null,2));
  const port=Number((await docker('inspect','--format','{{(index (index .NetworkSettings.Ports "5432/tcp") 0).HostPort}}',container)).stdout.trim());
  const adminDatabase={host:'127.0.0.1',port,database:'canvas_source',user:'canvas_admin',password,connectionTimeoutMillis:1000};
  let admin;
  const deadline=Date.now()+30000;
  while(Date.now()<deadline){const attempt=new Client(adminDatabase);try{await attempt.connect();admin=attempt;break;}catch{await attempt.end().catch(()=>{});await new Promise(r=>setTimeout(r,100));}}
  if(!admin)throw new Error('Owned PostgreSQL failed to become ready');
  // Password is generated hexadecimal and never appears in retained output.
  await admin.query(`CREATE ROLE canvas_app LOGIN PASSWORD '${password}'`);
  await admin.query('ALTER DATABASE canvas_source OWNER TO canvas_app');await admin.query('GRANT ALL ON SCHEMA public TO canvas_app');await admin.end();
  const config={runId,listenHost:'127.0.0.1',port:0,allowedOrigin:'http://127.0.0.1:3100',database:{...adminDatabase,user:'canvas_app'},casDirectory:join(directory,'cas'),projectionDirectory:join(directory,'projection'),proofKey:randomBytes(32).toString('hex'),sharedScope:{tenantId:'tenant-local',roomId:'room-shared',workspaceId:'workspace-shared'},deniedScope:{tenantId:'tenant-denied',roomId:'room-denied',workspaceId:'workspace-denied'}};
  await writeFile(join(directory,'source.json'),JSON.stringify(config),{mode:0o600});await writeFile(join(directory,'admin.json'),JSON.stringify(adminDatabase),{mode:0o600});
  console.log(JSON.stringify({event:'owned-proof-start',runId,directory,image}));
  const child=spawn(process.execPath,['--test','--test-isolation=none','test/integration.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,SOURCE_TEST_CONFIG:join(directory,'source.json'),SOURCE_TEST_ADMIN:join(directory,'admin.json')},stdio:['ignore','pipe','pipe']});
  const chunks=[];child.stdout.on('data',data=>{chunks.push(data);process.stdout.write(data);});child.stderr.on('data',data=>{chunks.push(data);process.stderr.write(data);});
  const timeout=setTimeout(()=>child.kill('SIGTERM'),180000);
  const code=await new Promise(resolve=>child.on('exit',resolve));clearTimeout(timeout);await writeFile(join(directory,'integration.log'),Buffer.concat(chunks));
  passed=code===0;process.exitCode=code??1;
} catch(error){console.error(JSON.stringify({event:'owned-proof-failed',runId,kind:error.code??error.name}));process.exitCode=1;}
finally {
  const logs=await docker('logs',container).catch(()=>({stdout:'',stderr:''}));await writeFile(join(directory,'postgres.log'),logs.stdout+logs.stderr);
  const owner=(await docker('inspect','--format','{{index .Config.Labels "canvas.source.f.run"}}',container).catch(()=>({stdout:''}))).stdout.trim();
  if(owner===runId){await docker('stop','-t','3',container);if(passed)await docker('rm',container);}
  if(passed){if((await docker('volume','inspect','--format','{{index .Labels "canvas.source.f.run"}}',volume)).stdout.trim()===runId)await docker('volume','rm',volume);if((await docker('network','inspect','--format','{{index .Labels "canvas.source.f.run"}}',network)).stdout.trim()===runId)await docker('network','rm',network);}
  console.log(JSON.stringify({event:'owned-proof-finished',runId,passed,evidence:directory,failedResourcesRetained:!passed}));
}
