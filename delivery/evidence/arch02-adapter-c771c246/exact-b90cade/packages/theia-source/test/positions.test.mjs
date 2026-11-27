import test from 'node:test';
import assert from 'node:assert/strict';
import { lfOffset, lfPosition, logicalChanges, contiguousChange, canonicalPath } from '../src/common/positions.js';

test('CRLF view positions map to logical UTF-16 indexes with astral Unicode', () => {
  const logical = '😀\nβ🙂\nz';
  assert.equal(lfOffset(logical, 2, 1), 3);
  assert.equal(lfOffset(logical, 3, 1), 7);
  for (let i = 0; i <= logical.length; i++) {
    const p = lfPosition(logical, i);
    assert.equal(lfOffset(logical, p.lineNumber, p.column), i);
  }
  assert.deepEqual(logicalChanges(logical, [{ rangeOffset: 4, rangeLength: 1, range: { startLineNumber: 2, startColumn: 1, endLineNumber: 2, endColumn: 2 }, text: 'a\r\nb' }]), [{ start: 3, end: 4, text: 'a\nb', index: 0 }]);
});
test('reverse edits refer to one pre-event state and reject overlap/lone CR', () => {
  assert.throws(() => logicalChanges('abc', [{ range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 2 }, text: '\r' }]));
  assert.throws(() => lfOffset('a', 2, 1));
  assert.throws(() => lfOffset('a', 1, 3));
});
test('replica display delta never splits surrogate pairs', () => {
  const d = contiguousChange('a😀z', 'a🙂z');
  assert.deepEqual(d.range, { startLineNumber: 1, startColumn: 2, endLineNumber: 1, endColumn: 4 });
  assert.equal(d.text, '🙂');
});
test('canonical root is a path boundary, not a prefix', () => {
  assert.equal(canonicalPath('file:///workspace/repo/src/a.ts'), 'src/a.ts');
  assert.equal(canonicalPath('file:///workspace/repo-other/a.ts'), undefined);
  assert.equal(canonicalPath({ scheme: 'file', path: '/workspace/repo/../elsewhere' }), undefined);
});
