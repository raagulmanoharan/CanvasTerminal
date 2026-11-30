import { readFile, writeFile, mkdir, copyFile, stat } from 'node:fs/promises';
import { resolve, dirname, relative, extname, sep } from 'node:path';
import { createHash } from 'node:crypto';

const args = new Map();
for (let i=2;i<process.argv.length;i+=2) {
  if (!['--source','--out','--commit','--mp4','--poster'].includes(process.argv[i]) || !process.argv[i+1]) throw new Error('Use --source DIR --out DIR --commit SHA [--mp4 FILE] [--poster FILE]');
  args.set(process.argv[i],process.argv[i+1]);
}
for (const key of ['--source','--out','--commit']) if (!args.has(key)) throw new Error('Missing '+key);
const source=resolve(args.get('--source')), out=resolve(args.get('--out')), commit=args.get('--commit');
if (!/^[a-f0-9]{40}$/.test(commit) || source===out) throw new Error('Expected exact source commit and distinct output');
await mkdir(out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const inputs=new Map();
async function local(ref, base=source) {
  if (/^(?:[a-z]+:|\/\/)/i.test(ref)) throw new Error('External reference forbidden: '+ref);
  const path=resolve(base,ref);
  if (!(path===source || path.startsWith(source+sep))) throw new Error('Asset escapes source');
  const info=await stat(path);if(!info.isFile())throw new Error('Expected regular asset');
  const bytes=await readFile(path);inputs.set(relative(source,path),{sha256:sha(bytes),bytes:bytes.length});return {path,bytes};
}
function mime(path) { return ({'.woff2':'font/woff2','.woff':'font/woff','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg'})[extname(path)] || 'application/octet-stream'; }
async function cssInline(css,base) {
  const matches=[...css.matchAll(/url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/g)];
  for(const m of matches) {
    if(m[2].startsWith('data:')||m[2].startsWith('#'))continue;
    const f=await local(m[2],base);css=css.replace(m[0],`url("data:${mime(f.path)};base64,${f.bytes.toString('base64')}")`);
  }
  return css;
}
function scriptSafe(js){return js.replace(/<\/script/gi,'<\\/script');}
async function inlineHtml(filename) {
  const f=await local(filename);let html=f.bytes.toString('utf8');const base=dirname(f.path);
  for(const m of [...html.matchAll(/<link\b([^>]*?)href=(['"])(.*?)\2([^>]*)>/g)]) {
    if(!/rel\s*=\s*['"]stylesheet['"]/.test(m[0]))continue;
    const c=await local(m[3],base);html=html.replace(m[0],'<style>\n'+await cssInline(c.bytes.toString('utf8'),dirname(c.path))+'\n</style>');
  }
  const deferred=[];
  for(const m of [...html.matchAll(/<script\b([^>]*?)src=(['"])(.*?)\2([^>]*)>\s*<\/script>/g)]) {
    const js=await local(m[3],base);const tag='<script>\n'+scriptSafe(js.bytes.toString('utf8'))+'\n</script>';
    if(/\bdefer\b/.test(m[0])){deferred.push(tag);html=html.replace(m[0],'');}else html=html.replace(m[0],tag);
  }
  if(deferred.length)html=html.replace('</body>',deferred.join('\n')+'\n</body>');
  if(/<script\b[^>]*\bsrc=/.test(html)||/<link\b[^>]*rel=['"]stylesheet['"]/.test(html))throw new Error('Uninlined code/style reference');
  return html;
}
const composition=await inlineHtml('index.html');
let player=await inlineHtml('player.html');
const iframe=[...player.matchAll(/<iframe\b([^>]*?)src=(['"])\.\/index\.html\2([^>]*)>/g)];
if(iframe.length!==1)throw new Error('Expected one source composition iframe');
const escapeHtml=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
player=player.replace(iframe[0][0],'<iframe'+iframe[0][1]+'srcdoc="'+escapeHtml(composition)+'"'+iframe[0][3]+'>');
await writeFile(resolve(out,'index.html'),player);
await writeFile(resolve(out,'incident-lens.html'),player);
await writeFile(resolve(out,'composition.html'),composition);
const notices=await local('assets/THIRD-PARTY-NOTICES.txt');await writeFile(resolve(out,'THIRD-PARTY-NOTICES.txt'),notices.bytes);
for(const [flag,name] of [['--mp4','incident-lens.mp4'],['--poster','poster.jpg']]) if(args.has(flag))await copyFile(resolve(args.get(flag)),resolve(out,name));
const outputs={};
for(const name of ['index.html','incident-lens.html','composition.html','THIRD-PARTY-NOTICES.txt',...(args.has('--mp4')?['incident-lens.mp4']:[]),...(args.has('--poster')?['poster.jpg']:[])]) {
  const b=await readFile(resolve(out,name));outputs[name]={sha256:sha(b),bytes:b.length};
}
const provenance={schemaVersion:1,title:'Incident Lens',sourceCommit:commit,durationSeconds:150,frame:{width:1920,height:1080},scope:'Scripted interaction film. People, agents, terminal output, previews and checks are authored; real product remains paused.',transforms:['Local CSS, JavaScript and font bytes inlined.','Deferred player script moved to body end to preserve DOM readiness.','Composition embedded as srcdoc; same postMessage timeline bridge.','HTML player self-contained; MP4 is a separate export.'],inputs:Object.fromEntries([...inputs].sort(([a],[b])=>a.localeCompare(b))),outputs};
await writeFile(resolve(out,'provenance.json'),JSON.stringify(provenance,null,2)+'\n');
console.log(JSON.stringify({out,sourceCommit:commit,outputs,externalRuntimeAssets:0},null,2));
