import { mkdir, mkdtemp, readFile, readdir, writeFile, chmod } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { loggedProcess } from '../../proofs/workspace-routing/logged-process.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = resolve(process.argv[2] || join(root, '.local/arch02-build'));
await mkdir(output, { recursive: true });
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
if (git('status', '--porcelain')) throw new Error('Commit the architecture candidate before building image evidence');
const commit = git('rev-parse', 'HEAD');
const runner = await readFile(fileURLToPath(import.meta.url));
const committedRunner = execFileSync('git', ['show', `${commit}:scripts/proofs/source-collaboration-build.mjs`], { cwd: root });
if (!runner.equals(committedRunner)) throw new Error('The executing build runner differs from the frozen candidate');
const context = await mkdtemp(join(tmpdir(), 'canvas-arch02-build-'));
const directories = ['apps/theia', 'packages/theia-source', 'packages/source-runtime', 'packages/contracts', 'services/source', 'proofs/workspace-routing', 'proofs/source-collaboration'];
const scripts = git('ls-tree', '-r', '--name-only', commit, '--', 'scripts/proofs').split('\n').filter(name => /^scripts\/proofs\/source-collaboration[^/]*\.mjs$/.test(name));
// Archive the captured commit, never the mutable checkout. Ignored credentials,
// generated files and concurrent worktree edits cannot enter the build context.
const archive = execFileSync('git', ['archive', '--format=tar', commit, '--', ...directories, ...scripts], { cwd: root, maxBuffer: 64 * 1024 * 1024 });
execFileSync('tar', ['-xf', '-', '-C', context], { input: archive });
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const files = [];
async function inventory(directory, relative = '') {
  await chmod(directory, 0o755);
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const name = join(relative, entry.name), absolute = join(directory, entry.name);
    if (entry.isDirectory()) await inventory(absolute, name);
    else if (entry.isFile()) { await chmod(absolute, 0o644); files.push({ path: name, sha256: sha256(await readFile(absolute)) }); }
    else throw new Error(`Unsupported source context entry: ${name}`);
  }
}
await inventory(context);
const manifest = { proof: 'ARCH-02', commit, sourceUncommitted: false, sourceMode: 'Exact captured Git commit archive', contextSha256: sha256(JSON.stringify(files)), buildRunnerSha256: sha256(runner), files };
await writeFile(join(output, 'source-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
const labels = ['--label', 'org.canvas-ide.proof=ARCH-02', '--label', `org.canvas-ide.source-revision=${manifest.commit}`, '--label', 'org.canvas-ide.source-uncommitted=false', '--label', `org.canvas-ide.source-context-sha256=${manifest.contextSha256}`];
const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
async function dockerfileFor(file, role) {
  const original = await readFile(join(context, file), 'utf8');
  let ignore = null;
  try { ignore = await readFile(join(context, `${file}.dockerignore`)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (ignore) await writeFile(join(output, `Dockerfile.${role}.ignore.used`), ignore, { flag: 'wx' });
  const ignoreSha256 = ignore ? sha256(ignore) : null;
  if (!process.env.CODEX_PROXY_CERT) {
    await writeFile(join(output, `Dockerfile.${role}.used`), original, { flag: 'wx' });
    return { file, secrets: [], sha256: sha256(original), ignoreSha256, sessionTrust: false };
  }
  if (role === 'source') {
    // The source image already has a reviewed, ephemeral npm trust mount.
    // Preserve its Dockerfile and pass that exact secret contract.
    if (!original.includes('RUN --mount=type=secret,id=npm_ca,required=false')) throw new Error('Source Dockerfile trust contract changed; review before building');
    await writeFile(join(output, `Dockerfile.${role}.used`), original, { flag: 'wx' });
    return { file, secrets: ['--secret', `id=npm_ca,src=${process.env.CODEX_PROXY_CERT}`], sha256: sha256(original), ignoreSha256, sessionTrust: true };
  }
  // Adapt only the private build context. Session trust stays in ephemeral
  // BuildKit mounts and is never copied into the image or repository.
  const instructions = [];
  for (const line of original.split('\n')) {
    if (instructions.length && /\\\s*$/.test(instructions.at(-1))) instructions[instructions.length - 1] = instructions.at(-1).replace(/\\\s*$/, '') + ' ' + line.trimStart();
    else instructions.push(line);
  }
  const adapted = instructions.map(line => {
    if (!line.startsWith('RUN ')) return line;
    if (line.startsWith('RUN --mount') || line.startsWith('RUN [')) throw new Error('Review non-shell/pre-mounted RUN instructions before adapting build trust');
    return 'RUN --mount=type=secret,id=proxy_ca,required=true --mount=type=secret,id=combined_ca,required=true ' +
      'NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca SSL_CERT_FILE=/run/secrets/combined_ca REQUESTS_CA_BUNDLE=/run/secrets/combined_ca GIT_SSL_CAINFO=/run/secrets/combined_ca ' +
      '/bin/sh -c ' + quote(line.slice(4).replaceAll('\n', ' '));
  }).join('\n');
  const name = `Dockerfile.${role}.session`;
  await writeFile(join(context, name), adapted);
  // Docker selects ignore policy by the Dockerfile's exact path. Preserve the
  // reviewed allowlist when this environment's trust adapter relocates it.
  if (ignore) await writeFile(join(context, `${name}.dockerignore`), ignore);
  await writeFile(join(output, `Dockerfile.${role}.used`), adapted, { flag: 'wx' });
  return { file: name, secrets: ['--secret', `id=proxy_ca,src=${process.env.CODEX_PROXY_CERT}`, '--secret', 'id=combined_ca,src=/etc/ssl/certs/ca-certificates.crt'], sha256: sha256(adapted), ignoreSha256, sessionTrust: true };
}
const results = [], images = {};
for (const [role, file] of [['source', 'services/source/Dockerfile'], ['theia', 'apps/theia/Dockerfile'], ['gateway', 'proofs/source-collaboration/gateway/Dockerfile']]) {
  const prepared = await dockerfileFor(file, role);
  const tag = `canvas-arch02-${role}:local`;
  const args = ['build', '--progress=plain', '--platform', 'linux/amd64', '-t', tag, ...labels, '--label', `org.canvas-ide.proof.role=${role}`, ...prepared.secrets, '-f', prepared.file, context];
  console.log(JSON.stringify({ phase: 'building', role, commit: manifest.commit, context, output }));
  const result = await loggedProcess('docker', args, { cwd: context, env: { ...process.env, DOCKER_BUILDKIT: '1' }, logPath: join(output, `${role}.log`), echo: false });
  results.push({ role, dockerfile: { source: file, used: prepared.file, sha256: prepared.sha256, ignoreSha256: prepared.ignoreSha256, sessionTrust: prepared.sessionTrust }, ...result });
  if (result.exitCode !== 0 || result.signal) break;
  const value = JSON.parse(execFileSync('docker', ['image', 'inspect', tag], { encoding: 'utf8' }))[0];
  if (value.Config.Labels['org.canvas-ide.source-context-sha256'] !== manifest.contextSha256 || value.Config.Labels['org.canvas-ide.source-revision'] !== manifest.commit) throw new Error('Image provenance labels do not match the build context');
  images[role] = { id: value.Id, tag };
  await writeFile(join(output, 'result.partial.json'), JSON.stringify({ manifest, results, images }, null, 2) + '\n');
}
const completed = results.length === 3 && results.every(result => result.exitCode === 0 && !result.signal);
await writeFile(join(output, 'result.json'), JSON.stringify({ manifest, results, images, completed }, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ completed, commit: manifest.commit, images, output }));
process.exitCode = completed ? 0 : 1;
