// Browser component regression using real pinned Monaco controls/models/projections,
// exact Theia TextEditorMain/Properties and SourceBinding.install class bodies.
// The Theia wrapper/session are controlled inputs, not a source service or IDE proof.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const options = Object.fromEntries(process.argv.slice(2).map(value => {
  const index = value.indexOf('=');
  if (index < 3 || !value.startsWith('--')) throw new Error('Use --out=path [--model-source=path] [--playwright=module-path] [--chromium=executable]');
  return [value.slice(2, index), value.slice(index + 1)];
}));
const out = resolve(options.out ?? join(root, '.local/native-view'));
await mkdir(out, { recursive: true });
const requireApp = createRequire(join(root, 'apps/theia/package.json'));
const requireRoot = createRequire(join(root, 'package.json'));
const { build } = requireApp('esbuild');
const playwright = await import(pathToFileURL(options.playwright ? resolve(options.playwright) : requireRoot.resolve('playwright')).href);
const { chromium } = playwright.default ?? playwright;
let executablePath = options.chromium;
if (!executablePath) { try { await access('/usr/bin/chromium'); executablePath = '/usr/bin/chromium'; } catch {} }
const sha = value => createHash('sha256').update(value).digest('hex');
const nativePath = requireApp.resolve('@theia/plugin-ext/lib/main/browser/text-editor-main.js');
const modelPath = resolve(options['model-source'] ?? join(root, 'packages/theia-source/src/browser/model.js'));
const native = await readFile(nativePath, 'utf8'), model = await readFile(modelPath, 'utf8');
const nativeClasses = native.slice(native.indexOf('export class TextEditorMain')).replaceAll('export class ', 'class ');
const install = model.slice(model.indexOf('  install(capturedSelections)'), model.indexOf('  refreshDirty()'));
assert.ok(nativeClasses.includes('static getVisibleRangesFromEditor') && install.includes('editor.setSelections(restored)'));
const entry = `
import * as monaco from '@theia/monaco-editor-core';
import * as Y from 'yjs';
import {Disposable,DisposableCollection} from '@theia/core/lib/common/disposable';
import {Emitter} from '@theia/core/lib/common/event';
import {SourcePublication} from ${JSON.stringify(join(root, 'packages/theia-source/src/browser/publication.js'))};
import {contiguousChange,lfPosition} from ${JSON.stringify(join(root, 'packages/theia-source/src/common/positions.js'))};
// Only the wrapper is a fixture; every control below is a real StandaloneEditor.
class MonacoEditor { constructor(control) { this.control=control; this.selection=new Emitter(); this.onSelectionChanged=this.selection.event; } getControl(){return this.control;} }
class SimpleMonacoEditor{}; class MonacoDiffEditor{};
const TextEditorCursorStyle={Line:1},TextEditorLineNumbersStyle={Off:0,On:1,Relative:2,Interval:3};
${nativeClasses}
class Binding { ${install} refreshDirty(){} }
window.runProbe=async scenario=>{
 const before=scenario==='grow'?'single base\\n':'single base\\nlocal history abc\\n';
 const after=scenario==='grow'?'single base\\nlocal history abc\\n':'single base\\n';
 const nativeModel=monaco.editor.createModel(before,'plaintext',monaco.Uri.parse('file:///workspace/repo/renamed.txt'));
 const count=scenario==='two-editors'?2:1, editors=[], mains=[], wrappers=[], observed=[];
 for(let index=0;index<count;index++){
  const node=document.createElement('div');node.style.cssText='width:900px;height:240px';document.body.append(node);
  const editor=monaco.editor.create(node,{model:nativeModel,automaticLayout:false,minimap:{enabled:false}});
  editor.setPosition({lineNumber:nativeModel.getLineCount(),column:1});editor.focus();editors.push(editor);
  const wrapper=new MonacoEditor(editor);wrappers.push(wrapper);
  const main=new TextEditorMain('proof-'+index,nativeModel,wrapper);mains.push(main);
  main.onPropertiesChangedEvent(()=>observed.push({index,lines:nativeModel.getLineCount(),range:editor.getVisibleRanges()}));
 }
 await new Promise(resolve=>setTimeout(resolve,30));
 const doc=new Y.Doc(),text=doc.getText('file');text.insert(0,before);
 const relative=Y.createRelativePositionFromTypeIndex(text,text.length);
 if(scenario==='grow')text.insert(text.length,'local history abc\\n');else text.delete(after.length,text.length-after.length);
 const publication=new SourcePublication();
 const session={isVariant:()=>false,publication,doc,files:new Map([['file',{eol:'lf',version:2}]]),getText:()=>text};publication.session=session;
 const binding=new Binding();Object.assign(binding,{model:{textEditorModel:nativeModel},session,fileId:'file',logical:before,disposed:false});
 const selections=editors.map(editor=>({editor,selections:[{anchor:relative,head:relative}]}));
 let thrown,replacement,selectionWrites=0;for(const editor of editors){const original=editor.setSelections.bind(editor);editor.setSelections=(...args)=>{selectionWrites++;return original(...args);};}
 try{
  if(scenario==='ordinary')binding.install(selections);
  else publication.install('local-history:probe',[nativeModel],()=>{
   binding.install(selections);
   if(scenario==='closed-control'){for(const editor of editors)editor.dispose();binding.disposed=true;}
   if(scenario==='rebound-control'){replacement=monaco.editor.createModel('replacement\\nsecond\\nthird\\n','plaintext');for(const editor of editors){editor.setModel(replacement);editor.setPosition({lineNumber:4,column:1});}}
  });
 }catch(error){thrown={message:error.message,stack:error.stack};}
 await new Promise(resolve=>setTimeout(resolve,100));
 const live=scenario!=='closed-control';
 const result={scenario,thrown,before,after,text:nativeModel.getValue(),lines:nativeModel.getLineCount(),selectionWrites,
  selections:live?editors.map(editor=>editor.getSelection()):[],visibleRanges:live?editors.map(editor=>editor.getVisibleRanges()):[],boundToReplacement:replacement?editors.every(editor=>editor.getModel()===replacement):undefined,observed};
 for(const main of mains)main.dispose();for(const wrapper of wrappers)wrapper.selection.dispose();for(const editor of editors)editor.dispose();replacement?.dispose();nativeModel.dispose();doc.destroy();return result;
};`;
const entryPath = join(out, 'entry.js'); await writeFile(entryPath, entry);
const built = await build({ entryPoints: [entryPath], bundle: true, format: 'iife', platform: 'browser', target: 'es2022', outfile: join(out, 'bundle.js'), nodePaths: [join(root, 'apps/theia/node_modules')], loader: { '.ttf': 'file' }, write: false, logLevel: 'warning' });
const files = new Map();
for (const file of built.outputFiles) { await writeFile(file.path, file.contents); files.set(`/${basename(file.path)}`, file.contents); }
const html = '<!doctype html><title>Native view regression</title><link rel="stylesheet" href="/bundle.css"><script src="/bundle.js"></script>';
const server = createServer((request, response) => {
  if (request.url === '/') { response.setHeader('Content-Type', 'text/html'); response.end(html); return; }
  const bytes = files.get(request.url);
  if (!bytes) { response.writeHead(404).end(); return; }
  response.setHeader('Content-Type', request.url.endsWith('.css') ? 'text/css' : request.url.endsWith('.js') ? 'application/javascript' : 'application/octet-stream'); response.end(bytes);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
let browser;
const report = { schemaVersion: 1, boundary: 'Actual native StandaloneEditor/TextModel/ViewModel and exact Theia property classes/adapter install. Controlled session and Theia wrapper, no source HTTP/DB/IDE integration, no native undo command claim.', modelPath, nativePath, hashes: { model: sha(model), nativeProperties: sha(native), entry: sha(entry), publication: sha(await readFile(join(root, 'packages/theia-source/src/browser/publication.js'))), patchManifest: sha(await readFile(join(root, 'packages/theia-source/patches/manifest.json'))) }, results: [] };
try {
  browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  for (const scenario of ['shrink', 'grow', 'two-editors', 'ordinary', 'closed-control', 'rebound-control']) {
    const context = await browser.newContext(), page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push({ message: error.message, stack: error.stack }));
    try {
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      const result = await page.evaluate(value => window.runProbe(value), scenario); result.errors = errors;
      try {
        assert.equal(result.thrown, undefined); assert.deepEqual(errors, []);
        assert.equal(result.text, result.after); assert.equal(result.lines, result.after.split('\n').length);
        if (scenario === 'closed-control') assert.equal(result.selectionWrites, 0);
        else if (scenario === 'rebound-control') {
          assert.equal(result.selectionWrites, 0); assert.equal(result.boundToReplacement, true);
          for (const selection of result.selections) assert.equal(selection.positionLineNumber, 4);
        }
        else {
          assert.equal(result.selectionWrites, scenario === 'two-editors' ? 2 : 1);
          for (const selection of result.selections) assert.equal(selection.positionLineNumber, result.lines);
          for (const ranges of result.visibleRanges) for (const range of ranges) assert.ok(range.endLineNumber <= result.lines);
        }
        result.result = 'passed';
      } catch (error) { result.result = 'failed'; result.assertion = error.message; }
      report.results.push(result);
      if (scenario === 'shrink') await page.screenshot({ path: join(out, 'shrink.png') });
    } catch (error) { report.results.push({ scenario, result: 'failed', errors, harnessFailure: { message: error.message, stack: error.stack } }); }
    finally { await context.close(); }
  }
} finally { await browser?.close(); await new Promise(done => server.close(done)); }
report.passed = report.results.filter(result => result.result === 'passed').length;
report.failed = report.results.length - report.passed;
await writeFile(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ report: join(out, 'report.json'), passed: report.passed, failed: report.failed }));
process.exitCode = report.failed ? 1 : 0;
