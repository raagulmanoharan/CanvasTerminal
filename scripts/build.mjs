import { cp, mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'apps/delivery');
const entries = await readdir(source);
if (!entries.includes('index.html')) throw new Error('Delivery UI index.html is missing.');
const html = await readFile(path.join(source, 'index.html'), 'utf8');
if (!html.includes('<title>')) throw new Error('Delivery UI must have a document title.');
for (const entry of entries.filter(e => e.endsWith('.js') || e.endsWith('.mjs'))) {
  const check = spawnSync(process.execPath, ['--check', path.join(source, entry)], { stdio: 'inherit' });
  if (check.status !== 0) throw new Error(`Syntax check failed: ${entry}`);
}
await mkdir(path.join(root, 'dist'), { recursive: true });
await cp(source, path.join(root, 'dist/delivery'), { recursive: true });
console.log('Delivery UI built in dist/delivery. This is the delivery dashboard, not the IDE product build.');
