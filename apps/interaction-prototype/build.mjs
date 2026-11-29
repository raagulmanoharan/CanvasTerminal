import { build } from 'esbuild';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('./', import.meta.url));
const outdir = resolve(root, 'dist');
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
await build({ entryPoints: [resolve(root, 'src/main.jsx')], outdir, bundle: true, minify: true, format: 'esm', target: ['chrome120', 'firefox120', 'safari17'], entryNames: 'app', legalComments: 'external', define: { 'process.env.NODE_ENV': '"production"' } });
await writeFile(resolve(outdir, 'index.html'), await readFile(resolve(root, 'index.html')));
const lock = JSON.parse(await readFile(resolve(root, 'package-lock.json'), 'utf8'));
const runtimePackages = Object.entries(lock.packages).filter(([path, record]) => path.startsWith('node_modules/') && !record.dev);
const notices = await Promise.all(runtimePackages.map(async ([path, record]) => {
  const name = path.replace(/^node_modules\//, ''), heading = `${name}@${record.version}`;
  let license;
  for (const filename of ['LICENSE','LICENSE.md','LICENSE.txt','LICENCE','license']) {
    try { license = await readFile(resolve(root,path,filename),'utf8'); break; } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  // This published shim references the root React MIT license but omits a copy.
  // Keep the exact fallback bounded and visible rather than silently dropping it.
  if (!license && name === 'react-compiler-runtime' && record.version === '1.0.0') {
    const metadata = JSON.parse(await readFile(resolve(root,path,'package.json'),'utf8'));
    const source = await readFile(resolve(root,path,'src/index.ts'),'utf8');
    if (metadata.license !== 'MIT' || metadata.repository?.url !== 'git+https://github.com/facebook/react.git' || !source.startsWith('/**\n * Copyright (c) Meta Platforms, Inc. and affiliates.')) throw new Error('The react-compiler-runtime license provenance changed. Review its notice before building.');
    license = `License provenance: the published package declares MIT and its source header references the root license in facebook/react. The MIT text below is included from the installed react package from that same repository.\n\n${await readFile(resolve(root,'node_modules/react/LICENSE'),'utf8')}`;
  }
  if (!license) throw new Error(`Missing third-party license for ${name}`);
  return `${heading}\n${'='.repeat(heading.length)}\n${license}`;
}));
await writeFile(resolve(outdir, 'third-party-notices.txt'), notices.join('\n\n'));
console.log('Built the nonexecuting interaction prototype. No IDE, terminal, agent, runtime or human-UX acceptance is claimed.');
