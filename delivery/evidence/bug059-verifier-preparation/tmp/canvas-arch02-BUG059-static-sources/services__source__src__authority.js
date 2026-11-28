import { Pool } from 'pg';
import { randomUUID, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import { Y, LIMITS, createSourceDoc, decodeScope, decodeRevision, decodeSaved, readManifest, sameScope, encodeSnapshot, encodeCommitPage,
  logicalRequestHash, manifestHash, canonicalJson, SOURCE_COOKIE } from '@canvas/source-runtime';
import { Cas } from './cas.js';
import { buildCandidate, loadDoc } from './candidate.js';
import { reject, noFault, publicError } from './errors.js';

const tokenHash = value => createHash('sha256').update(value).digest('hex');
const commitFromRow = row => ({schemaVersion:2,receipt:row.receipt,update:new Uint8Array(row.update),files:row.manifest,manifestHash:row.manifest_hash});
export class Authority extends EventEmitter {
  constructor(config, fault = noFault) {
    super(); this.config=config; this.fault=fault;
    this.pool=new Pool({...config.database,max:8,pipeline:false,connectionTimeoutMillis:5000,application_name:`canvas-source-${config.runId}`});
    this.pool.on('error',()=>this.emit('storage-error'));
    this.cas=new Cas(config.casDirectory,fault);this.epochs=new Map();this.contextEpochs=new WeakMap();this.projectorId=randomUUID();this.ready=false;
  }
  async initialize() {
    await this.cas.initialize(); await this.pool.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));
    const settings=await this.pool.query("SELECT current_setting('server_version') version,current_setting('fsync') fsync,current_setting('synchronous_commit') synchronous_commit,current_setting('full_page_writes') full_page_writes");
    if(!/^18\.7(?:\D|$)/.test(settings.rows[0].version)||['fsync','synchronous_commit','full_page_writes'].some(k=>settings.rows[0][k]!=='on')) throw new Error('PostgreSQL durability/version requirements unmet');
    this.databaseSettings=settings.rows[0];
    for(const scopeInput of [this.config.sharedScope,this.config.deniedScope]) {
      const scope=decodeScope(scopeInput),doc=createSourceDoc(),revision={id:randomUUID(),scope,sequence:0,writerEpoch:0};
      await this.pool.query('INSERT INTO source_workspaces(workspace_id,scope,head_revision,snapshot,manifest,manifest_hash) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',[scope.workspaceId,scope,revision,Buffer.from(Y.encodeStateAsUpdate(doc)),JSON.stringify([]),await manifestHash(scope,[])]);
      const existing=await this.workspace(scope.workspaceId);if(!sameScope(existing.scope,scope)) throw new Error('Workspace scope configuration mismatch');
      await this.verifyState(existing);for(const file of existing.manifest)await this.cas.read(file.blob);
      const client=await this.pool.connect();
      try { await client.query('BEGIN');await client.query('SELECT workspace_id FROM source_workspaces WHERE workspace_id=$1 FOR UPDATE',[scope.workspaceId]);
        const result=await client.query('UPDATE source_workspaces SET writer_epoch=writer_epoch+1,projector_id=$2,projection_ack=NULL,projection_error=NULL WHERE workspace_id=$1 RETURNING writer_epoch',[scope.workspaceId,this.projectorId]);
        const committed=await client.query('COMMIT');if(committed.command!=='COMMIT')throw new Error('Takeover rolled back');this.epochs.set(scope.workspaceId,Number(result.rows[0].writer_epoch));
      } catch(error){client.release(true);throw error;} client.release();
    }
    for(const [principal,role] of [['alice','owner'],['bob','editor'],['vera','viewer']]) await this.pool.query('INSERT INTO source_memberships(workspace_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[this.config.sharedScope.workspaceId,`user_${principal}`,role]);
    this.ready=true;
  }
  async workspace(workspaceId, client=this.pool, lock=false) {
    const result=await client.query(`SELECT * FROM source_workspaces WHERE workspace_id=$1${lock?' FOR UPDATE':''}`,[workspaceId]);
    if(!result.rowCount)reject('forbidden','Workspace access denied');return result.rows[0];
  }
  async verifyState(row) {
    try {
      const revision=decodeRevision(row.head_revision),doc=loadDoc(row.snapshot),files=readManifest(doc);
      if(row.snapshot.length>LIMITS.snapshotBytes||!sameScope(revision.scope,row.scope)||revision.sequence!==Number(row.head_sequence)||revision.writerEpoch>Number(row.writer_epoch)||canonicalJson(files)!==canonicalJson(row.manifest)||await manifestHash(row.scope,files)!==row.manifest_hash)throw new Error('Stored source mismatch');
    } catch {throw new Error('Stored source integrity check failed');}
  }
  async authorize(context, workspaceId, edit=false, client=this.pool) {
    const row=await this.workspace(workspaceId,client);
    if(!context||!sameScope(context.scope,row.scope))reject('forbidden','Workspace access denied');
    const membership=await client.query(`SELECT * FROM source_memberships WHERE workspace_id=$1 AND user_id=$2${edit&&client!==this.pool?' FOR SHARE':''}`,[workspaceId,context.userId]);
    const current=membership.rows[0];
    const claims=this.contextEpochs.get(context);
    if(!current||current.revoked||claims?.revocationEpoch!==Number(current.revocation_epoch))reject('revoked','Membership is no longer active');
    if(edit&&current.role==='viewer')reject('forbidden','Source editing is not permitted');
    if(edit&&Number(current.version)!==context.membershipVersion)reject('revoked','Membership changed while preparing a write');
    const session=await client.query(`SELECT token_hash,revocation_epoch FROM source_sessions WHERE token_hash=$1 AND workspace_id=$2 AND user_id=$3${edit&&client!==this.pool?' FOR SHARE':''}`,[claims.tokenHash,workspaceId,context.userId]);
    if(!session.rowCount||Number(session.rows[0].revocation_epoch)!==claims.revocationEpoch)reject('forbidden','Authentication required');
    // This second statement runs after every row-lock wait. Transaction-start
    // now() (or a predicate evaluated before FOR SHARE waits) is insufficient.
    const active=await client.query('SELECT expires_at>clock_timestamp() AS active FROM source_sessions WHERE token_hash=$1',[claims.tokenHash]);
    if(!active.rows[0]?.active)reject('forbidden','Authentication required');
    return row;
  }
  async createSession(principal,key) {
    if(typeof key!=='string'||typeof this.config.proofKey!=='string'||Buffer.byteLength(key)!==Buffer.byteLength(this.config.proofKey)||!timingSafeEqual(Buffer.from(key),Buffer.from(this.config.proofKey))||!['alice','bob','vera'].includes(principal))reject('forbidden','Invalid proof session request');
    const membership=(await this.pool.query('SELECT * FROM source_memberships WHERE workspace_id=$1 AND user_id=$2',[this.config.sharedScope.workspaceId,`user_${principal}`])).rows[0];
    if(!membership||membership.revoked)reject('revoked','Membership is no longer active');
    const token=randomBytes(32).toString('hex');
    await this.pool.query("INSERT INTO source_sessions(token_hash,workspace_id,user_id,membership_version,revocation_epoch,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '1 hour')",[tokenHash(token),membership.workspace_id,membership.user_id,membership.version,membership.revocation_epoch]);
    return {token,info:{userId:membership.user_id,scope:this.config.sharedScope,role:membership.role,membershipVersion:Number(membership.version)}};
  }
  tokenFromCookie(header) {
    if(typeof header!=='string')return null;const matches=header.split(';').map(v=>v.trim()).filter(v=>v.startsWith(`${SOURCE_COOKIE}=`));
    if(matches.length!==1)return null;const value=matches[0].slice(SOURCE_COOKIE.length+1);return /^[a-f0-9]{64}$/.test(value)?value:null;
  }
  async session(cookie) {
    const token=this.tokenFromCookie(cookie);if(!token)reject('forbidden','Authentication required');
    const result=await this.pool.query('SELECT s.*,m.role,m.version,m.revoked,m.revocation_epoch AS current_revocation_epoch,w.scope FROM source_sessions s JOIN source_memberships m USING(workspace_id,user_id) JOIN source_workspaces w USING(workspace_id) WHERE s.token_hash=$1 AND s.expires_at>clock_timestamp()',[tokenHash(token)]);
    const row=result.rows[0];if(!row)reject('forbidden','Authentication required');
    if(row.revoked||Number(row.revocation_epoch)!==Number(row.current_revocation_epoch))reject('revoked','Membership is no longer active');
    const context={userId:row.user_id,scope:row.scope,role:row.role,membershipVersion:Number(row.version)};this.contextEpochs.set(context,{revocationEpoch:Number(row.current_revocation_epoch),tokenHash:tokenHash(token)});return context;
  }
  async snapshot(context,workspaceId) {
    const row=await this.authorize(context,workspaceId);await this.verifyState(row);
    return {schemaVersion:2,scope:row.scope,revision:row.head_revision,update:new Uint8Array(row.snapshot),files:row.manifest,manifestHash:row.manifest_hash};
  }
  async upload(context,workspaceId,bytes,digest) {
    await this.authorize(context,workspaceId,true);const stored=await this.cas.put(bytes,digest);
    const metadata={workspaceId,blob:stored.blob,bytes:stored.bytes};await this.fault('blob.before_admission_lock',metadata);
    const client=await this.pool.connect();let sent=false,confirmed=false;
    try{await client.query('BEGIN');await this.workspace(workspaceId,client,true);await this.authorize(context,workspaceId,true,client);await this.fault('blob.admission_locked',metadata);
      await client.query('INSERT INTO source_blobs(workspace_id,hash,bytes) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[workspaceId,stored.blob,stored.bytes]);sent=true;
      const result=await client.query('COMMIT');if(result.command!=='COMMIT')throw new Error('Blob admission did not commit');confirmed=true;return stored;
    }catch(error){if(!sent)try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release(sent&&!confirmed);}
  }
  async readBlob(context,workspaceId,digest) {
    await this.authorize(context,workspaceId);const admitted=await this.pool.query('SELECT bytes FROM source_blobs WHERE workspace_id=$1 AND hash=$2',[workspaceId,digest]);
    if(!admitted.rowCount)reject('forbidden','Blob access denied');return this.cas.read(digest);
  }
  async submit(context,submission) {
    return this.append(context,{...submission,writerEpoch:this.epochs.get(submission.scope.workspaceId),requestHash:await logicalRequestHash(submission)});
  }
  async existingReceipt(client,transaction) {
    const result=await client.query('SELECT request_hash,receipt,sequence,revision_id FROM source_commits WHERE workspace_id=$1 AND operation_id=$2',[transaction.scope.workspaceId,transaction.operationId]);
    if(!result.rowCount)return null;const row=result.rows[0];if(row.request_hash!==transaction.requestHash)reject('idempotency_conflict','Operation identity was reused');
    const receipt=decodeSaved(row.receipt);if(receipt.operationId!==transaction.operationId||receipt.revision.id!==row.revision_id||receipt.revision.sequence!==Number(row.sequence)||!sameScope(receipt.revision.scope,transaction.scope))throw new Error('Stored receipt integrity check failed');return receipt;
  }
  async append(context,transaction) {
    const {writerEpoch,requestHash,...submission}=transaction;
    const workspaceId=transaction.scope.workspaceId;
    await this.authorize(context,workspaceId,true);if(!sameScope(context.scope,transaction.scope))reject('forbidden','Workspace access denied');
    if(await logicalRequestHash(submission)!==requestHash)reject('invalid_source_update','Trusted logical hash mismatch');
    const previous=await this.existingReceipt(this.pool,transaction);if(previous)return previous;
    const client=await this.pool.connect();let begun=false,commitSent=false,confirmed=false;
    const metadata={workspaceId,operationId:transaction.operationId,requestHash,workerId:this.config.runId,writerEpoch};
    try {
      await client.query('BEGIN');begun=true;await this.fault('append.before_lock',metadata);
      const row=await this.workspace(workspaceId,client,true);await this.authorize(context,workspaceId,true,client);
      const duplicate=await this.existingReceipt(client,transaction);if(duplicate){await client.query('ROLLBACK');return duplicate;}
      await this.fault('append.locked_after_receipt_recheck',{...metadata,baseSequence:Number(row.head_sequence)});
      if(Number(row.writer_epoch)!==writerEpoch)reject('stale_writer','Source writer fence changed',true);
      await this.verifyState(row);
      const sequence=Number(row.head_sequence)+1;if(!Number.isSafeInteger(sequence))reject('invalid_source_update','Source sequence exhausted');
      const revision={id:randomUUID(),scope:row.scope,sequence,writerEpoch};
      const candidate=await buildCandidate(row,transaction,revision,this.cas,async digest=>{
        if(!(await client.query('SELECT hash FROM source_blobs WHERE workspace_id=$1 AND hash=$2',[workspaceId,digest])).rowCount)reject('forbidden','Blob is not admitted to this workspace');
      });
      await this.fault('append.candidate_validated',{...metadata,sequence,revisionId:revision.id,manifestHash:candidate.commit.manifestHash});
      await this.authorize(context,workspaceId,true,client);
      for(const blob of candidate.blobReferences)await client.query('INSERT INTO source_blobs(workspace_id,hash,bytes) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[workspaceId,blob.blob,blob.bytes]);
      await client.query('INSERT INTO source_commits(workspace_id,sequence,revision_id,operation_id,request_hash,receipt,update,manifest,manifest_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[workspaceId,sequence,revision.id,transaction.operationId,requestHash,candidate.commit.receipt,Buffer.from(candidate.commit.update),JSON.stringify(candidate.commit.files),candidate.commit.manifestHash]);
      await client.query('INSERT INTO source_outbox(workspace_id,sequence) VALUES($1,$2)',[workspaceId,sequence]);
      await client.query('UPDATE source_workspaces SET head_sequence=$2,head_revision=$3,snapshot=$4,manifest=$5,manifest_hash=$6 WHERE workspace_id=$1',[workspaceId,sequence,revision,Buffer.from(candidate.snapshot),JSON.stringify(candidate.commit.files),candidate.commit.manifestHash]);
      await this.fault('append.before_commit_send',{...metadata,sequence,revisionId:revision.id});commitSent=true;
      const result=await client.query('COMMIT');if(result.command!=='COMMIT')throw new Error('Commit did not commit');confirmed=true;
      // Fault observers may kill this process here; a throwing observer cannot undo a confirmed commit.
      await this.fault('append.commit_confirmed',{...metadata,sequence,revisionId:revision.id});
      return candidate.commit.receipt;
    } catch(error) {
      if(confirmed) { const receipt=await this.existingReceipt(this.pool,transaction);if(receipt)return receipt; }
      if(begun&&!commitSent)try{await client.query('ROLLBACK');}catch{}
      throw error;
    } finally {client.release(commitSent&&!confirmed);}
  }
  async commitsAfter(context,workspaceId,afterSequence) {
    const client=await this.pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const row=await this.authorize(context,workspaceId,false,client);if(afterSequence>Number(row.head_sequence))reject('stale_source','Replay cursor is ahead of source');
      const rows=(await client.query('SELECT * FROM source_commits WHERE workspace_id=$1 AND sequence>$2 AND sequence<=$3 ORDER BY sequence LIMIT $4',[workspaceId,afterSequence,row.head_sequence,LIMITS.pageCommits])).rows;
      const page={schemaVersion:2,scope:row.scope,afterSequence,throughSequence:afterSequence,headRevision:row.head_revision,commits:[]};
      for(const record of rows){const commit=commitFromRow(record);page.commits.push(commit);page.throughSequence=commit.receipt.revision.sequence;
        if(Buffer.byteLength(JSON.stringify({ok:true,value:encodeCommitPage(page)}))>LIMITS.pageBytes){page.commits.pop();page.throughSequence=page.commits.at(-1)?.receipt.revision.sequence??afterSequence;break;}}
      if(page.throughSequence<Number(row.head_sequence)&&!page.commits.length)throw new Error('Durable replay gap or oversized commit');
      await client.query('COMMIT');return page;
    } catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release();}
  }
  async pendingCommits() { return (await this.pool.query('SELECT c.* FROM source_outbox o JOIN source_commits c USING(workspace_id,sequence) WHERE NOT o.delivered ORDER BY c.workspace_id,c.sequence LIMIT 128')).rows.map(commitFromRow); }
  async delivered(commit) { await this.pool.query('UPDATE source_outbox SET delivered=true WHERE workspace_id=$1 AND sequence=$2',[commit.receipt.revision.scope.workspaceId,commit.receipt.revision.sequence]); }
  async projectionStatus(context,workspaceId) {
    const row=await this.authorize(context,workspaceId);
    const ready=row.projection_ack&&canonicalJson(row.projection_ack.revision)===canonicalJson(row.head_revision)&&row.projection_ack.manifestHash===row.manifest_hash;
    return {schemaVersion:2,scope:row.scope,sourceRevision:row.head_revision,state:row.projection_error?'failed':ready?'ready':'pending',acknowledgment:row.projection_ack,...(row.projection_error?{error:row.projection_error}:{})};
  }
  async acknowledgeProjection(projectorId,scope,revision,digest) {
    const client=await this.pool.connect();let committed=false;
    try {
      await client.query('BEGIN');const row=await this.workspace(scope.workspaceId,client,true);
      if(row.projector_id!==projectorId||projectorId!==this.projectorId||!sameScope(scope,row.scope))reject('forbidden','Projector authority changed');
      const expected=row.head_revision.sequence===revision.sequence?{receipt:{revision:row.head_revision},manifest_hash:row.manifest_hash}:(await client.query('SELECT receipt,manifest_hash FROM source_commits WHERE workspace_id=$1 AND sequence=$2',[scope.workspaceId,revision.sequence])).rows[0];
      if(!expected||canonicalJson(expected.receipt.revision)!==canonicalJson(revision)||expected.manifest_hash!==digest)reject('invalid_source_update','Projection acknowledgment does not match source');
      const ack={schemaVersion:2,scope,revision,manifestHash:digest,state:'projected'};
      if(!row.projection_ack||row.projection_ack.revision.sequence<=revision.sequence)await client.query('UPDATE source_workspaces SET projection_ack=$2,projection_error=NULL WHERE workspace_id=$1',[scope.workspaceId,ack]);
      const result=await client.query('COMMIT');if(result.command!=='COMMIT')throw new Error('Projection acknowledgment did not commit');committed=true;return ack;
    }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{client.release(!committed);}
  }
  async projectionFailed(scope,error) { await this.pool.query('UPDATE source_workspaces SET projection_error=$3 WHERE workspace_id=$1 AND projector_id=$2',[scope.workspaceId,this.projectorId,publicError(error)]); }
  async checkpoint(){reject('unsupported_writer','Checkpoint publication requires ARCH-03');}
  async close(){this.ready=false;await this.pool.end();}
}
