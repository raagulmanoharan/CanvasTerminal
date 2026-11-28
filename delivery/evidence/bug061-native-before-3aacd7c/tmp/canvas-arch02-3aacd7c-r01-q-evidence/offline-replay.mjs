import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as source from '/tmp/canvas-arch02-3aacd7c-r01-codec-run1/packages/source-runtime/index.js';
const ev='/tmp/canvas-arch02-3aacd7c-r01-q-evidence',run='/tmp/canvas-arch02-3aacd7c-r01-run1';
const read=name=>JSON.parse(fs.readFileSync(name,'utf8')),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const sql=read(ev+'/final-sql-full-state.json'),mounts=read(ev+'/final-mount-bytes.json'),state=read(run+'/r01-race-unsafe-observation-state.json'),comparison=read(run+'/r01-race-comparison.json');
const sqlSnapshot=Buffer.from(sql.snapshotBase64,'base64'),apiUpdate=Uint8Array.from(Object.values(state.consistency.snapshot.update));
const snapshotDoc=source.createSourceDoc();source.Y.applyUpdate(snapshotDoc,sqlSnapshot);
const replay=source.createSourceDoc(),steps=[];
for(const commit of sql.commits){
 const update=Buffer.from(commit.updateBase64,'base64');source.Y.applyUpdate(replay,update);assert.deepEqual(source.readManifest(replay),commit.manifest);assert.equal(await source.manifestHash(sql.scope,commit.manifest),commit.manifestHash);
 const files=[];for(const file of commit.manifest){if(file.encoding!=='utf8')continue;const text=source.getFileText(replay,file.id).toString(),bytes=source.renderText(text,file);assert.equal(sha(bytes),file.blob);assert.equal(bytes.length,file.bytes);files.push({path:file.path,sha256:sha(bytes),bytes:bytes.length,version:file.version});}
 steps.push({sequence:commit.sequence,operationId:commit.operationId,revisionId:commit.revisionId,updateSha256:sha(update),manifestHash:commit.manifestHash,replayedUtf8Files:files});
}
assert.deepEqual(source.readManifest(snapshotDoc),sql.manifest);assert.deepEqual(source.readManifest(replay),sql.manifest);assert.deepEqual(Buffer.from(source.Y.encodeStateVector(snapshotDoc)),Buffer.from(source.Y.encodeStateVector(replay)));
const apiDoc=source.createSourceDoc();source.Y.applyUpdate(apiDoc,apiUpdate);assert.deepEqual(source.readManifest(apiDoc),sql.manifest);
const finalFiles=[];for(const file of sql.manifest){
 const mounted=Buffer.from(mounts.source[file.path].base64,'base64');assert.equal(sha(mounted),file.blob);assert.equal(mounts.theia[file.path].base64,mounts.source[file.path].base64);
 if(file.encoding==='utf8'){
  const texts=[snapshotDoc,replay,apiDoc].map(doc=>source.getFileText(doc,file.id).toString());assert.ok(texts.every(text=>text===texts[0]));const bytes=source.renderText(texts[0],file);assert.deepEqual(Buffer.from(bytes),mounted);
  if(Object.hasOwn(comparison.actualTexts,file.path))assert.equal(texts[0],comparison.actualTexts[file.path]);
 }
 finalFiles.push({path:file.path,sha256:file.blob,bytes:file.bytes,version:file.version,encoding:file.encoding});
}
const clients={};for(const principal of ['alice','bob']){
 const client=state.clients[principal];assert.equal(client.native.revision.id,sql.revision.id);assert.equal(client.native.revision.sequence,sql.head);assert.equal(client.native.pending.length,0);assert.equal(client.native.draft,null);assert.equal(client.native.fault,null);
 clients[principal]=Object.entries(comparison.actualTexts).map(([path,text])=>{const uri='file:///workspace/repo/'+path,m=client.native.models.find(x=>x.uri===uri),d=client.plugin.documents.find(x=>x.path===path);assert.equal(m.text,text);assert.equal(d.text,text);assert.equal(m.dirty,false);assert.equal(d.isDirty,false);assert.equal(m.version,d.version);return {path,fileId:m.fileId,nativeVersion:m.version,pluginVersion:d.version,nativeDirty:m.dirty,pluginDirty:d.isDirty,textSha256:sha(Buffer.from(text))};});
}
const result={schemaVersion:1,kind:'read_only_offline_evidence_replay',result:'passed',boundary:'Replays immutable retained actual SQL/API snapshots and ordered committed updates using exact archived codec; does not call the app or change the fixture.',sqlSnapshot:{sha256:sha(sqlSnapshot),bytes:sqlSnapshot.length},retainedApiSnapshot:{path:run+'/r01-race-unsafe-observation-state.json',snapshotUpdateSha256:sha(apiUpdate),bytes:apiUpdate.length,byteEqualToSqlSnapshot:Buffer.from(apiUpdate).equals(sqlSnapshot)},orderedCommitReplay:steps,finalHead:sql.head,finalRevision:sql.revision,manifestHash:sql.manifestHash,finalFiles,bothMountedByteSetsMatch:true,nativePluginClients:clients,actualMatchesStaleCounterfactual:comparison.actualMatchesStaleCounterfactual,actualMatchesIntended:comparison.actualMatchesIntended};
fs.writeFileSync(ev+'/offline-replay.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({result:result.result,steps:steps.length,files:finalFiles.length,sqlSnapshot:result.sqlSnapshot,apiSnapshotBytesEqual:result.retainedApiSnapshot.byteEqualToSqlSnapshot,finalRevision:sql.revision,actualMatchesStaleCounterfactual:result.actualMatchesStaleCounterfactual,actualMatchesIntended:result.actualMatchesIntended},null,2));
