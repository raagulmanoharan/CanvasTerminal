/** Monaco columns and Y.Text indexes are UTF-16 code units. BOM is metadata. */
export function lfOffset(text, lineNumber, column) {
  if (!Number.isInteger(lineNumber) || !Number.isInteger(column) || lineNumber < 1 || column < 1) throw new Error('invalid_source_position');
  let start = 0;
  for (let line = 1; line < lineNumber; line++) {
    const next = text.indexOf('\n', start);
    if (next < 0) throw new Error('invalid_source_position');
    start = next + 1;
  }
  const end = text.indexOf('\n', start);
  const offset = start + column - 1;
  if (offset > (end < 0 ? text.length : end)) throw new Error('invalid_source_position');
  return offset;
}

export function lfPosition(text, offset) {
  if (!Number.isInteger(offset) || offset < 0 || offset > text.length) throw new Error('invalid_source_offset');
  let lineNumber = 1;
  let start = 0;
  for (let i = 0; i < offset; i++) if (text.charCodeAt(i) === 10) { lineNumber++; start = i + 1; }
  return { lineNumber, column: offset - start + 1 };
}

export function logicalChanges(before, changes) {
  const edits = changes.map((change, index) => ({
    start: lfOffset(before, change.range.startLineNumber, change.range.startColumn),
    end: lfOffset(before, change.range.endLineNumber, change.range.endColumn),
    text: change.text.replace(/\r\n/g, '\n'),
    index,
  })).sort((a, b) => b.start - a.start || b.index - a.index);
  let boundary = before.length;
  for (const edit of edits) {
    if (edit.end < edit.start || edit.end > boundary || edit.text.includes('\r')) throw new Error('invalid_source_edit');
    boundary = edit.start;
  }
  return edits;
}

/** Render a changed replica into Monaco without resetting its model or undo state. */
export function contiguousChange(before, after) {
  let start = 0;
  const max = Math.min(before.length, after.length);
  while (start < max && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  if (start > 0 && start < before.length && isLow(before.charCodeAt(start))) start--;
  let oldEnd = before.length;
  let newEnd = after.length;
  while (oldEnd > start && newEnd > start && before.charCodeAt(oldEnd - 1) === after.charCodeAt(newEnd - 1)) { oldEnd--; newEnd--; }
  if (oldEnd < before.length && isLow(before.charCodeAt(oldEnd))) { oldEnd++; newEnd++; }
  const first = lfPosition(before, start);
  const last = lfPosition(before, oldEnd);
  return { range: { startLineNumber: first.lineNumber, startColumn: first.column, endLineNumber: last.lineNumber, endColumn: last.column }, text: after.slice(start, newEnd), forceMoveMarkers: true };
}
function isLow(code) { return code >= 0xdc00 && code <= 0xdfff; }

export function canonicalPath(uri, root = '/workspace/repo') {
  if (typeof uri === 'string') {
    try { const parsed = new URL(uri); if (parsed.protocol !== 'file:') return undefined; return pathUnderRoot(decodeURIComponent(parsed.pathname), root); }
    catch { return undefined; }
  }
  if (uri?.scheme !== 'file') return undefined;
  return pathUnderRoot(typeof uri.path === 'string' ? uri.path : uri.path?.toString(), root);
}
function pathUnderRoot(path, root) {
  if (path === root) return '';
  if (!path?.startsWith(`${root}/`)) return undefined;
  const relative = path.slice(root.length + 1);
  if (relative.split('/').some(part => !part || part === '.' || part === '..') || relative.includes('\\')) return undefined;
  return relative;
}
