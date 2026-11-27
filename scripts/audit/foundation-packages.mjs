#!/usr/bin/env node
// Metadata-only audit. This does not install packages, execute their scripts,
// change manifests/lockfiles, or connect to model/sandbox providers.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const theia = '1.77.0';
const groups = {
  browserShell: [
    'core', 'editor', 'filesystem', 'workspace', 'navigator', 'monaco',
    'keymaps', 'messages', 'preferences', 'userstorage', 'markers',
    'outline-view', 'output', 'process', 'terminal',
  ].map(name => `@theia/${name}@${theia}`),
  laterIdeCapabilities: [
    'file-search', 'search-in-workspace', 'task', 'variable-resolver',
    'plugin-ext', 'plugin-ext-vscode', 'bulk-edit', 'scm', 'vsx-registry',
  ].map(name => `@theia/${name}@${theia}`),
  buildAndEditor: [
    `@theia/cli@${theia}`, `@theia/bundle-plugin@${theia}`,
    '@theia/monaco-editor-core@1.108.201',
    'react@19.3.0', 'react-dom@19.3.0', '@types/react@19.3.0',
    '@types/react-dom@19.3.0', 'typescript@5.9.3',
  ],
  collaborationCandidates: [
    '@hocuspocus/server@4.9.0', '@hocuspocus/provider@4.9.0',
    '@hocuspocus/extension-database@4.9.0', 'yjs@13.6.33',
    'y-protocols@1.0.7', 'y-monaco@0.1.6',
  ],
  runtimeCandidates: [
    '@anthropic-ai/claude-agent-sdk@0.3.332', '@openai/codex@0.172.0',
    'e2b@2.66.0',
  ],
  // Upstream's monorepo references this private build helper. It is a negative
  // publication probe, never a recommendation for our application manifest.
  upstreamInternalOnly: [`@theia/ext-scripts@${theia}`],
};

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== '--list')) {
  process.stderr.write('Usage: node scripts/audit/foundation-packages.mjs [--list]\n');
  process.exitCode = 2;
} else if (args[0] === '--list') {
  process.stdout.write(`${JSON.stringify(groups, null, 2)}\n`);
} else {
  const requests = Object.entries(groups).flatMap(([group, specs]) =>
    specs.map(spec => ({ group, spec })),
  );
  const results = new Array(requests.length);
  let next = 0;
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const cache = join(tmpdir(), 'canvas-ide-audit-npm');

  async function inspect(index) {
    const { group, spec } = requests[index];
    const separator = spec.lastIndexOf('@');
    const expectedName = spec.slice(0, separator);
    const expectedVersion = spec.slice(separator + 1);
    try {
      const { stdout } = await run(npm, [
        '--registry=https://registry.npmjs.org', '--cache', cache,
        '--fetch-retries=0', '--fetch-timeout=20000', '--loglevel=error',
        'view', spec, 'name', 'version', 'engines', 'license',
        'peerDependencies', 'peerDependenciesMeta', 'dependencies',
        'dist.integrity', 'dist.tarball', '--json',
      ], { timeout: 25000, maxBuffer: 2 * 1024 * 1024 });
      const value = JSON.parse(stdout);
      if (group === 'upstreamInternalOnly' || Array.isArray(value) || value.name !== expectedName ||
          value.version !== expectedVersion || !value['dist.integrity']) {
        results[index] = { group, spec, status: 'failed', error: 'unexpected-metadata' };
        return;
      }
      results[index] = {
        group, spec, status: 'verified-registry-metadata',
        name: value.name, version: value.version,
        engines: value.engines ?? null, license: value.license ?? null,
        peerDependencies: value.peerDependencies ?? {},
        peerDependenciesMeta: value.peerDependenciesMeta ?? {},
        dependencies: value.dependencies ?? {},
        integrity: value['dist.integrity'], tarball: value['dist.tarball'],
      };
    } catch (error) {
      // Avoid publishing raw npm stderr, proxy addresses, or environment values.
      let reason = error.killed ? 'timeout' : 'command-failed';
      try {
        const structured = JSON.parse(error.stdout ?? '');
        if (/^[A-Z][A-Z0-9_]+$/.test(structured.error?.code ?? '')) {
          reason = structured.error.code;
        }
      } catch { /* Retain the bounded generic error. */ }
      results[index] = group === 'upstreamInternalOnly' && reason === 'E404'
        ? { group, spec, status: 'verified-unavailable', error: reason }
        : { group, spec, status: 'failed', error: reason };
    }
  }

  await Promise.all(Array.from({ length: 3 }, async () => {
    while (next < requests.length) {
      const index = next++;
      await inspect(index);
    }
  }));
  const scriptHash = createHash('sha256')
    .update(await readFile(fileURLToPath(import.meta.url))).digest('hex');
  const failed = results.filter(result => result.status === 'failed').length;
  const unavailable = results.filter(result => result.status === 'verified-unavailable').length;
  process.stdout.write(`${JSON.stringify({
    observedAt: new Date().toISOString(),
    registry: 'https://registry.npmjs.org',
    environment: { node: process.version, platform: process.platform, arch: process.arch },
    auditScriptSha256: scriptHash,
    boundary: 'Registry metadata only; no package install, build, browser, provider, sandbox, or recovery test.',
    summary: { checked: results.length, available: results.length - failed - unavailable, unavailable, failed },
    results,
  }, null, 2)}\n`);
  process.exitCode = failed ? 1 : 0;
}
