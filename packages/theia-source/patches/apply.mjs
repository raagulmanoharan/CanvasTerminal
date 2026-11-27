import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(process.argv.find(arg => arg.startsWith('--node-modules='))?.slice(15) ?? '../../../apps/theia/node_modules');
const verify = process.argv.includes('--verify');
const manifest = JSON.parse(await readFile(join(here, 'manifest.json'), 'utf8'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const report = [];
for (const item of manifest.files) {
  const packageRoot = join(root, item.package);
  const pkg = JSON.parse(await readFile(join(packageRoot, 'package.json'), 'utf8'));
  if (pkg.version !== item.version) throw new Error(`Patch version mismatch: ${item.package} ${pkg.version}`);
  const filename = join(packageRoot, item.path);
  let original;
  try { original = await readFile(filename, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT' || item.beforeSha256 !== null) throw error; original = null; }
  if (original !== null && digest(original) === item.afterSha256) { report.push({ path: `${item.package}/${item.path}`, state: 'verified', sha256: item.afterSha256 }); continue; }
  if (verify) throw new Error(`Missing or changed patch: ${filename}`);
  if ((original === null ? null : digest(original)) !== item.beforeSha256) throw new Error(`Unrecognized upstream preimage: ${filename}`);
  let output = original ?? '';
  for (const change of item.replacements) {
    if (change.before === null) { if (original !== null) throw new Error('Expected new patch file'); output = change.after; continue; }
    if (output.split(change.before).length !== 2) throw new Error(`Patch anchor is not unique: ${filename}`);
    output = output.replace(change.before, change.after);
  }
  if (digest(output) !== item.afterSha256) throw new Error(`Patch postimage mismatch: ${filename}`);
  await mkdir(dirname(filename), { recursive: true });
  await writeFile(filename, output);
  report.push({ path: `${item.package}/${item.path}`, state: 'applied', sha256: item.afterSha256 });
}
process.stdout.write(`${JSON.stringify({ schemaVersion: 1, files: report }, null, 2)}\n`);
