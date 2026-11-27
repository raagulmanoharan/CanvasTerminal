import http from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createGateway } from '/workspace/canvas-ide-source-orchestration/proofs/source-collaboration/gateway/gateway.mjs';
const sourcePath='/workspace/canvas-ide-source-orchestration/proofs/source-collaboration/gateway/gateway.mjs';
const sourceBytes=await readFile(sourcePath);
const scope={tenantId:'tenant',roomId:'room',workspaceId:'shared'};
let drip=false,chunks=0,firstDripResolve;
const firstDrip=new Promise(resolve=>{firstDripResolve=resolve});
const servers=[],sockets=new Set(),timers=new Set();
async function listen(server){servers.push(server);server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});server.listen(0,'127.0.0.1');await once(server,'listening');return server.address().port;}
const source=http.createServer((request,response)=>{
 if(drip){response.writeHead(200,{'Content-Type':'application/json'});response.write('{');firstDripResolve();const timer=setInterval(()=>{chunks++;response.write(' ');},100);timers.add(timer);response.on('close',()=>{clearInterval(timer);timers.delete(timer)});return;}
 response.writeHead(200,{'Content-Type':'application/json'});response.end(JSON.stringify({ok:true,value:{userId:'alice',scope,role:'editor',membershipVersion:1}}));
});
const native=http.createServer((req,res)=>res.end('fixture'));
native.on('upgrade',(request,socket)=>{const accept=createHash('sha1').update(request.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);});
let gateway,client,report;
try{
 const sourcePort=await listen(source),nativePort=await listen(native);
 const reservation=http.createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
 const origin=`http://shared.ide.localhost:${port}`;
 gateway=createGateway({runId:'review-deadline-fixture',scope,origin,source:{hostname:'127.0.0.1',port:sourcePort},theia:{hostname:'127.0.0.1',port:nativePort}});
 gateway.server.listen(port,'127.0.0.1');await once(gateway.server,'listening');
 client=await new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port,path:'/socket.io/?EIO=4&transport=websocket',headers:{host:`shared.ide.localhost:${port}`,origin,cookie:'canvas_source_proof=fixture; theia-connection-token=fixture',connection:'Upgrade',upgrade:'websocket','sec-websocket-key':'MDEyMzQ1Njc4OWFiY2RlZg==','sec-websocket-version':'13'}},res=>reject(new Error(`Unexpected status ${res.statusCode}`)));req.on('upgrade',(response,socket)=>{socket.on('error',()=>{});resolve({socket,status:response.statusCode})});req.on('error',reject);req.end();});
 drip=true;await firstDrip;const began=Date.now();await new Promise(resolve=>setTimeout(resolve,2600));
 report={reviewedCommit:'d22329086e02cb271cb2e76200bf77cef0533f3c',sourceSha256:createHash('sha256').update(sourceBytes).digest('hex'),boundary:'Actual gateway with local HTTP/TCP fixtures only; no source service, Theia, providers or containers.',positiveUpgradeStatus:client.status,elapsedAfterIntrospectionBodyStartedMs:Date.now()-began,dripChunks:chunks,expected:'Native socket closes within the absolute 2000ms introspection deadline plus scheduling tolerance',nativeSocketStillOpen:!client.socket.destroyed,passed:client.socket.destroyed};
}catch(error){report={setupError:error.stack,passed:false};}
finally{client?.socket.destroy();await gateway?.close();for(const timer of timers)clearInterval(timer);for(const socket of sockets)socket.destroy();await Promise.all(servers.map(server=>server.listening?new Promise(resolve=>server.close(resolve)):Promise.resolve()));}
await writeFile('/tmp/canvas-arch02-gateway-review-d223290/deadline-before.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));process.exitCode=report.passed?0:1;
