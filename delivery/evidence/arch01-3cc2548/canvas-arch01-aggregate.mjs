import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const [candidatePath,mutantPath,outputPath]=process.argv.slice(2);
assert.ok(candidatePath&&mutantPath&&outputPath,'Provide candidate report, mutant report, and new output report path');
const commit='3cc2548b354a5caf9be3b4c109881ffbc1f87f30';
const runner='c87638c634a0eb1153d4c304f23851a277c3f2c0c68e082421cd621e9645c103';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const candidate=await json(candidatePath), mutant=await json(mutantPath);
const cdir=dirname(resolve(candidatePath)), mdir=dirname(resolve(mutantPath));
const candidateExecution=await json(join(cdir,'execution.json')),mutantExecution=await json(join(mdir,'execution.json'));
const required=['A01-01','A01-02','A01-03','A01-04','A01-05a','A01-06','A01-05b/A01-07','A01-09/A01-10','BUG-019','A01-08','BUG-020','A01-12'];
assert.equal(candidate.testedCommit,commit);assert.equal(mutant.testedCommit,commit);
assert.equal(candidate.runnerSha256,runner);assert.equal(mutant.runnerSha256,runner);
assert.equal(candidate.mode,'candidate');assert.equal(candidate.result,'passed');assert.equal(candidateExecution.exitCode,0);assert.equal(candidateExecution.signal,null);
assert.deepEqual(candidate.checks.map(check=>check.id),required);assert.ok(candidate.checks.every(check=>check.result==='passed'));assert.deepEqual(candidate.browserErrors,[]);
assert.equal(mutant.mode,'mutant');assert.equal(mutant.result,'failed');assert.equal(mutantExecution.exitCode,1);assert.equal(mutantExecution.signal,null);
// An arbitrary failure, startup timeout, or mutation label must never pass this gate.
assert.equal(mutant.expectedFailureObserved,true);assert.equal(mutant.failure.code,'TARGET_MISMATCH');
assert.match(mutant.failure.message,/requested a\/ALPHA, observed b\/BETA/);
assert.deepEqual(mutant.checks.map(check=>[check.id,check.result]),[['A01-01','passed'],['M01-setup','passed'],['A01-11','failed']]);
assert.notEqual(candidate.resources.runId,mutant.resources.runId);
for(const report of [candidate,mutant]){assert.equal(report.sourceDirty,false);assert.equal(report.finalGitStatus,'');for(const artifact of report.artifacts)assert.equal(hash(await readFile(artifact.path)),artifact.sha256,`Changed artifact: ${artifact.path}`);}
for(const execution of [candidateExecution,mutantExecution]){assert.equal(execution.testedCommit,commit);assert.equal(execution.runnerSha256,runner);assert.equal(hash(await readFile(execution.log)),execution.logSha256);}
const observed=await json(join(mdir,'mutant-actual-response.json'));
assert.equal(observed.requestedWorkspace,'a');assert.equal(observed.focus,'b');assert.equal(observed.response.workspaceId,'b');assert.equal(observed.response.marker,'BETA');assert.equal(observed.response.cwd,'/workspace/repo');assert.equal(observed.response.internalPort,3000);
const lifecycle=await json(join(cdir,'lifecycle-observations.json'));
assert.ok(lifecycle.disconnectWaitMs>=12000);assert.ok(lifecycle.afterView.heartbeat>=lifecycle.before.a.heartbeat+3);
for(const workspace of ['a','b']){
 assert.equal(lifecycle.afterDeparture[workspace].pid,lifecycle.identities[workspace].pid);
 assert.equal(lifecycle.afterDeparture[workspace].startedAt,lifecycle.identities[workspace].startedAt);
 assert.ok(lifecycle.afterDeparture[workspace].heartbeat>=lifecycle.beforeDeparture[workspace].heartbeat+3);
 const command=await json(join(cdir,`command-${workspace}.json`));const terminal=await readFile(join(cdir,`terminal-output-${workspace}.txt`),'utf8');
 assert.equal(command.workspaceId,workspace);assert.ok(terminal.includes('CANVAS_COMMAND')&&terminal.includes(command.nonce));
}
const negative=await json(join(cdir,'routing-negative-controls.json'));
for(const workspace of ['a','b']){
 assert.ok(negative.some(item=>item.workspace===workspace&&item.case==='real-diagnostic-socket-alias-positive'&&item.status===101&&item.engineOpen));
 for(const name of ['missing-session','wrong-workspace-post','wrong-principal-session','socket-missing-session','socket-other-host-cookie','socket-other-workspace'])assert.ok(negative.some(item=>item.workspace===workspace&&item.case===name&&[401,403,404].includes(item.status)));
}
const cleanup=await json('/tmp/canvas-arch01-cleanup-verification.json');assert.equal(cleanup.result,'passed');
for(const runId of [candidate.resources.runId,mutant.resources.runId]){const item=cleanup.records.find(item=>item.runId===runId);assert.ok(item);assert.equal(item.stopExitCode,0);assert.deepEqual(item.remainingContainers,[]);assert.deepEqual(item.remainingNetworks,[]);}
const classifications=await Promise.all(['/tmp/canvas-arch01-run1-classification.json','/tmp/canvas-arch01-run2-classification.json'].map(json));
assert.deepEqual(classifications.map(record=>record.classification),['verifier_query_syntax_error','verifier_context_sensitive_command_usage']);
for(const record of classifications){assert.equal(record.testedCommit,commit);assert.equal(record.originalRunExitCode,1);assert.equal(record.productSourceChanged,false);for(const artifact of record.artifacts)assert.equal(hash(await readFile(artifact.path)),artifact.sha256);}
const git=(...args)=>execFileSync('git',args,{cwd:'/workspace/canvas-ide-integration',encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),commit);assert.equal(git('status','--porcelain'),'');
const references=[candidatePath,mutantPath,join(cdir,'execution.json'),join(mdir,'execution.json'),candidateExecution.log,mutantExecution.log,'/tmp/canvas-arch01-run1-classification.json','/tmp/canvas-arch01-run2-classification.json','/tmp/canvas-arch01-cleanup-verification.json','/tmp/canvas-arch01-Q-run3-container-evidence/manifest.json','/tmp/canvas-arch01-Q-mutant-container-evidence/manifest.json'];
const evidence=[];for(const path of references){const bytes=await readFile(path);evidence.push({path:resolve(path),sha256:hash(bytes),bytes:bytes.length});}
const regressionDescriptions={
 'BUG-017':'Non-root real backend/gateway startup, active source-image parity/readability, and both real Theia UIs passed.',
 'BUG-018':'Both real Theia browser transports worked; explicit scoped Socket.IO alias returned101 with an actual Engine.IO open packet before negative routing controls.',
 'BUG-019':'Null, array, boolean, number, string and invalid JSON session bodies returned client errors without gateway restart; valid scoped previews still worked.',
 'BUG-020':'Independent execution of both signal/spawn-failure logger regressions passed, preserving nonzero status and flushed output.'
};
const final={
 schemaVersion:1,cardId:'ARCH-01',verifier:'Q',testedCommit:commit,result:'passed',verifiedAt:new Date().toISOString(),
 scope:'Independent local Theia workspace-routing proof only; reviewer/gate decision remains separate.',
 runnerSha256:runner,sourceDirty:false,worktreeDirty:false,aggregationCommand:[process.execPath,...process.argv.slice(1)],aggregationScriptSha256:hash(await readFile(new URL(import.meta.url))),
 candidate:{command:candidateExecution.command,exitCode:0,groupsPassed:12,groups:candidate.checks.map(({id,title,result})=>({id,title,result})),report:resolve(candidatePath),runId:candidate.resources.runId,uncaughtBrowserErrors:0},
 negativeControl:{command:mutantExecution.command,rawExitCode:1,classification:'expected_failure',expectedFailureObserved:true,actualErrorCode:'TARGET_MISMATCH',requestedWorkspace:'a',requestedMarker:'ALPHA',actualWorkspace:'b',actualMarker:'BETA',report:resolve(mutantPath),runId:mutant.resources.runId,meaning:'The identical target oracle rejected the actual deliberately misrouted app response; setup passed first.'},
 failureReconciliation:classifications.map((item,index)=>({run:index+1,rawExitCode:1,classification:item.classification,originalRunnerSha256:item.originalRunnerSha256,artifact:index===0?'/tmp/canvas-arch01-run1-classification.json':'/tmp/canvas-arch01-run2-classification.json',leadDisposition:'Approved in team instruction; original failures preserved',resolvedBy:{testedCommit:commit,report:resolve(candidatePath),exitCode:0},productSourceChanged:false})),
 bugsVerified:Object.entries(regressionDescriptions).map(([bugId,description])=>({bugId,regressionScenario:`regression:${bugId}`,verifier:'Q',verifiedCommit:commit,result:'passed',description})),
 bugsRemainingOpen:[{bugId:'BUG-021',scope:'Public VS Code completion command API compatibility',blocks:['CID-202'],disposition:'Not closed by native UI completion proof; original failure retained.'}],
 processLifecycle:{waitAfterIframeRemovalMs:12000,waitAfterAllBrowserProcessClosureMs:12000,originalProcessIdsPreserved:true,startIdentitiesChecked:true,heartbeatsAdvanced:true,freshReconnectObservedSameProcesses:true,rawEvidence:join(cdir,'lifecycle-observations.json'),actualGraceLogs:'/tmp/canvas-arch01-Q-run3-container-evidence/manifest.json'},
 cleanup:{result:'passed',report:'/tmp/canvas-arch01-cleanup-verification.json',candidateAndMutantResourcesRemoved:true,intentionallyMisroutingGatewayRemoved:true,imageCachePreserved:true,globalPrunePerformed:false},
 architectureProofsVerified:['ARCH-01'],productReleaseGatesPassed:[],liveProviderOrSandboxGatesPassed:[],
 limits:['Real local Theia, filesystem, native language service, PTY process and authenticated-browser routing only.','Fixture auth, separate local containers and shared task-private networking do not establish production tenant/sandbox security.','Local filesystem saves do not prove collaborative source authority or durable database commits.','No E2B/Claude/Codex, crash recovery, stable capture, capacity or G0/beta acceptance performed.','Explicit Kill Terminal is a stop intent; tested closure removes the workspace frontend and closes browser processes without sending Stop.','No product source or canonical board edited by Q.'],
 artifacts:evidence
};
await writeFile(outputPath,JSON.stringify(final,null,2)+'\n');
console.log(JSON.stringify({result:'passed',testedCommit:commit,candidateGroups:12,rawMutantExitCode:1,actualMutantDetected:true,cleanup:'verified',report:resolve(outputPath)}));
