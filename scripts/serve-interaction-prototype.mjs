import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../apps/interaction-prototype/dist/', import.meta.url));
const assets = new Map([['/', ['index.html','text/html; charset=utf-8']],['/index.html',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/app.css',['app.css','text/css; charset=utf-8']],['/app.js.LEGAL.txt',['app.js.LEGAL.txt','text/plain; charset=utf-8']],['/third-party-notices.txt',['third-party-notices.txt','text/plain; charset=utf-8']]]);
export function prototypeAsset(pathname) { return assets.get(pathname) ?? null; }
export function createPrototypeServer() {
  return createServer(async (request,response) => {
    const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data:; object-src 'none'; base-uri 'none'"};
    if(!['GET','HEAD'].includes(request.method)){response.writeHead(405,{...headers,Allow:'GET, HEAD'});response.end();return;}
    const pathname=new URL(request.url,'http://prototype.local').pathname;
    if(pathname==='/favicon.ico'){response.writeHead(204,headers);response.end();return;}
    const asset=prototypeAsset(pathname);
    if(!asset){response.writeHead(404,headers);response.end('No execution or source API exists in this prototype.');return;}
    try {const body=await readFile(resolve(root,asset[0]));response.writeHead(200,{...headers,'Content-Type':asset[1]});response.end(request.method==='HEAD'?undefined:body);}
    catch{response.writeHead(503,headers);response.end('Build the interaction prototype before serving it.');}
  });
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let port=4314,host='127.0.0.1';
  for(let i=2;i<process.argv.length;i++){if(process.argv[i]==='--port')port=Number(process.argv[++i]);else if(process.argv[i]==='--host')host=process.argv[++i];else throw new Error('Usage: serve-interaction-prototype.mjs [--port PORT] [--host HOST]');}
  if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid prototype port');
  const server=createPrototypeServer();server.listen(port,host,()=>console.log(`Interaction prototype at http://${host}:${port}; fixture data only, no commands or agents execute.`));
}
