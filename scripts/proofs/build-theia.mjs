import { cp, mkdtemp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve, join, basename } from 'node:path';
import { loggedProcess } from '../../proofs/workspace-routing/logged-process.mjs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = resolve(process.argv[2] || join(root, '.local/arch01-build'));
await mkdir(output, { recursive: true });
const context = await mkdtemp(join(tmpdir(), 'canvas-arch01-build-'));
const excluded = new Set(['node_modules', 'lib', 'src-gen', 'plugins', '.local', 'build', 'gen-webpack.config.js', 'webpack.config.js']);
for (const relative of ['apps/theia', 'proofs/workspace-routing']) {
  await cp(join(root, relative), join(context, relative), { recursive: true, filter: source => !excluded.has(basename(source)) });
}
const files = [];
async function inventory(directory, relative = '') {
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(relative, entry.name);
    if (entry.isDirectory()) await inventory(join(directory, entry.name), path);
    else if (entry.isFile()) files.push({ path, sha256: createHash('sha256').update(await readFile(join(directory, entry.name))).digest('hex') });
    else throw new Error(`Unsupported build-context entry: ${path}`);
  }
}
await inventory(context);
const manifest = {
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  sourceUncommitted: Boolean(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()),
  contextSha256: createHash('sha256').update(JSON.stringify(files)).digest('hex'), files,
  buildRunnerSha256: createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex')
};
await writeFile(join(output, 'source-manifest.json'), JSON.stringify(manifest, null, 2));
const labels = ['--label', `org.canvas-ide.source-context-sha256=${manifest.contextSha256}`, '--label', `org.canvas-ide.source-revision=${manifest.commit}`, '--label', `org.canvas-ide.source-uncommitted=${manifest.sourceUncommitted}`];
const args = ['build', '--progress=plain', '-t', 'canvas-arch01-theia:local', ...labels];
let dockerfile = 'apps/theia/Dockerfile';
if (process.env.CODEX_PROXY_CERT) {
  // Session-specific trust remains in BuildKit secret mounts, never COPY/image layers.
  // Documented cloud-environment-runtime Docker workflow; TLS verification stays on.
  const original = await readFile(join(context, dockerfile), 'utf8');
  const mountedEnvironment = '--mount=type=secret,id=proxy_ca,required=true --mount=type=secret,id=combined_ca,required=true NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca SSL_CERT_FILE=/run/secrets/combined_ca REQUESTS_CA_BUNDLE=/run/secrets/combined_ca GIT_SSL_CAINFO=/run/secrets/combined_ca';
  const adapted = original.replace(/^RUN (npm ci[^\n]*|python3 [^\n]*|npm run rebuild[^\n]*)$/gm, (_, command) => `RUN ${mountedEnvironment} ${command}`);
  dockerfile = 'Dockerfile.session';
  await writeFile(join(context, dockerfile), adapted);
  args.push('--secret', `id=proxy_ca,src=${process.env.CODEX_PROXY_CERT}`, '--secret', 'id=combined_ca,src=/etc/ssl/certs/ca-certificates.crt');
}
args.push('-f', dockerfile, context);
async function run(arguments_, filename) {
  console.log(JSON.stringify({ context, output, command: ['docker', ...arguments_] }));
  return loggedProcess('docker', arguments_, { cwd: context, env: { ...process.env, DOCKER_BUILDKIT: '1' }, logPath: join(output, filename), echo: true });
}
const results = [await run(args, 'build.log')];
if (results[0].exitCode === 0) results.push(await run(['build', '--progress=plain', '-t', 'canvas-arch01-gateway:local', ...labels, '-f', 'proofs/workspace-routing/Gateway.Dockerfile', join(context, 'proofs/workspace-routing')], 'gateway-build.log'));
const images = results.every(result => result.exitCode === 0) ? Object.fromEntries(['theia', 'gateway'].map(name => [name, execFileSync('docker', ['image', 'inspect', `canvas-arch01-${name}:local`, '--format', '{{.Id}}'], { encoding: 'utf8' }).trim()])) : {};
await writeFile(join(output, 'result.json'), JSON.stringify({ manifest, results, images }, null, 2));
process.exitCode = results.every(result => result.exitCode === 0) ? 0 : 1;
