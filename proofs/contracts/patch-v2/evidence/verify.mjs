// CID-006 builder checks only. Writes generated artifacts exclusively under --output.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { cp, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const args = process.argv.slice(2);
assert.ok(args.length === 2 || (args.length === 3 && args[2] === '--contracts-only'),
  'Usage: node verify.mjs --output /tmp/unique-owned-directory [--contracts-only]');
assert.equal(args[0], '--output');
const contractsOnly = args[2] === '--contracts-only';
const output = path.resolve(args[1]);
assert.ok(output.startsWith('/tmp/'), 'Generated npm/cache/config artifacts belong under /tmp');
await mkdir(output); // A run may not overwrite previous evidence.
await mkdir(path.join(output, 'logs'));
await mkdir(path.join(output, 'configs'));
const tsc = path.join(root, 'node_modules/typescript/bin/tsc');
const sha = data => createHash('sha256').update(data).digest('hex');
const commands = [];
const checks = [];
const results = {
  schemaVersion: 1, scope: 'builder_type_spec_only', startedAt: new Date().toISOString(),
  root, output, node: process.version, platform: process.platform, arch: process.arch,
  frozenBaseline: 'd859152a2791338c0a506a79e41c620feacfb59f',
  approvedProposalSha256: '670117dcfcc36ffca2978939a790ae9e7bfee0ece664c773cba417e66d939db5',
  approvedDeclarationBlockSha256: 'e1a98df89052c99ce8c0229b8fcb4a3a053e79520e4e4032444fb2b0bf048604',
  commands, checks,
  contractsOnly,
  limits: ['No source/SQL/Theia/provider runtime implemented or qualified',
    'No Docker, browser, database or provider calls', 'Builder evidence is not independent approval'],
};

async function run(name, command, argv, cwd = root) {
  const commandRecord = { name, command, argv, cwd, startedAt: new Date().toISOString() };
  const chunks = [];
  let stdout = '', stderr = '';
  const child = spawn(command, argv, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', data => { stdout += data; chunks.push(data); });
  child.stderr.on('data', data => { stderr += data; chunks.push(data); });
  let spawnError;
  child.on('error', error => { spawnError = { code: error.code, message: error.message }; });
  const closed = await new Promise(resolve => child.on('close', (exitCode, signal) => resolve({ exitCode, signal })));
  Object.assign(commandRecord, closed, { spawnError, finishedAt: new Date().toISOString() });
  const log = `cwd: ${cwd}\ncommand: ${JSON.stringify([command, ...argv])}\n\n` +
    Buffer.concat(chunks).toString('utf8') + `\nresult: ${JSON.stringify(closed)}\n`;
  const logPath = path.join(output, 'logs', `${name}.txt`);
  await writeFile(logPath, log);
  Object.assign(commandRecord, { log: path.relative(output, logPath), logSha256: sha(log) });
  commands.push(commandRecord);
  assert.equal(spawnError, undefined, `Spawn failure: ${name}`);
  assert.equal(closed.signal, null, `Signal termination: ${name}`);
  return { ...closed, stdout, stderr };
}

function passed(name, detail) { checks.push({ name, passed: true, ...detail }); }

async function compile(name, file, expectedNegative = false) {
  const config = {
    compilerOptions: { target: 'ES2023', module: 'NodeNext', moduleResolution: 'NodeNext',
      strict: true, noEmit: true, allowImportingTsExtensions: true, skipLibCheck: true, types: [] },
    files: [file],
  };
  const configPath = path.join(output, 'configs', `${name}.json`);
  await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
  const result = await run(name, process.execPath, [tsc, '--pretty', 'false', '-p', configPath]);
  const diagnostics = [...(result.stdout + result.stderr).matchAll(/^(.+)\((\d+),(\d+)\): error TS(\d+): (.+)$/gm)]
    .map(match => ({ file: match[1], line: Number(match[2]), column: Number(match[3]), code: Number(match[4]), message: match[5] }));
  if (expectedNegative) {
    assert.equal(result.exitCode, 2, `Invalid program unexpectedly accepted or compiler failed: ${name}`);
    assert.ok(diagnostics.length > 0, `Missing actual type diagnostic: ${name}`);
    for (const diagnostic of diagnostics) {
      assert.equal(path.basename(diagnostic.file), path.basename(file), `Support/import failure: ${name}`);
      assert.ok([2322, 2345, 2353, 2739, 2740, 2741, 2820].includes(diagnostic.code),
        `Expected type assignability/shape error, got ${diagnostic.code}: ${name}`);
    }
    const expectation = diagnosticExpectations[name.replace(/^negative-/, '')];
    assert.ok(expectation, `Missing named diagnostic oracle: ${name}`);
    assert.equal(diagnostics.length, 1, `Unexpected additional diagnostic: ${name}`);
    assert.equal(diagnostics[0].code, expectation.code, `Wrong diagnostic kind: ${name}`);
    for (const required of expectation.requires ?? []) {
      assert.ok((result.stdout + result.stderr).includes(required), `Wrong-reason diagnostic: ${name}; missing ${required}`);
    }
    if (expectation.weakeningControl) requiredWeakeningControls.add(expectation.weakeningControl);
  } else {
    assert.equal(result.exitCode, 0, `Valid compiler program failed: ${name}`);
    assert.equal(diagnostics.length, 0);
  }
  passed(name, { expectedNegative, diagnostics });
}

const diagnosticExpectations = JSON.parse(await readFile(path.join(here, 'bug-057/diagnostic-expectations.json'), 'utf8'));
const requiredWeakeningControls = new Set();

async function walk(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await walk(full));
    else if (entry.isFile()) found.push(full);
    else assert.fail(`Unexpected evidence symlink: ${full}`);
  }
  return found.sort();
}

