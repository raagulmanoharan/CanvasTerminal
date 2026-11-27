import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import http from 'node:http';
const sourceRoot=resolve(process.argv[2]),out=resolve(process.argv[3]);
assert.ok(out.startsWith('/tmp/'));await mkdir(out,{recursive:true});
const require=createRequire(join(sourceRoot,'package.json'));
const {build}=require('esbuild'),{chromium}=require('playwright');
const sha=value=>createHash('sha256').update(value).digest('hex');
const modelPath=join(sourceRoot,'packages/theia-source/src/browser/model.js');
const publicationPath=join(sourceRoot,'packages/theia-source/src/browser/publication.js');
const positionsPath=join(sourceRoot,'packages/theia-source/src/common/positions.js');
const nativePath=require.resolve('@theia/plugin-ext/lib/main/browser/text-editor-main.js');
const modelSource=await readFile(modelPath,'utf8'),nativeSource=await readFile(nativePath,'utf8');
const start=modelSource.indexOf('  install(capturedSelections)'),end=modelSource.indexOf('\n  refreshDirty()',start);
assert.ok(start>0&&end>start);
const install=modelSource.slice(start,end);
const classes=nativeSource.slice(nativeSource.indexOf('export class TextEditorMain')).replaceAll('export class ','class ');
const entry=`import * as monaco from '@theia/monaco-editor-core';
import * as Y from 'yjs';
import {Disposable,DisposableCollection} from '@theia/core/lib/common/disposable';
import {Emitter} from '@theia/core/lib/common/event';
import {SourcePublication} from ${JSON.stringify(publicationPath)};
import {contiguousChange,lfPosition} from ${JSON.stringify(positionsPath)};
class MonacoEditor{};class SimpleMonacoEditor{};class MonacoDiffEditor{};
const TextEditorCursorStyle={Line:1},TextEditorLineNumbersStyle={Off:0,On:1,Relative:2,Interval:3};
${classes}
class Binding {${install}\n refreshDirty(){} }
window.runProbe=async spec=>{
 const errors=[],trace=[];const capture=event=>errors.push({message:event.message,stack:event.error?.stack});window.addEventListener('error',capture);
 const base='single base\\n',addition='local history abc\\n',before=base+addition;
 const doc=new Y.Doc(),text=doc.getText('file');text.insert(0,base);
 const local={kind:'local'},undo=new Y.UndoManager(text,{trackedOrigins:new Set([local]),captureTimeout:0});
 doc.transact(()=>text.insert(text.length,addition),local);
 const model=monaco.editor.createModel(before,'plaintext',monaco.Uri.parse('file:///workspace/repo/renamed.txt'));
 const editor=monaco.editor.create(document.getElementById('editor'),{model,automaticLayout:false,minimap:{enabled:false}});
 editor.setPosition({lineNumber:3,column:1});editor.focus();await new Promise(r=>setTimeout(r,30));
 const select=new Emitter(),wrapper={getControl:()=>editor,onSelectionChanged:select.event};
 const main=new TextEditorMain('proof',model,wrapper);
 const raw=model.onDidChangeContentOrInjectedText(()=>trace.push({event:'raw-content',modelLines:model.getLineCount()}));
 const originalSet=editor.setSelections.bind(editor);
 editor.setSelections=(selections,...args)=>{trace.push({event:'restore-selection',modelLines:model.getLineCount(),viewLines:editor._getViewModel()?.getLineCount(),selections});return originalSet(selections,...args);};
 const anchor=Y.createRelativePositionFromTypeIndex(text,text.length);undo.undo();
 const publication=new SourcePublication();
 const session={isVariant:name=>spec.mode==='ordinary'&&name==='native-immediate',publication,doc,files:new Map([['file',{eol:'lf',version:2}]]),getText:()=>text};publication.session=session;
 const binding=new Binding();Object.assign(binding,{model:{textEditorModel:model},session,fileId:'file',logical:before,disposed:false});
 let thrown;
 try{publication.install('local-history:independent',[model],()=>binding.install([{editor,selections:[{anchor,head:anchor}]}]));}catch(error){thrown={message:error.message,stack:error.stack};}
 await new Promise(r=>setTimeout(r,100));
 const result={mode:spec.mode,errors,thrown,trace,text:model.getValue(),logicalText:text.toString(),lines:model.getLineCount(),selection:editor.getSelection(),visibleRanges:editor.getVisibleRanges(),properties:main.getProperties(),undoStack:undo.undoStack.length,redoStack:undo.redoStack.length};
 raw.dispose();main.dispose();editor.dispose();model.dispose();undo.destroy();doc.destroy();select.dispose();window.removeEventListener('error',capture);return result;
};`;
const entryPath=join(out,'entry.js');await writeFile(entryPath,entry);
await build({entryPoints:[entryPath],bundle:true,format:'iife',platform:'browser',outfile:join(out,'probe.js'),nodePaths:[join(sourceRoot,'node_modules')],loader:{'.ttf':'dataurl'},logLevel:'silent'});
const resources=new Map([['/',Buffer.from('<html><head><link rel="stylesheet" href="/probe.css"></head><body><div id="editor" style="width:800px;height:300px"></div><script src="/probe.js"></script></body></html>')],['/probe.js',await readFile(join(out,'probe.js'))],['/probe.css',await readFile(join(out,'probe.css'))]]);
const server=http.createServer((request,response)=>{const path=new URL(request.url,'http://localhost').pathname;const body=resources.get(path);response.writeHead(body?200:404,{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'});response.end(body??'not found');});
let browser,context;
const results=[],blockedRequests=[];
try{
 await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes);});
 const port=server.address().port;assert.notEqual(port,4342);const origin=`http://127.0.0.1:${port}`;
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-first-run']});
 context=await browser.newContext();await context.route('**/*',async route=>{const url=route.request().url();if(url.startsWith(origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))await route.continue();else{blockedRequests.push(url);await route.abort();}});
 for(const mode of ['source','ordinary']){
  const page=await context.newPage(),pageErrors=[];page.on('pageerror',error=>pageErrors.push({message:error.message,stack:error.stack}));
  await page.goto(origin,{waitUntil:'load'});const observation=await page.evaluate(mode=>window.runProbe({mode}),mode);
  const result={mode,observation,pageErrors};
  try{assert.equal(observation.thrown,undefined);assert.equal(pageErrors.length,0,'Visible-range properties must not read stale view projection during undo');assert.equal(observation.errors.length,0);assert.equal(observation.text,'single base\n');assert.equal(observation.logicalText,observation.text);assert.equal(observation.lines,2);assert.equal(observation.selection.positionLineNumber,2);assert.equal(observation.undoStack,0);assert.equal(observation.redoStack,1);assert.ok(observation.visibleRanges.every(r=>r.endLineNumber<=2));result.result='passed';}catch(error){result.result='failed';result.assertion={name:error.name,message:error.message};}
  results.push(result);await page.close();
 }
 const manifest=JSON.parse(await readFile(join(sourceRoot,'packages/theia-source/patches/manifest.json'),'utf8')),patches=[];
 for(const item of manifest.files){const path=join(sourceRoot,'node_modules',item.package,item.path),actual=sha(await readFile(path));assert.equal(actual,item.afterSha256);patches.push({path,sha256:actual});}
 const report={schemaVersion:1,sourceRoot,origin,browserVersion:browser.version(),boundary:'Fresh owned standalone Chromium/loopback server only. Real pinned StandaloneEditor/TextModel/ViewModel, Y.UndoManager, exact extracted SourceBinding.install and TextEditorMain/Properties. Theia identity wrapper, session metadata and dirty refresh are controlled inputs. No Q origin, source service, database, provider, durable receipt, or full workbench claim.',source:[{path:modelPath,sha256:sha(modelSource),installSha256:sha(install)},{path:publicationPath,sha256:sha(await readFile(publicationPath))},{path:nativePath,sha256:sha(nativeSource),classesSha256:sha(classes)}],runnerSha256:sha(await readFile(new URL(import.meta.url))),entrySha256:sha(entry),bundleSha256:sha(await readFile(join(out,'probe.js'))),patches,blockedRequests,passed:results.filter(r=>r.result==='passed').length,failed:results.filter(r=>r.result==='failed').length,results};
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({report:join(out,'report.json'),passed:report.passed,failed:report.failed,blockedRequests}));process.exitCode=report.failed?1:0;
}finally{await context?.close();await browser?.close();if(server.listening)await new Promise(resolve=>server.close(resolve));}
