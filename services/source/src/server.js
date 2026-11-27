import { Server } from '@hocuspocus/server';
import { Y, LIMITS, SOURCE_COOKIE, object, id, hash, counter, decodeSubmission,
  encodeSnapshot, encodeCommit, encodeCommitPage, sameScope, SourceProtocolError } from '@canvas/source-runtime';
import { Authority } from './authority.js';
import { Projector } from './projector.js';
import { errorStatus, publicError, reject, noFault } from './errors.js';

async function readBody(request,maximum) {
  const length=request.headers['content-length'];if(length!==undefined&&(!/^\d+$/.test(length)||Number(length)>maximum))reject('invalid_source_update','Request exceeds bounds');
  return new Promise((resolve,rejectRead)=>{
    const chunks=[];let size=0,done=false;
    request.on('data',chunk=>{if(done)return;size+=chunk.length;if(size>maximum){done=true;request.pause();rejectRead(new SourceProtocolError('Request exceeds bounds'));return;}chunks.push(chunk);});
    request.once('end',()=>{if(!done){done=true;resolve(Buffer.concat(chunks,size));}});
    request.once('error',()=>{if(!done){done=true;rejectRead(new SourceProtocolError('Request body failed'));}});
    request.once('aborted',()=>{if(!done){done=true;rejectRead(new SourceProtocolError('Request body aborted'));}});
  });
}
async function jsonBody(request) {
  if(request.headers['content-type']?.split(';')[0]!=='application/json')reject('invalid_source_update','JSON content type required');
  const body=await readBody(request,LIMITS.requestBytes);try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));}catch{reject('invalid_source_update','Malformed JSON request');}
}
function send(response,status,value) {if(response.writableEnded)return;response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(status>=400?{'Connection':'close'}:{})});response.end(JSON.stringify(value));}

