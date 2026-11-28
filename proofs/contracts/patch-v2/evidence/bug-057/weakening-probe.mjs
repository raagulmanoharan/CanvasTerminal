// Compiler-only negative-control probe. Public declarations are overlaid in
// memory; no contract source or runtime state is mutated.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../..');
const [mode, output] = process.argv.slice(2);
assert.ok(['before', 'after'].includes(mode), 'Usage: weakening-probe.mjs before|after /tmp/unique-directory');
assert.ok(path.resolve(output).startsWith('/tmp/'));
await mkdir(output); // Never replace a prior observation.
const target = path.join(root, 'packages/contracts/src/patch-v2.ts');
const original = await readFile(target, 'utf8');
const sourceTarget = path.join(root, 'packages/contracts/src/source-v2.ts');
const sourceOriginal = await readFile(sourceTarget, 'utf8');
const sha = value => createHash('sha256').update(value).digest('hex');
const options = { strict: true, noEmit: true, skipLibCheck: true, types: [],
  target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext, allowImportingTsExtensions: true };
const fixtureFile = path.join(root, 'packages/contracts/type-tests/patch-v2.ts');
const fixtureText = await readFile(fixtureFile, 'utf8');
const inputs = [target, sourceTarget, fixtureFile, fileURLToPath(import.meta.url),
  path.resolve(here, '../programs/support.mts')];
const scenarios = [
  { name: 'update_eol_variable', fields: ['eol'], misleadingBefore: true },
  { name: 'update_bom_variable', fields: ['utf8Bom'], misleadingBefore: true },
  { name: 'update_encoding_variable', fields: ['encoding'], misleadingBefore: false },
  { name: 'update_eol_pair_variable', fields: ['beforeEol', 'afterEol'], misleadingBefore: true },
];
if (mode === 'after') scenarios.push(
  { name: 'update_encoding_literal', fields: ['encoding'], allowLiteral: true },
  { name: 'binary_create_has_eol_variable', binaryEol: true },
);
const report = { mode, node: process.version, typescript: ts.version, root, argv: process.argv,
  scope: 'Actual TypeScript compiler with in-memory declaration weakening only',
  inputs: [], scenarios: [], passed: false };

function compile(file, overlay, overlayTarget = target) {
  const host = ts.createCompilerHost(options);
  const originalGetSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (filename, languageVersion, onError, shouldCreateNewSourceFile) =>
    path.resolve(filename) === overlayTarget
      ? ts.createSourceFile(filename, overlay, languageVersion, true)
      : originalGetSourceFile(filename, languageVersion, onError, shouldCreateNewSourceFile);
  const program = ts.createProgram([file], options, host);
  return ts.getPreEmitDiagnostics(program).map(diagnostic => {
    const position = diagnostic.file?.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
    return { code: diagnostic.code, file: diagnostic.file && path.relative(root, diagnostic.file.fileName),
      line: position && position.line + 1, column: position && position.character + 1,
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n') };
  });
}

try {
  assert.equal(ts.version, '5.9.3');
  for (const scenario of scenarios) {
    const file = path.resolve(here, `../programs/negative-${scenario.name}.mts`);
    inputs.push(file);
    const selectedTarget = scenario.binaryEol ? sourceTarget : target;
    const selectedOriginal = scenario.binaryEol ? sourceOriginal : original;
    let overlay = selectedOriginal;
    for (const field of scenario.fields ?? []) {
      const line = `  readonly ${field}?: never;\n`;
      const start = overlay.indexOf(line);
      assert.ok(start > 0 && start < overlay.indexOf('type WithoutFileId'), `Wrong declaration region: ${field}`);
      const replacement = scenario.allowLiteral ? "  readonly encoding?: 'utf8' | 'binary';\n" : '';
      overlay = overlay.slice(0, start) + replacement + overlay.slice(start + line.length);
    }
    if (scenario.binaryEol) {
      const line = "  | { readonly encoding: 'binary'; readonly eol?: never }";
      assert.equal(overlay.split(line).length, 2);
      overlay = overlay.replace(line, "  | { readonly encoding: 'binary'; readonly eol?: TextEolV2 }");
    }
    const baseline = compile(file, selectedOriginal, selectedTarget);
    const weakened = compile(file, overlay, selectedTarget);
    const inlineWeakened = compile(fixtureFile, overlay, selectedTarget);
    const marker = fixtureText.indexOf(`// CASE: ${scenario.name}\n`);
    assert.ok(marker >= 0);
    const directive = fixtureText.indexOf('// @ts-expect-error', marker);
    assert.ok(directive > marker);
    const expectedInlineLine = fixtureText.slice(0, directive).split('\n').length;
    const observation = { ...scenario, declaration: path.relative(root, selectedTarget), originalDeclarationSha256: sha(selectedOriginal),
      overlayDeclarationSha256: sha(overlay), baseline, weakened, inlineWeakened, expectedInlineLine };
    report.scenarios.push(observation); // Retain the actual result even if an assertion fails.
    assert.equal(baseline.length, 1, scenario.name);
    assert.equal(baseline[0].code, 2322, scenario.name);
    assert.ok(baseline[0].file.endsWith(`negative-${scenario.name}.mts`));
    assert.ok(inlineWeakened.length > 0 && inlineWeakened.every(item => item.code === 2578),
      'Inline fixture must detect weakening through unused expected-error directives');
    assert.ok(inlineWeakened.some(item => item.file === path.relative(root, fixtureFile) && item.line === expectedInlineLine),
      `The named inline directive must detect weakening: ${scenario.name}`);
    if (mode === 'before' && scenario.misleadingBefore) {
      assert.deepEqual(weakened, baseline, 'Before reproduction must retain the exact misleading diagnostic');
      assert.ok(baseline[0].message.includes('kind: "create"'));
      assert.ok(baseline[0].message.includes("Property 'encoding' is missing"));
    } else {
      assert.deepEqual(weakened, [], `Removing the intended guard must make the isolated case compile: ${scenario.name}`);
    }
  }
  report.inputs = await Promise.all(inputs.map(async file => ({ file: path.relative(root, file), sha256: sha(await readFile(file)) })));
  assert.equal(sha(await readFile(target)), sha(original), 'No public declaration edit is permitted');
  assert.equal(sha(await readFile(sourceTarget)), sha(sourceOriginal), 'No source-v2 declaration edit is permitted');
  report.passed = true;
} catch (error) {
  report.failure = { message: error.message, stack: error.stack };
  process.exitCode = 1;
} finally {
  await writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ mode, passed: report.passed, scenarios: report.scenarios.length, output }));
}
