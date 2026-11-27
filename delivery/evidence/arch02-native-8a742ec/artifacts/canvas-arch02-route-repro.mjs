import http from 'node:http';import assert from'node:assert/strict';import{createRequire}from'node:module';import fs from'node:fs';
const require=createRequire('/workspace/canvas-ide-integration/package.json');const{chromium}=require('playwright');
const mode=process.argv[2];assert.ok(['unsafe','wait-for-continue'].includes(mode));const evidence={mode,scope:'Verifier transport lifecycle only; no Canvas resources',failures:[]};
const server=http.createServer((req,res)=>{req.resume();res.setHeader('Content-Type',req.method==='POST'?'application/json':'text/html');res.end(req.method==='POST'?'{}':'<!doctype html><title>Q route lifecycle fixture</title>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const context=await browser.newContext(),page=await context.newPage();await page.goto(`http://127.0.0.1:${server.address().port}/`);
 let release,reached,finished;const gate=new Promise(r=>{release=r;}),ready=new Promise(r=>{reached=r;}),settled=new Promise(r=>{finished=r;});
 const handler=async route=>{reached();await gate;try{await route.continue();evidence.continued=true;}catch(e){evidence.failures.push({name:e.name,message:e.message});}finally{finished();}};
 await context.route('**/append',handler);const fetch=page.evaluate(()=>window.fetch('/append',{method:'POST',body:'{}'}).then(r=>r.status));await ready;release();
 if(mode==='wait-for-continue')await settled;
 await context.unroute('**/append',handler);await settled;evidence.responseStatus=await fetch;assert.equal(evidence.failures.length,0,'Verifier route release must not race unroute');assert.equal(evidence.responseStatus,200);evidence.result='passed';
}catch(e){evidence.result='failed';evidence.error={name:e.name,message:e.message};process.exitCode=1;}
finally{if(browser)await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(`/tmp/canvas-arch02-route-repro-${mode}.json`,JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence));}