try {
  const head = await run('revision', 'git', ['rev-parse', 'HEAD']);
  assert.equal(head.exitCode, 0);
  results.testedCommit = head.stdout.trim();
  const status = await run('status-before', 'git', ['status', '--short']);
  assert.equal(status.exitCode, 0);
  results.statusBefore = status.stdout;
  const compiler = await run('compiler-version', process.execPath, [tsc, '--version']);
  assert.equal(compiler.exitCode, 0);
  assert.equal(compiler.stdout.trim(), 'Version 5.9.3');
  assert.ok(process.version.startsWith('v24.'));
  assert.equal((await lstat(path.join(root, 'node_modules'))).isSymbolicLink(), false);

  const frozen = [
    'packages/contracts/src/index.ts', 'packages/contracts/src/source-v2.ts',
    'packages/contracts/type-tests/identities.ts', 'packages/contracts/type-tests/transactions.ts',
    'packages/contracts/type-tests/source-v2.ts', 'tests/contracts/boundaries.test.mjs',
    'packages/contracts/package.json', 'packages/contracts/tsconfig.json',
    'package.json', 'package-lock.json', 'docs/architecture-contracts.md', 'docs/source-protocol-v2.md',
  ];
  results.frozenFiles = [];
  for (const file of frozen) {
    const before = await run(`frozen-${file.replaceAll('/', '-')}`, 'git', ['show', `${results.frozenBaseline}:${file}`]);
    assert.equal(before.exitCode, 0);
    const current = await readFile(path.join(root, file));
    assert.equal(sha(current), sha(before.stdout), `Frozen boundary changed: ${file}`);
    results.frozenFiles.push({ file, sha256: sha(current), unchanged: true });
  }
  passed('frozen-files-unchanged', { count: frozen.length });

  const inputFiles = [
    ...frozen, 'packages/contracts/src/patch-v2.ts',
    'packages/contracts/type-tests/patch-v2.ts', 'docs/patch-protocol-v2.md',
    path.relative(root, fileURLToPath(import.meta.url)),
    path.relative(root, path.join(here, 'bug-057/diagnostic-expectations.json')),
    path.relative(root, path.join(here, 'bug-057/weakening-probe.mjs')),
    ...(await walk(path.join(here, 'programs'))).map(file => path.relative(root, file)),
  ];
  results.inputs = await Promise.all(inputFiles.map(async file => ({ file, sha256: sha(await readFile(path.join(root, file))) })));
  const declarations = await readFile(path.join(root, 'packages/contracts/src/patch-v2.ts'), 'utf8');
  assert.equal(sha(declarations.slice(declarations.indexOf('import type')).trim() + '\n'), results.approvedDeclarationBlockSha256);
  passed('exact-approved-declaration-block');

  const fixture = await readFile(path.join(root, 'packages/contracts/type-tests/patch-v2.ts'), 'utf8');
  const parts = fixture.split(/^\/\/ CASE: ([a-z0-9_]+)\n/m);
  const positivePrelude = parts[0].split('// Each CASE')[0];
  const support = await readFile(path.join(here, 'programs/support.mts'), 'utf8');
  assert.ok(support.startsWith(positivePrelude.replaceAll("'../src/", "'../../../../../packages/contracts/src/")));
  const packedConsumer = await readFile(path.join(here, 'programs/packed-consumer.mts'), 'utf8');
  assert.equal(packedConsumer, '// Compile only: resolve all three exports through an installed tarball.\n' + positivePrelude.replaceAll("'../src/", "'@canvas/contracts/").trimEnd() + '\n');
  const caseNames = [];
  for (let index = 1; index < parts.length; index += 2) {
    const name = parts[index];
    caseNames.push(name);
    const body = parts[index + 1];
    assert.equal((body.match(/@ts-expect-error/g) ?? []).length, 1, name);
    const withoutDirective = body.replace(/^\s*\/\/ @ts-expect-error[^\n]*\n/gm, '').trim();
    const actual = await readFile(path.join(here, 'programs', `negative-${name}.mts`), 'utf8');
    assert.ok(actual.trim().endsWith(withoutDirective), `Committed isolated case differs: ${name}`);
    assert.ok(!actual.includes('@ts-expect-error'), `Expected-error directive remains: ${name}`);
  }
  assert.equal(caseNames.length, 47);
  assert.deepEqual(Object.keys(diagnosticExpectations).sort(), [...caseNames].sort());
  passed('47-isolated-programs-match-fixture', { count: caseNames.length });
  const ordinary = await run('contract-fixtures', process.execPath, [tsc, '--pretty', 'false', '-p', 'packages/contracts/tsconfig.json']);
  assert.equal(ordinary.exitCode, 0);
  passed('all-contract-fixtures');
  await compile('positive', path.join(here, 'programs/positive.mts'));
  for (const name of caseNames) {
    await compile(`negative-${name}`, path.join(here, 'programs', `negative-${name}.mts`), true);
  }
  console.log('Passed positive and all 47 isolated negative compiler programs.');

  const controlOutput = path.join(output, 'weakening');
  const controlRun = await run('targeted-weakening', process.execPath,
    [path.join(here, 'bug-057/weakening-probe.mjs'), 'after', controlOutput]);
  assert.equal(controlRun.exitCode, 0);
  const controls = JSON.parse(await readFile(path.join(controlOutput, 'report.json'), 'utf8'));
  assert.equal(controls.passed, true);
  for (const name of requiredWeakeningControls) {
    const control = controls.scenarios.find(scenario => scenario.name === name);
    assert.ok(control && control.baseline.length === 1 && control.weakened.length === 0, `Unproved named guard: ${name}`);
  }
  passed('targeted-guard-weakening-controls', { cases: controls.scenarios.map(scenario => scenario.name) });

  const cache = path.join(output, 'npm-cache');
  const pack = await run('npm-pack', 'npm', ['--cache', cache, 'pack', '--json', '--ignore-scripts', '--pack-destination', output], path.join(root, 'packages/contracts'));
  assert.equal(pack.exitCode, 0);
  const inventory = JSON.parse(pack.stdout);
  assert.equal(inventory.length, 1);
  const tarball = path.join(output, inventory[0].filename);
  results.packedPackage = { ...inventory[0], tarballSha256: sha(await readFile(tarball)) };
  const consumer = path.join(output, 'consumer');
  await mkdir(consumer);
  await writeFile(path.join(consumer, 'package.json'), '{"name":"cid006-packed-consumer","private":true,"type":"module"}\n');
  await cp(path.join(here, 'programs/packed-consumer.mts'), path.join(consumer, 'consumer.mts'));
  await cp(path.join(here, 'programs/packed-runtime.mjs'), path.join(consumer, 'runtime.mjs'));
  const install = await run('npm-install-packed', 'npm', ['--cache', cache, 'install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock=false', tarball], consumer);
  assert.equal(install.exitCode, 0);
  const installed = path.join(consumer, 'node_modules/@canvas/contracts');
  assert.equal((await lstat(installed)).isSymbolicLink(), false);
  for (const entry of inventory[0].files) {
    assert.equal(sha(await readFile(path.join(installed, entry.path))), sha(await readFile(path.join(root, 'packages/contracts', entry.path))), entry.path);
  }
  await compile('packed-consumer', path.join(consumer, 'consumer.mts'));
  const runtime = await run('runtime-types-only', process.execPath, [path.join(consumer, 'runtime.mjs')], consumer);
  assert.equal(runtime.exitCode, 0);
  passed('packed-exports-type-only', { copiedPackageNotSymlink: true, runtimeEntriesRejected: 3 });

  if (contractsOnly) {
    results.omittedChecks = ['Broad root suite not rerun for BUG-057 test-only repair; original exact-commit result remains retained'];
  } else {
    const rootCheck = await run('root-check', 'npm', ['run', 'check']);
    assert.equal(rootCheck.exitCode, 0);
    passed('root-check');
  }
  for (const input of results.inputs) assert.equal(sha(await readFile(path.join(root, input.file))), input.sha256, `Input changed during verification: ${input.file}`);
  const finalStatus = await run('status-after', 'git', ['status', '--short']);
  assert.equal(finalStatus.exitCode, 0);
  results.statusAfter = finalStatus.stdout;
  results.passed = true;
} catch (error) {
  results.passed = false;
  results.failure = { name: error.name, message: error.message, stack: error.stack };
  process.exitCode = 1;
  console.error(error);
} finally {
  results.finishedAt = new Date().toISOString();
  await writeFile(path.join(output, 'result.json'), JSON.stringify(results, null, 2) + '\n');
  console.log(JSON.stringify({ passed: results.passed, checks: checks.length, output }));
}
