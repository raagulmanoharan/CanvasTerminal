import { readFile } from 'node:fs/promises';
import { SourceServer } from './server.js';
const file=process.env.SOURCE_CONFIG_FILE;
if(!file)throw new Error('SOURCE_CONFIG_FILE is required');
const config=JSON.parse(await readFile(file,'utf8'));
const server=new SourceServer(config);
try{await server.start();console.log(JSON.stringify({event:'source-listening',runId:config.runId,port:server.server.address.port}));}
catch{console.error(JSON.stringify({event:'source-start-failed',runId:config.runId}));process.exitCode=1;await server.authority.close();}
let stopping=false;
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{if(stopping)return;stopping=true;await server.close();});
