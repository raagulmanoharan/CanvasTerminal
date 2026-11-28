// Independent exact-native-hook COMPONENT probe; not a real TS provider/UI/DB proof.
// AUTHORING ONLY until independent V review approves these exact bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fixture, initial, names } from './q-fixture.mjs';
import { nativeHarness, CancellationToken, CancellationTokenSource } from './native-harness.mjs';
import { URI } from './source/node_modules/@theia/monaco-editor-core/esm/vs/base/common/uri.js';
import { ResourceEdit } from './source/node_modules/@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import { getFileText } from './source/node_modules/@canvas/source-runtime/index.js';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex'),inputs=JSON.parse(fs.readFileSync(new URL('inputs.json',import.meta.url)));
assert.equal(inputs.sourceCommit,'022223463d4e32fa557f9b47af9ecef1720b2d32');
for(const[path,entry]of Object.entries(inputs.gitFiles))assert.equal(digest(fs.readFileSync(new URL('source/'+path,import.meta.url))),entry.sha256,path);
const output=resolve(process.env.Q61_NATIVE_OUT??'/tmp/BUG061-Q-NATIVE-OUTPUT-NOT-AUTHORIZED');assert.ok(process.env.Q61_NATIVE_OUT&&output.startsWith('/tmp/'),'Choose one NEW output directory only after independent approval');fs.mkdirSync(output,{recursive:false});
const all=[],deferred=()=>{let release;const promise=new Promise(resolve=>{release=resolve;});return{promise,release};},stale=e=>e.code==='stale_source',semantics=f=>f.effects.filter(e=>e.kind==='semantic');
function noEffects(f,h){assert.deepEqual(f.effects,[]);assert.deepEqual(h.commands,[]);}
function noLeaks(h){assert.deepEqual(h.counters(),{modelSubscriptions:0,registrySubscriptions:0,discoveryTimers:0});}
function currentIntent(f,keys=['A','B']){return Object.fromEntries(keys.map(key=>[key,f.native.get(key).value.replaceAll(names.old,names.next)]));}
function component(id,title,body){test(id+' '+title,{timeout:15000},async()=>{const f=fixture(id),h=nativeHarness(f);let result='failed',failure;try{await body(f,h);result='passed';}catch(e){failure={name:e.name,message:e.message,code:e.code,stack:e.stack};throw e;}finally{h.close();const record={id,title,result,failure,events:f.events,effects:f.effects,commands:h.commands,messages:h.messages,unexpectedNativeErrors:h.unexpected,counters:h.counters(),finalState:f.state(),scope:'Exact extracted native functions + real source helper/service/conversion/gate with controlled providers/models/transport'};all.push(record);fs.writeFileSync(output+'/'+id+'.json',JSON.stringify(record,null,2)+'\n');f.close();}});}
function assertCaptureBefore(f,providerEvent){const capture=f.events.find(e=>e.event==='native-capture-complete'),provider=f.events.find(e=>e.event===providerEvent),mutation=f.events.find(e=>e.event==='controlled-commit');assert.ok(capture&&provider&&mutation&&capture.sequence<provider.sequence&&provider.sequence<mutation.sequence,'Actual native capture must precede held provider invocation and peer mutation');}
component('Q61-N00','actual RenameSkeleton captures before delayed provider and rejects second-file staleness',async(f,h)=>{
 const entered=deferred(),release=deferred(),model=f.native.get('A'),aVersion=model.version;const provider={async provideRenameEdits(actualModel,position,name,token){assert.equal(this,provider);assert.equal(actualModel,model);assert.deepEqual(position,{lineNumber:1,column:18});assert.equal(name,names.next);assert.equal(token,CancellationToken.None);const held=f.payload();f.note('actual-rename-provider-enter');entered.release();await release.promise;return held;}};
 const pending=h.rename(provider);await entered.promise;h.install('B','// peer moved the second file during computation\n'+initial.B.value);const peer=f.state();release.release();const input=await pending;assertCaptureBefore(f,'actual-rename-provider-enter');assert.equal(f.native.get('A'),model);assert.equal(model.version,aVersion);
 await assert.rejects(h.service.apply(input,{code:'undoredo.rename'}),stale);noEffects(f,h);assert.deepEqual(f.state(),peer);
 const intended=currentIntent(f),fresh=await h.rename({provideRenameEdits:()=>f.payload()});assert.equal((await h.service.apply(fresh,{code:'undoredo.rename'})).isApplied,true);assert.equal(semantics(f).length,1);assert.equal(semantics(f)[0].texts.A,intended.A);assert.equal(semantics(f)[0].texts.B,intended.B);assert.deepEqual(semantics(f)[0].preconditions,[{fileId:'A',expectedVersion:11},{fileId:'B',expectedVersion:18}]);noLeaks(h);
});
component('Q61-N01','source admission proof gate preserves earlier actual native provenance',async(f,h)=>{
 const input=await h.rename({provideRenameEdits:()=>f.payload()}),id=h.controls.arm({kind:'workspace-edit-admission',mode:'pause'}),pending=h.service.apply(input,{code:'undoredo.rename'});const reached=h.controls.inspect().entries.find(e=>e.id===id);assert.equal(reached.state,'reached');const payload=structuredClone(reached.payload);
 h.install('B','// peer after native result and before admission\n'+initial.B.value);h.controls.release(id);await assert.rejects(pending,stale);const gate=h.controls.inspect().entries.find(e=>e.id===id);assert.deepEqual(gate.payload,payload);assert.equal(gate.outcome.status,'rejected');assert.equal(gate.outcome.code,'stale_source');noEffects(f,h);noLeaks(h);
});
component('Q61-N02','actual eager discovery captures before provider and stops command with notification',async(f,h)=>{
 const entered=deferred(),release=deferred();let disposed=0;const provider={async provideCodeActions(model,range,context,token){assert.equal(this,provider);assert.equal(model,f.native.get('A'));assert.equal(token.isCancellationRequested,false);const action={title:'Selected eager edit',edit:f.payload(),command:{id:'must.not.execute',arguments:['selected']}};f.note('actual-eager-provider-enter');entered.release();await release.promise;return{actions:[action],dispose(){disposed++;}};}};
 const pending=h.actions(provider);await entered.promise;h.install('B','// peer during eager compute\n'+initial.B.value);release.release();const set=await pending;assertCaptureBefore(f,'actual-eager-provider-enter');await assert.rejects(h.apply(set.validActions[0]),stale);noEffects(f,h);assert.equal(h.messages.length,1);assert.match(h.messages[0],/stale|changed|reused/i);set.dispose();assert.equal(disposed,1);noLeaks(h);
});
component('Q61-N03','eager returned menu item retains original discovery basis',async(f,h)=>{
 const set=await h.actions({provideCodeActions:()=>({actions:[{title:'Waited eager',edit:f.payload(),command:{id:'must.not.execute'}}],dispose(){}})});h.install('B','// menu waited\n'+initial.B.value);await assert.rejects(h.apply(set.validActions[0]),stale);noEffects(f,h);assert.equal(h.messages.length,1);set.dispose();noLeaks(h);
});
for(const timing of ['before-resolve','during-resolve'])component('Q61-N04-'+timing,'actual lazy resolve retains discovery under CancellationToken.None',async(f,h)=>{
 const entered=deferred(),release=deferred(),original={title:'Selected lazy',cacheId:612,command:{id:'must.not.execute',arguments:['held']}},oldEdit=f.payload();let actualCandidate,actualToken;
 const provider={provideCodeActions:()=>({actions:[original],dispose(){}}),async resolveCodeAction(candidate,token){assert.equal(this,provider);actualCandidate=candidate;actualToken=token;f.note('actual-lazy-resolver-enter');entered.release();await release.promise;candidate.edit=oldEdit;return candidate;}};
 const set=await h.actions(provider);if(timing==='before-resolve')h.install('B','// Q61_LONG_PEER_'+ 'P'.repeat(256) + '\n'+initial.B.value);const pending=h.apply(set.validActions[0]);await entered.promise;if(timing==='during-resolve')h.install('B','// Q61_LONG_PEER_'+ 'P'.repeat(256) + '\n'+initial.B.value);release.release();await assert.rejects(pending,stale);assert.equal(actualCandidate,original);assert.equal(actualToken,CancellationToken.None);assert.equal(f.guard.context(set.validActions[0].action.edit).captures.length,2);noEffects(f,h);assert.equal(h.messages.length,1);set.dispose();noLeaks(h);
});
component('Q61-N05','actual lazy same-candidate resolve allows unrelated change and runs command after edit',async(f,h)=>{
 const original={title:'Fresh selected lazy',command:{id:'selected.command',arguments:['frozen',9]}},entered=deferred(),release=deferred();let actual;
 const provider={provideCodeActions:()=>({actions:[original],dispose(){}}),async resolveCodeAction(candidate,token){assert.equal(token,CancellationToken.None);actual=candidate;f.note('actual-lazy-resolver-enter');entered.release();await release.promise;candidate.edit=f.payload();return candidate;}};
 const set=await h.actions(provider),pending=h.apply(set.validActions[0]);await entered.promise;h.install('C','// unrelated during lazy resolve\n'+initial.C.value);release.release();await pending;assert.equal(actual,original);assert.equal(semantics(f).length,1);assert.deepEqual(semantics(f)[0].preconditions,[{fileId:'A',expectedVersion:11},{fileId:'B',expectedVersion:17}]);assert.equal(semantics(f)[0].texts.C,f.native.get('C').value);assert.deepEqual(h.commands,[['selected.command','frozen',9]]);assert.deepEqual(h.messages,[]);assert.ok(f.events.find(e=>e.event==='semantic-enqueue').sequence<f.events.find(e=>e.event==='native-command').sequence);set.dispose();noLeaks(h);
});
component('Q61-N06','actual native rename waits own pending acknowledgement before compute capture',async(f,h)=>{
 const optimistic='// own unsaved prefix\n'+initial.A.value,model=f.native.get('A');model.value=optimistic;model.version++;const text=getFileText(f.doc,'A');text.delete(0,text.length);text.insert(0,optimistic);f.session.pending=[{fileIds:['A'],request:{operations:[{kind:'edit',fileIds:['A']}]}}];
 const entered=deferred(),ack=deferred();let calls=0;f.session.flushHook=async()=>{entered.release();await ack.promise;f.install('A',optimistic,{},false);f.session.pending=[];f.session.flushHook=undefined;};const pending=h.rename({provideRenameEdits(){calls++;f.note('actual-rename-provider-enter');assert.equal(model.value,optimistic);return f.payload();}});
 await entered.promise;assert.equal(calls,0);assert.equal(f.events.some(e=>e.event==='native-capture-complete'),false);ack.release();const input=await pending;assert.equal(calls,1);const capture=f.guard.context(input).captures[0];assert.equal(capture.files.get('A').version,12);assert.equal(capture.modelVersion,model.version);await h.service.apply(input,{code:'undoredo.rename'});assert.equal(semantics(f).length,1);assert.deepEqual(semantics(f)[0].preconditions,[{fileId:'A',expectedVersion:12},{fileId:'B',expectedVersion:17}]);noLeaks(h);
});
component('Q61-N07','actual discovery canceled while setup waits invokes no provider and clears timers',async(f,h)=>{
 const entered=deferred(),release=deferred(),cts=new CancellationTokenSource();let calls=0;f.session.flushHook=async()=>{entered.release();await release.promise;};
 const pending=h.actions({provideCodeActions(){calls++;return{actions:[],dispose(){}};}},cts.token);await entered.promise;cts.cancel();release.release();const set=await pending;assert.equal(calls,0);assert.equal(set.validActions.length,0);set.dispose();cts.dispose();noEffects(f,h);noLeaks(h);assert.ok(f.events.some(e=>e.event==='discovery-timer-start'));assert.ok(f.events.some(e=>e.event==='discovery-timer-cleared'));
});
component('Q61-N08','actual same original lazy action reused at unchanged source rejects old owner',async(f,h)=>{
 const original={title:'Same provider object',cacheId:719,command:{id:'current.command',arguments:['current']}},provider={provideCodeActions:()=>({actions:[original],dispose(){}}),resolveCodeAction(candidate){assert.equal(candidate,original);candidate.edit=f.payload();return candidate;}};
 const old=await h.actions(provider),fresh=await h.actions(provider);await assert.rejects(h.apply(old.validActions[0]),stale);noEffects(f,h);assert.equal(h.messages.length,1);assert.deepEqual([...f.session.files.values()].map(file=>file.version),[11,17,23]);await h.apply(fresh.validActions[0]);assert.equal(semantics(f).length,1);assert.deepEqual(h.commands,[['current.command','current']]);old.dispose();fresh.dispose();noLeaks(h);
});
for(const field of ['cache-edit-before-registration','command-after-resolve'])component('Q61-N09-'+field,'actual action ownership rejects mutated selected invocation without executing command',async(f,h)=>{
 const command={id:'selected.command',arguments:['selected']},original={title:'Selected action',cacheId:812,command};const provider={provideCodeActions:()=>({actions:[original],dispose(){}}),resolveCodeAction(candidate){assert.equal(candidate,original);candidate.edit=f.payload();return candidate;}};
 const set=await h.actions(provider),item=set.validActions[0];
 if(field==='cache-edit-before-registration'){original.cacheId=813;original.edit=f.payload();original.command.id='new.command';original.command.arguments.push('new');}
 else{await item.resolve(CancellationToken.None);command.id='changed.after.resolve';command.arguments.push('later');assert.equal(item.action.command.id,'selected.command');assert.deepEqual(item.action.command.arguments,['selected']);}
 await assert.rejects(h.apply(item),stale);noEffects(f,h);assert.equal(h.messages.length,1);
 if(field==='cache-edit-before-registration'){const fresh=await h.actions(provider);await h.apply(fresh.validActions[0]);assert.equal(semantics(f).length,1);assert.deepEqual(h.commands,[['new.command','selected','new']]);fresh.dispose();}
 set.dispose();noLeaks(h);
});
component('Q61-N10','actual native bulk activation rejects lost/mixed provenance and preserves public input',async(f,h)=>{
 const a=await h.rename({provideRenameEdits:()=>f.payload(['A'])}),b=await h.rename({provideRenameEdits:()=>f.payload(['B'])});
 for(const input of [{edits:[...a.edits]},ResourceEdit.convert(a),[...f.adapter.convert(a),...f.adapter.convert(b)]])await assert.rejects(h.service.apply(input,{code:'undoredo.rename'}),stale);noEffects(f,h);await h.service.apply(f.payload(['A']),{});assert.equal(semantics(f).length,1);noLeaks(h);
});
component('Q61-N11','canonical edit from noncanonical query must visibly reject even without an item guard',async(f,h)=>{
 const model={...f.native.get('A'),uri:URI.file('/scratch/external-query.ts'),canvasSourceAdapter:undefined},provider={provideCodeActions(actual){assert.equal(actual,model);return{actions:[{title:'External query canonical edit',edit:f.payload(['B']),command:{id:'must.not.execute'}}],dispose(){}};}};
 const set=await h.actions(provider,CancellationToken.None,model),item=set.validActions[0];assert.equal(item.canvasSourceEditGuard,undefined);await assert.rejects(h.apply(item),stale);noEffects(f,h);assert.equal(h.messages.length,1,'BUG064: canonical SourceProtocolError must be visible without an item guard');assert.match(h.messages[0],/basis|stale|source/i);set.dispose();noLeaks(h);
});
component('Q61-N12','ordinary noncanonical bulk Error retains stock no-notification propagation',async(f,h)=>{
 const model={...f.native.get('A'),uri:URI.file('/scratch/external-query.ts'),canvasSourceAdapter:undefined},failure=new Error('controlled ordinary noncanonical bulk failure');
 const provider={provideCodeActions:()=>({actions:[{title:'Ordinary outside edit',edit:{edits:[{resource:URI.file('/scratch/outside-target.ts'),textEdit:{range:{startLineNumber:1,startColumn:1,endLineNumber:1,endColumn:1},text:'outside'}}]},command:{id:'must.not.execute'}}],dispose(){}})};
 const set=await h.actions(provider,CancellationToken.None,model);f.nativeFallback=()=>{throw failure;};await assert.rejects(h.apply(set.validActions[0]),error=>error===failure);noEffects(f,h);assert.deepEqual(h.messages,[]);set.dispose();noLeaks(h);
});
test.after(()=>{fs.writeFileSync(output+'/report.json',JSON.stringify({schemaVersion:1,kind:'independent_exact_native_hook_component_probe',sourceCommit:inputs.sourceCommit,inputManifestSha256:digest(fs.readFileSync(new URL('inputs.json',import.meta.url))),checks:all.map(({id,title,result,failure})=>({id,title,result,failure})),pass:all.filter(x=>x.result==='passed').length,fail:all.filter(x=>x.result!=='passed').length,boundary:'Exact patched native functions/classes/hooks, source service conversion/proofgate/helper/adapter with controlled provider/model/source/transport sinks. Native call origin and command/notification paths are exercised; not genuine TypeScript/F2/browser/durable database acceptance.',architectureProofsVerified:[],productReleaseGatesPassed:[],normalGroupsQualified:[],mutantsQualified:[],scratchQualified:[]},null,2)+'\n');});