export class SourceServer {
  constructor(config,fault=noFault) {
    this.config=config;this.fault=fault;this.authority=new Authority(config,fault);this.projector=new Projector(this.authority,fault);this.streams=new Set();this.sockets=new Set();this.working=false;
    this.server=new Server({port:config.port??8080,address:config.listenHost??'0.0.0.0',quiet:true,stopOnSignals:false,timeout:30000,debounce:0,maxDebounce:0,yDocOptions:{gc:false},websocketOptions:{maxPayload:LIMITS.requestBytes},
      onRequest:async({request,response})=>{await this.http(request,response);throw null;},
      onUpgrade:async({request,socket})=>{
        try{if(new URL(request.url,'http://source').pathname!=='/source-sync'||request.headers.origin!==this.config.allowedOrigin)reject('forbidden','Upgrade denied');await this.authority.session(request.headers.cookie);}
        catch{socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');throw null;}
      },
      onAuthenticate:async({requestHeaders,documentName,connectionConfig})=>{
        if(requestHeaders.get('origin')!==this.config.allowedOrigin)reject('forbidden','Origin denied');
        const cookie=requestHeaders.get('cookie'),context=await this.authority.session(cookie);await this.authority.authorize(context,id(documentName));connectionConfig.readOnly=true;return {cookie,member:context};
      },
      onLoadDocument:async({document,documentName})=>{const row=await this.authority.workspace(documentName);await this.authority.verifyState(row);Y.applyUpdate(document,new Uint8Array(row.snapshot),'durable-bootstrap');return document;},
      connected:async({connection})=>{this.sockets.add(connection);},
      onDisconnect:async({socketId})=>{for(const connection of this.sockets)if(connection.socketId===socketId)this.sockets.delete(connection);},
      beforeSync:async({connection,type})=>{
        const context=await this.authority.session(connection.context.cookie);await this.authority.authorize(context,connection.document.name);
        connection.readOnly=true;
        // Hocuspocus's readOnly path rejects Update and mutating SyncStep2. It may
        // acknowledge a redundant handshake; this never yields a saved receipt.
      },
    });
  }
  async start(){await this.authority.initialize();await this.projector.run();await this.server.listen();this.timer=setInterval(()=>void this.tick(),100);this.timer.unref();return this;}
  async validateConnections() {
    for(const entry of [...this.streams])try {const context=await this.authority.session(entry.cookie);await this.authority.authorize(context,entry.workspaceId);}catch(error){entry.response.write(`event: source-error\ndata: ${JSON.stringify(publicError(error))}\n\n`);entry.response.end();this.streams.delete(entry);}
    for(const connection of [...this.sockets])try{const context=await this.authority.session(connection.context.cookie);await this.authority.authorize(context,connection.document.name);}catch{connection.close({code:4403,reason:'Source access ended'});connection.webSocket.close(4403,'Source access ended');this.sockets.delete(connection);}
  }
  async tick() {
    if(this.working||!this.authority.ready)return;this.working=true;
    try {
      await this.validateConnections();
      for(const commit of await this.authority.pendingCommits()) {
        const revision=commit.receipt.revision,metadata={workspaceId:revision.scope.workspaceId,sequence:revision.sequence,revisionId:revision.id};
        await this.fault('outbox.claimed',metadata);await this.validateConnections();await this.fault('publisher.before_apply',metadata);
        const document=this.server.hocuspocus.documents.get(revision.scope.workspaceId);
        if(document)Y.applyUpdate(document,commit.update,'committed-outbox');
        await this.fault('publisher.after_apply',metadata);
        const data=`event: commit\ndata: ${JSON.stringify(encodeCommit(commit))}\n\n`;
        for(const entry of this.streams)if(entry.workspaceId===revision.scope.workspaceId){if(entry.response.writableLength>LIMITS.pageBytes){entry.response.end();this.streams.delete(entry);}else entry.response.write(data);}
        await this.fault('outbox.after_publish_before_progress',metadata);await this.authority.delivered(commit);await this.fault('outbox.progress_committed',metadata);
      }
      try{await this.projector.run();}catch(error){await this.authority.projectionFailed(this.config.sharedScope,error);}
    } catch { /* A failed publisher retains the durable outbox for the next pass. */ }
    finally{this.working=false;}
  }
  async http(request,response) {
    try {
      const url=new URL(request.url,'http://source');
      if(url.pathname==='/health'&&request.method==='GET'){let ready=this.authority.ready;try{if(ready)await this.authority.pool.query('SELECT 1');}catch{ready=false;}send(response,ready?200:503,{runId:this.config.runId,ready});return;}
      if(request.method!=='GET'&&request.headers.origin!==this.config.allowedOrigin)reject('forbidden','Origin denied');
      if(url.pathname==='/__source-proof/session') {
        if(request.method==='POST') {const body=await jsonBody(request);object(body,['principal','proofKey']);const session=await this.authority.createSession(body.principal,body.proofKey);response.setHeader('Set-Cookie',`${SOURCE_COOKIE}=${session.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600`);send(response,200,{ok:true,value:session.info});return;}
        if(request.method==='GET'){const context=await this.authority.session(request.headers.cookie);send(response,200,{ok:true,value:context});return;}
      }
      const match=/^\/api\/v1\/workspaces\/([^/]+)\/source\/(snapshot|append|commits|events|projection|blobs)(?:\/([^/]+))?$/.exec(url.pathname);
      if(!match){send(response,404,{ok:false,error:{code:'unsupported_writer',retryable:false,message:'Unsupported source route'}});return;}
      const workspaceId=id(match[1]),action=match[2];let context;
      try{context=await this.authority.session(request.headers.cookie);}catch(error){const e=publicError(error);send(response,e.code==='revoked'?403:401,{ok:false,error:e});return;}
      await this.authority.authorize(context,workspaceId,request.method==='POST');
      if(request.method==='POST')await this.fault('http.before_body',{workspaceId,action});
      let value;
      if(action==='snapshot'&&request.method==='GET'&&!match[3])value=encodeSnapshot(await this.authority.snapshot(context,workspaceId));
      else if(action==='append'&&request.method==='POST'&&!match[3]) {
        const submission=decodeSubmission(await jsonBody(request));if(submission.scope.workspaceId!==workspaceId||!sameScope(submission.scope,context.scope))reject('forbidden','Workspace access denied');
        value=await this.authority.submit(context,submission);await this.fault('append.before_receipt_response',{workspaceId,operationId:value.operationId,sequence:value.revision.sequence});
      } else if(action==='commits'&&request.method==='GET'&&!match[3]) {
        const cursor=url.searchParams.get('afterSequence');if(!cursor||!/^(0|[1-9][0-9]*)$/.test(cursor)||[...url.searchParams.keys()].some(key=>key!=='afterSequence')||url.searchParams.getAll('afterSequence').length!==1)reject('invalid_source_update','Invalid replay cursor');
        value=encodeCommitPage(await this.authority.commitsAfter(context,workspaceId,counter(Number(cursor))));
      } else if(action==='events'&&request.method==='GET'&&!match[3]) {
        response.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});response.write(': source-ready\n\n');
        const entry={response,workspaceId,cookie:request.headers.cookie};this.streams.add(entry);response.on('close',()=>this.streams.delete(entry));return;
      } else if(action==='projection'&&request.method==='GET'&&!match[3])value=await this.authority.projectionStatus(context,workspaceId);
      else if(action==='blobs'&&request.method==='POST'&&!match[3]) {
        if(request.headers['content-type']!=='application/octet-stream')reject('invalid_source_update','Binary content type required');
        value=await this.authority.upload(context,workspaceId,new Uint8Array(await readBody(request,LIMITS.blobBytes)),hash(request.headers['x-content-sha256']));
      } else if(action==='blobs'&&request.method==='GET'&&match[3]) {
        const bytes=await this.authority.readBlob(context,workspaceId,hash(match[3]));response.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});response.end(bytes);return;
      } else reject('unsupported_writer','Unsupported source operation');
      send(response,200,{ok:true,value});
    } catch(error) {const e=publicError(error);send(response,e.code==='forbidden'&&e.message==='Authentication required'?401:errorStatus(e),{ok:false,error:e});}
  }
  async close(){clearInterval(this.timer);for(const stream of this.streams)stream.response.end();for(const connection of this.sockets)connection.close();await this.server.destroy();while(this.working)await new Promise(resolve=>setTimeout(resolve,10));await this.authority.close();}
}
