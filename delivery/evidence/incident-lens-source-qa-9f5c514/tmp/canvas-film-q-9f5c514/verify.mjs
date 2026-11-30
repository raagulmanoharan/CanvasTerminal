import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {createFileServer,createCaptureSession,initializeSession,closeCaptureSession,getCompositionDuration,captureFrame} from '/tmp/canvas-film-map-tool/node_modules/@hyperframes/producer/dist/index.js';
const out='/tmp/canvas-film-q-9f5c514';
const src='/tmp/canvas-film-source-9f5c514';
const ledger=JSON.parse(await readFile(src+'.json','utf8'));
const report={subject:ledger.commit,scope:'Independent offline film semantics, seek determinism, gesture geometry, and player bridge; not whole-film approval or product acceptance',started:new Date().toISOString(),checks:[],samples:{},gestures:[],screenshots:[],runtimeErrors:[],sourceBefore:{},sourceAfter:{},player:[],fatal:null};
const sha=b=>createHash('sha256').update(b).digest('hex');
const check=(id,pass,evidence)=>{report.checks.push({id,status:pass?'pass':'fail',evidence});console.log(JSON.stringify({id,status:pass?'pass':'fail'}));};
async function hashes(){return Object.fromEntries(await Promise.all(Object.keys(ledger.files).map(async f=>[f,sha(await readFile(join(src,f)))])))}
const save=()=>writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let server,session;
try{
 await mkdir(out,{recursive:true});
 report.sourceBefore=await hashes();
 check('source-ledger-before',Object.entries(ledger.files).every(([f,h])=>report.sourceBefore[f]===h),{files:Object.keys(ledger.files).length});
 server=await createFileServer({projectDir:src,port:0});
 report.sdk={package:'@hyperframes/producer',version:'0.10.0',serverUrl:server.url,options:{width:1920,height:1080,fps:30,format:'png'}};
 session=await createCaptureSession(server.url,join(out,'frames'),report.sdk.options,null);
 session.page.on('pageerror',e=>report.runtimeErrors.push({kind:'pageerror',text:String(e)}));
 session.page.on('console',m=>{if(m.type()==='error')report.runtimeErrors.push({kind:'console',text:m.text(),location:m.location()})});
 session.page.on('response',r=>{if(r.status()>=400)report.runtimeErrors.push({kind:'http',status:r.status(),url:r.url()})});
 session.page.on('requestfailed',r=>report.runtimeErrors.push({kind:'requestfailed',url:r.url(),failure:r.failure()}));
 await initializeSession(session);
 report.sdk.browser=await session.browser.version();
 report.sdk.executablePath=process.env.PUPPETEER_EXECUTABLE_PATH;
 report.duration=await getCompositionDuration(session);
 report.spec=await session.page.evaluate(()=>({spec:window.__filmSpec,timelineDuration:window.__timelines?.['incident-lens']?.duration(),viewport:{width:innerWidth,height:innerHeight}}));
 check('duration-and-frame',report.duration===150&&report.spec.timelineDuration===150&&report.spec.viewport.width===1920&&report.spec.viewport.height===1080,report.spec);
 async function seek(t){await session.page.evaluate(t=>{if(window.__hf?.seek)window.__hf.seek(t);else for(const tl of Object.values(window.__timelines||{}))tl.seek(t).pause();},t);await wait(80)}
 async function state(t){await seek(t);return await session.page.evaluate(()=>{
  const round=n=>Math.round(n*1000)/1000;
  const box=e=>{const r=e.getBoundingClientRect();return Object.fromEntries(['x','y','width','height','top','bottom','left','right'].map(k=>[k,round(r[k])]))};
  const opacity=e=>{let o=1;for(let p=e;p;p=p.parentElement){let c=getComputedStyle(p);if(c.display==='none'||c.visibility==='hidden')return 0;o*=Number(c.opacity)}return round(o)};
  const selectors='[data-state],.focus-state,.review-state,.code-state,#code-panel,#regression-focus,#update-summary,#expanded-preview,#review-panel,#api-ui-edge,#edge-v1,#edge-v2-available,#edge-v2';
  const elements=Object.fromEntries([...document.querySelectorAll(selectors)].map(e=>[e.id,{opacity:opacity(e),rect:box(e),text:(e.innerText??e.textContent??'').replace(/\s+/g,' ').trim(),data:{...e.dataset}}]));
  const previews=[...document.querySelectorAll('.app-preview')].map(e=>({parent:e.closest('[data-state]')?.id||e.parentElement.id,opacity:opacity(e),data:{...e.dataset},metric:e.querySelector('.metric-value')?.textContent,label:e.querySelector('.metric-label')?.textContent,events:e.querySelector('.event-line')?.textContent}));
  return {time:round(window.__timelines['incident-lens'].time()),elements,previews};
 })}
 const times=[39.9,43,45.75,48.6,61.1,61.2,61.6,62.5,62.95,75.6,78.3,86.5,90.45,91.5,98.15,100.5,103.7,108.5,116.15,118.2,122,129.15,133.5,136.95,138,140,142.5,149.9];
 for(const t of times)report.samples[t]=await state(t);
 const s=t=>report.samples[t];const op=(t,id)=>s(t).elements[id]?.opacity||0;const text=(t,id)=>s(t).elements[id]?.text||'';const data=(t,id)=>s(t).elements[id]?.data||{};
 check('connect-does-not-run-ui',op(43,'ui-linked')>.99&&op(43,'ui-running-v1')===0,{uiLinked:op(43,'ui-linked'),uiRunning:op(43,'ui-running-v1')});
 check('regression-fail-after-run',op(61.1,'regression-ready')>.99&&op(61.1,'regression-failed')===0&&op(61.6,'regression-running')>0&&op(61.6,'regression-failed')===0&&op(62.5,'regression-failed')>0&&op(62.95,'regression-failed')>.99,{ready:op(61.1,'regression-ready'),failureBeforeClick:op(61.1,'regression-failed'),running:op(61.6,'regression-running'),failureWhileStarting:op(61.6,'regression-failed'),failureAfterRun:op(62.5,'regression-failed'),settledFailure:text(62.95,'regression-failed')});
 check('v2-available-ui-still-v1',op(86.5,'api-v2')>.99&&data(86.5,'ui-update').selectedInput==='v1'&&op(86.5,'ui-update')>.99&&op(86.5,'ui-v2-running')===0,{api: data(86.5,'api-v2'),ui:data(86.5,'ui-update'),text:text(86.5,'ui-update')});
 check('explicit-update-retains-labelled-old-preview',data(91.5,'ui-v2-running').selectedInput==='v2'&&data(91.5,'ui-v2-running').previewGeneration==='1'&&op(91.5,'ui-v2-running')>.99&&text(91.5,'ui-v2-running').includes('Previous preview · updating'),{data:data(91.5,'ui-v2-running'),text:text(91.5,'ui-v2-running')});
 check('stop-acknowledgement-before-edit',op(100.5,'ui-stopping')>.99&&op(100.5,'code-panel')===0&&op(103.7,'ui-human')>.99&&op(103.7,'code-before')>.99&&op(103.7,'code-after')===0&&op(108.5,'code-after')>.99,{stopping:text(100.5,'ui-stopping'),codeBefore:op(103.7,'code-before'),codeAfterBeforeEdit:op(103.7,'code-after'),ack:text(103.7,'ui-human'),edit:text(108.5,'code-after')});
 check('resume-retains-human-edit',op(118.2,'ui-resumed')>.99&&text(118.2,'ui-resumed').includes('Maya edit retained')&&data(118.2,'ui-resumed').attempt==='ui-4'&&op(122,'ui-fresh')>.99&&s(122).previews.some(p=>p.parent==='ui-fresh'&&p.opacity>.99&&p.metric==='73'&&p.label==='customers impacted'&&p.events.includes('286')),{resumed:data(118.2,'ui-resumed'),text:text(118.2,'ui-resumed'),preview:s(122).previews.filter(p=>p.opacity>.99)});
 check('checks-and-apply-separate',op(133.5,'checks-passed')>.99&&op(133.5,'review-checked')>.99&&op(133.5,'review-applied')===0&&op(133.5,'ui-applied')===0&&op(136.95,'review-applied')===0&&op(138,'review-applied')>.99&&op(138,'ui-applied')>.99,{checks:text(133.5,'checks-passed'),reviewBefore:text(133.5,'review-checked'),applyBeforeClick:op(136.95,'review-applied'),applied:text(138,'review-applied')});
 const previews=s(142.5).previews.filter(p=>p.opacity>.99);const keys=['previewResource','previewGeneration','incident','filter'];
 check('expanded-same-preview-resource',previews.length===2&&keys.every(k=>previews[0].data[k]===previews[1].data[k])&&previews.every(p=>p.metric==='73'),previews);
 // Independent expected actor, not derived from pointer positions or film spec.
 const actors={'api-run-v1':'leo','ui-run-scaffold':'maya','publish-api-v1':'leo','accept-input-run':'maya','run-regression':'leo','api-run-v2':'leo','publish-api-v2':'leo','update-input-run':'maya','take-control':'maya','resume-with-changes':'maya','run-final-checks':'leo','apply-reviewed-changes':'leo','expand-preview':'maya','share-preview':'maya-screen'};
 for(const [id,t] of report.spec.spec.clickTargets){
  await seek(t);
  const geometry=await session.page.evaluate(({id,actor})=>{
   const el=document.getElementById(id),p=document.getElementById(actor),sv=p?.querySelector('svg');
   const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom}};
   const opacity=e=>{let o=1;for(let n=e;n;n=n.parentElement){const c=getComputedStyle(n);if(c.display==='none'||c.visibility==='hidden')return 0;o*=+c.opacity}return o};
   if(!el||!sv)return {missing:!el?'target':'pointer'};
   const pt=new DOMPoint(3,2).matrixTransform(sv.getScreenCTM());const b=rect(el);
   const inside=pt.x>=b.left&&pt.x<=b.right&&pt.y>=b.top&&pt.y<=b.bottom;
   const inViewport=pt.x>=0&&pt.x<=innerWidth&&pt.y>=0&&pt.y<=innerHeight;
   const targetWithinViewport=b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight;
   return {actor,target:b,pointer:rect(p),hotspot:{x:pt.x,y:pt.y},targetOpacity:opacity(el),pointerOpacity:opacity(p),inside,inViewport,targetWithinViewport,distanceToRect:Math.hypot(Math.max(b.left-pt.x,0,pt.x-b.right),Math.max(b.top-pt.y,0,pt.y-b.bottom))};
  },{id,actor:actors[id]});
  report.gestures.push({id,t,...geometry});
 }
 const misses=report.gestures.filter(g=>!g.inside||!g.inViewport||g.targetOpacity<.95||g.pointerOpacity<.95);
 check('all-gesture-hotspots-hit-targets',misses.length===0,{count:report.gestures.length,misses});
 // Seek invariance: the same t reached forward, reverse, and via non-monotonic jumps.
 const selected=[61.1,61.6,62.5,86.5,91.5,100.5,103.7,108.5,118.2,133.5,138,142.5];
 const normalize=x=>JSON.stringify(x);
 report.determinism={reverse:[],jump:[]};
 await seek(149.9);
 for(const t of [...selected].reverse()){const actual=await state(t);report.determinism.reverse.push({t,equal:normalize(actual)===normalize(report.samples[t])});}
 const shuffled=[108.5,61.1,142.5,86.5,61.6,138,100.5,62.5,118.2,103.7,133.5,91.5];
 for(const t of shuffled){const actual=await state(t);report.determinism.jump.push({t,equal:normalize(actual)===normalize(report.samples[t])});}
 check('reverse-and-jump-match-direct',Object.values(report.determinism).flat().every(x=>x.equal),report.determinism);
 for(const t of [61.1,61.6,62.5,86.5,91.5,100.5,103.7,108.5,118.2,133.5,138,142.5,147.5,149.9]){
  const result=await captureFrame(session,Math.round(t*30),t,Math.round(t*100));report.screenshots.push({t,...result});
 }
 await save();
 // Retain SDK-owned browser lifecycle; navigate to offline source and compiled player only.
 async function verifyPlayer(name,url){
  const p={name,url,checks:[],errors:[]};report.player.push(p);
  const pc=(id,pass,evidence)=>{p.checks.push({id,status:pass?'pass':'fail',evidence});console.log(JSON.stringify({player:name,id,status:pass?'pass':'fail'}));};
  try{
   await session.page.goto(url,{waitUntil:'load',timeout:30000});
   await session.page.waitForFunction(()=>{const el=document.querySelector('#play-toggle');return el&&!el.disabled},{timeout:10000});
   const frame=session.page.frames().find(f=>f!==session.page.mainFrame());
   if(!frame)throw Error('Film iframe unavailable');
   const read=async()=>({parent:await session.page.evaluate(()=>({origin:location.origin,label:document.querySelector('.concept-note')?.textContent,play:document.querySelector('#play-toggle').textContent,pressed:document.querySelector('#play-toggle').getAttribute('aria-pressed'),clock:document.querySelector('#clock').value,status:document.querySelector('#player-status').textContent,chapters:[...document.querySelectorAll('#chapters button')].map(x=>({start:x.dataset.start,current:x.getAttribute('aria-current'),disabled:x.disabled})),scrub:document.querySelector('#scrub').value})),child:await frame.evaluate(()=>({origin:location.origin,time:window.__timelines?.['incident-lens']?.time(),paused:window.__timelines?.['incident-lens']?.paused(),duration:window.__timelines?.['incident-lens']?.duration()}))});
   let value=await read();pc('loaded-controls-ready',value.parent.chapters.length===8&&value.parent.chapters.every(x=>!x.disabled)&&value.child.duration===150,value);
   await session.page.click('#play-toggle');await wait(600);value=await read();pc('play-advances-actual-timeline',value.child.time>.1&&!value.child.paused&&value.parent.pressed==='true',value);
   await session.page.click('#play-toggle');await wait(220);const paused=await read();await wait(300);value=await read();pc('pause-stops-actual-timeline',value.child.paused&&Math.abs(value.child.time-paused.child.time)<.005&&value.parent.pressed==='false',value);
   await session.page.evaluate(()=>{const el=document.querySelector('#scrub');el.value='86.5';el.dispatchEvent(new Event('input',{bubbles:true}))});await wait(220);value=await read();pc('scrub-seeks-and-pauses',Math.abs(value.child.time-86.5)<.001&&value.child.paused&&value.parent.clock==='1:26 / 2:30',value);
   await session.page.click('#chapters button[data-start="96"]');await wait(220);value=await read();pc('chapter-seeks-actual-timeline',Math.abs(value.child.time-96)<.001&&value.child.paused&&value.parent.chapters.find(x=>x.start==='96')?.current==='true',value);
   await session.page.click('#replay');await wait(300);value=await read();pc('replay-restarts-actual-timeline',value.child.time<2&&!value.child.paused,value);
   await session.page.click('#play-toggle');await wait(150);
   await session.page.evaluate(()=>{const el=document.querySelector('#scrub');el.value='150';el.dispatchEvent(new Event('input',{bubbles:true}))});await wait(220);value=await read();pc('end-state-observed',value.child.time===150&&value.parent.play.includes('again'),value);
   await session.page.click('#play-toggle');await wait(300);value=await read();pc('play-again-restarts',value.child.time<2&&!value.child.paused,value);
   await session.page.click('#play-toggle');await wait(150);
   p.final=await read();
   p.screenshot=join(out,`player-${name}.png`);await session.page.screenshot({path:p.screenshot});
  }catch(e){p.errors.push(String(e?.stack||e));console.log(JSON.stringify({player:name,error:String(e)}));}
 }
 await verifyPlayer('source',new URL('player.html',server.url.endsWith('/')?server.url:server.url+'/').href);
 report.player.push({name:'compiled-opaque-file',status:'not_run_due_policy',checks:[],errors:[],reason:'Prior 2438017 file:// load blocked by browser administration; root explicitly forbids retry or bypass.'});
 check('runtime-no-errors',report.runtimeErrors.length===0,report.runtimeErrors);
}catch(e){report.fatal=String(e?.stack||e);console.error(report.fatal)}
finally{
 if(session)await closeCaptureSession(session).catch(e=>{report.cleanupError=String(e)});
 if(server)server.close();
 report.sourceAfter=await hashes();
 check('source-ledger-after-unchanged',Object.entries(ledger.files).every(([f,h])=>report.sourceAfter[f]===h),{files:Object.keys(ledger.files).length});
 report.finished=new Date().toISOString();
 report.counts={passed:report.checks.filter(x=>x.status==='pass').length,failed:report.checks.filter(x=>x.status==='fail').length,playerPassed:report.player.flatMap(p=>p.checks).filter(x=>x.status==='pass').length,playerFailed:report.player.flatMap(p=>p.checks).filter(x=>x.status==='fail').length};
 report.qualification='Bounded 9f5c514 offline film evidence only; no overall film, hosted Site, real users or product acceptance. Compiled opaque file player not_run_due_policy. MP4 pending.';
 await save();
 console.log(JSON.stringify({report:join(out,'report.json'),...report.counts,fatal:report.fatal}));
 process.exitCode=report.fatal||report.counts.failed||report.counts.playerFailed||report.player.some(p=>p.errors.length)?1:0;
}
