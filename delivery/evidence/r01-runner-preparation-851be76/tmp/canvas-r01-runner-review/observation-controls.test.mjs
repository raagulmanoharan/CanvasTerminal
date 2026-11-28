// Independent V verifier controls only. Literal observations below are never
// supplied to Theia, TypeScript, source authority, a browser, or a fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile('/tmp/canvas-arch02-independent-R01.mjs', 'utf8');
const paths = ['src/definition.ts', 'src/consumer.ts'];
const oldName = 'qRenameCurrent_test';
const newName = 'qRenameRaced_test';
const texts = [
  `export function ${oldName}(value: number): number {\n  return value + 1;\n}\n`,
  `import { ${oldName} } from "./definition";\nexport const consumer = ${oldName}(41);\n`,
];
const uriFor = path => `file:///workspace/repo/${path}`;
const modelAt = (state, path) => state.native.models.find(model => model.uri === uriFor(path));
const start = source.indexOf('function rangeOffsets(');
const end = source.indexOf('async function interactiveRename(', start);
assert.ok(start > 0 && end > start);
const validate = Function('assert', 'diagnosticPaths', 'uriFor', 'modelAt',
  source.slice(start, end) + '\nreturn validateCapturedRename;')(assert, paths, uriFor, modelAt);

function scenario() {
  const revision = { id: 'literal-revision', sequence: 4, writerEpoch: 1 };
  const models = paths.map((path, index) => ({ uri: uriFor(path), modelId: `model-${index}`, version: 11 + index }));
  const before = {
    authority: { revision, manifest: paths.map((path, index) => ({ path, id: `file-${index}` })) },
    clients: { alice: { native: { models } } },
    mounted: Object.fromEntries(paths.map((path, index) => [path, { text: texts[index] }])),
  };
  // Derive literal line/column ranges independently by scanning each line for
  // complete known names. This is self-test data, not an asserted provider result.
  const edits = [];
  for (const [index, text] of texts.entries()) {
    for (const [lineIndex, line] of text.split('\n').entries()) {
      let from = 0;
      while (true) {
        const offset = line.indexOf(oldName, from);
        if (offset < 0) break;
        edits.push({ uri: uriFor(paths[index]), fileId: `file-${index}`, modelId: models[index].modelId,
          modelVersion: models[index].version, versionId: null, text: newName,
          range: { startLineNumber: lineIndex + 1, endLineNumber: lineIndex + 1,
            startColumn: offset + 1, endColumn: offset + oldName.length + 1 } });
        from = offset + oldName.length;
      }
    }
  }
  return { before, gate: { state: 'reached', kind: 'workspace-edit-admission', mode: 'pause',
    payload: { fileIds: ['file-0', 'file-1'], sourceRevision: structuredClone(revision),
      stage: 'SourceBulkEditService.before-source-admission', edits } } };
}

test('actual absent version representation is accepted without changing input', () => {
  const value = scenario(), original = structuredClone(value);
  const observation = validate(value.gate, value.before, oldName, newName);
  assert.equal(observation.actualVersionIds.length, 3);
  assert.ok(observation.actualVersionIds.every(edit => edit.versionId === null));
  assert.deepEqual(value, original);
});
test('matching observed numeric versions remain numeric and input stays unchanged', () => {
  const value = scenario();
  for (const edit of value.gate.payload.edits) edit.versionId = edit.modelVersion;
  const original = structuredClone(value);
  validate(value.gate, value.before, oldName, newName);
  assert.deepEqual(value, original);
});
for (const [name, change] of [
  ['mismatched supplied version', value => value.gate.payload.edits[0].versionId = 8],
  ['mismatched actual model version', value => value.gate.payload.edits[0].modelVersion++],
  ['invented representative model identity', value => value.gate.payload.modelId = 'model-0'],
  ['wrong affected file set', value => value.gate.payload.fileIds = ['file-0']],
  ['wrong source revision identity', value => value.gate.payload.sourceRevision.id = 'other'],
  ['in-bounds range selecting wrong symbol characters', value => {
    value.gate.payload.edits[0].range.startColumn++;
    value.gate.payload.edits[0].range.endColumn++;
  }],
  ['unexpected EOL metadata', value => value.gate.payload.edits[0].eol = 2],
]) test(`rejects literal observation with ${name}`, () => {
  const value = scenario(); change(value);
  assert.throws(() => validate(value.gate, value.before, oldName, newName));
});
