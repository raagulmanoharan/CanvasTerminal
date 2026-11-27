import {writeFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const sourcePath=process.argv[2],outputPath=process.argv[3];
const {SourceWorkspaceSession}=await import(pathToFileURL(sourcePath));
const {SourcePublication}=await import('/tmp/canvas-arch02-widget-review-2399371/exact/packages/theia-source/src/browser/publication.js');
const scope={tenantId:'tenant',roomId:'room',workspaceId:'workspace'};
const outcomes=[];
for(const route of ['replay-only','authenticate-then-replay']){
 const session=new SourceWorkspaceSession(new SourcePublication());session.initialized=true;session.online=true;session.context={userId:'alice',scope,role:'owner',membershipVersion:1};session.base='/fixture';session.revision={id:'rev-0',scope,sequence:0,writerEpoch:1};session.observeRevision(session.revision);
 const beforeRevision=JSON.stringify(session.revision);const seen=[];let requests=0;
 session.onChange(status=>seen.push({online:status.online,pending:status.pending.length,revision:status.revision.id,fault:status.fault}));
 session.request=async path=>{requests++;if(path==='/__source-proof/session')return session.context;return {schemaVersion:2,scope,afterSequence:0,throughSequence:0,headRevision:session.revision,commits:[]};};
 session.transportFailure(new TypeError('controlled disconnected fixture'));
 const offlineNotified=seen.at(-1)?.online===false;
 if(route==='authenticate-then-replay')await session.authenticate();
 await session.reconcile();
 const passed=offlineNotified&&session.online===true&&seen.at(-1)?.online===true&&beforeRevision===JSON.stringify(session.revision)&&session.pending.length===0;
 outcomes.push({route,passed,offlineNotified,sessionOnline:session.online,lastObserverOnline:seen.at(-1)?.online,notifications:seen,requests,revisionUnchanged:beforeRevision===JSON.stringify(session.revision),sourceOperations:session.pending.length});session.dispose();
}
const report={schemaVersion:1,sourcePath,sourceSha256:createHash('sha256').update(await readFile(sourcePath)).digest('hex'),boundary:'Exact SourceWorkspaceSession class and publication class, controlled request replies with no new commits. Subscriber state is observed; no browser badge, HTTP server or source writes.',outcomes,passed:outcomes.every(x=>x.passed)};
await writeFile(outputPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));process.exitCode=report.passed?0:1;
