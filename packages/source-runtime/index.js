import * as Y from 'yjs';
export { Y };

export const ROOT_MANIFEST = 'manifest';
export const ROOT_TOMBSTONES = 'tombstones';
export const SOURCE_COOKIE = 'canvas_source_proof';
export const LIMITS = Object.freeze({ liveFiles: 256, blobBytes: 8 * 1024 ** 2,
  workspaceBytes: 32 * 1024 ** 2, editBytes: 1024 ** 2, requestBytes: 2 * 1024 ** 2,
  pageCommits: 128, pageBytes: 8 * 1024 ** 2, snapshotBytes: 64 * 1024 ** 2 });
const encoder = new TextEncoder();
const codes = new Set(['forbidden', 'revoked', 'stale_writer', 'path_conflict',
  'idempotency_conflict', 'unsupported_writer', 'stale_source', 'invalid_source_update', 'storage_unavailable']);

export class SourceProtocolError extends Error {
  constructor(message = 'Invalid source request', code = 'invalid_source_update', retryable = false) {
    super(message); this.name = 'SourceProtocolError'; this.code = code; this.retryable = retryable;
  }
}
function fail(message = 'Invalid source request') { throw new SourceProtocolError(message); }
export function object(value, required, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) fail();
  const allowed = new Set([...required, ...optional]);
  if (required.some(key => !Object.hasOwn(value, key)) || Object.keys(value).some(key => !allowed.has(key) || value[key] === undefined)) fail('Unexpected or missing source field');
  return value;
}
export function id(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value)) fail('Invalid source identity');
  return value;
}
export function hash(value) { if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) fail('Invalid SHA-256'); return value; }
export function counter(value, minimum = 0) { if (!Number.isSafeInteger(value) || value < minimum) fail('Invalid source counter'); return value; }
function bool(value) { if (typeof value !== 'boolean') fail(); return value; }
function eol(value) { if (value !== 'lf' && value !== 'crlf') fail('Unsupported EOL'); return value; }
export function path(value) {
  if (typeof value !== 'string' || !value || value.length > 1024 || !value.isWellFormed() || value !== value.normalize('NFC') || value.startsWith('/') || /[\\\p{Cc}:]/u.test(value) || value.split('/').some(p => !p || p === '.' || p === '..' || p.toLowerCase() === '.git')) fail('Invalid source path');
  return value;
}
function array(value, maximum, nonempty = false) { if (!Array.isArray(value) || value.length > maximum || (nonempty && !value.length)) fail('Invalid source list'); return value; }
function unique(values) { if (new Set(values).size !== values.length) fail('Duplicate source identity'); }
function version(value) { if (value !== 2) fail('Unsupported source schema'); return 2; }
export function decodeScope(value) {
  object(value, ['tenantId', 'roomId', 'workspaceId']);
  return { tenantId: id(value.tenantId), roomId: id(value.roomId), workspaceId: id(value.workspaceId) };
}
export function sameScope(a, b) { return a.tenantId === b.tenantId && a.roomId === b.roomId && a.workspaceId === b.workspaceId; }
export function decodeRevision(value) {
  object(value, ['id', 'scope', 'sequence', 'writerEpoch']);
  return { id: id(value.id), scope: decodeScope(value.scope), sequence: counter(value.sequence), writerEpoch: counter(value.writerEpoch) };
}
export function decodeSaved(value) {
  object(value, ['operationId', 'revision', 'durability']); if (value.durability !== 'committed') fail();
  return { operationId: id(value.operationId), revision: decodeRevision(value.revision), durability: 'committed' };
}
export function encodeUpdate(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > LIMITS.snapshotBytes) fail('Update exceeds bounds');
  let binary = ''; for (let offset = 0; offset < bytes.length; offset += 16384) binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  return btoa(binary);
}
export function decodeUpdate(value, maximum = LIMITS.snapshotBytes) {
  if (typeof value !== 'string' || value.length > 4 * Math.ceil(maximum / 3) || value.length % 4 || /[^A-Za-z0-9+/=]/.test(value) || (value.includes('=') && !/^[^=]*={1,2}$/.test(value))) fail('Invalid base64 update');
  const binary = atob(value); const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  if (bytes.length > maximum || encodeUpdate(bytes) !== value) fail('Noncanonical base64 update'); return bytes;
}
function decodeOperation(value) {
  if (!value || typeof value !== 'object') fail();
  switch (value.kind) {
    case 'edit': {
      object(value, ['kind', 'fileIds', 'update']); const fileIds = array(value.fileIds, LIMITS.liveFiles, true).map(id); unique(fileIds);
      return { kind: 'edit', fileIds, update: decodeUpdate(value.update, LIMITS.editBytes) };
    }
    case 'create': {
      object(value, ['kind', 'fileId', 'path', 'blob', 'encoding', 'executable'], value.encoding === 'utf8' ? ['eol'] : []);
      if (!['utf8', 'binary'].includes(value.encoding)) fail();
      return { kind: 'create', fileId: id(value.fileId), path: path(value.path), blob: hash(value.blob), encoding: value.encoding, executable: bool(value.executable), ...(value.encoding === 'utf8' ? { eol: eol(value.eol) } : {}) };
    }
    case 'rename': object(value, ['kind', 'fileId', 'expectedVersion', 'path']); break;
    case 'delete': object(value, ['kind', 'fileId', 'expectedVersion']); break;
    case 'mode': object(value, ['kind', 'fileId', 'expectedVersion', 'executable']); break;
    case 'replace_binary': object(value, ['kind', 'fileId', 'expectedVersion', 'blob']); break;
    case 'set_eol': object(value, ['kind', 'fileId', 'expectedVersion', 'expectedEolRevision', 'eol']); break;
    default: fail('Unsupported source operation');
  }
  const result = { kind: value.kind, fileId: id(value.fileId), expectedVersion: counter(value.expectedVersion, 1) };
  if (value.kind === 'rename') result.path = path(value.path);
  if (value.kind === 'mode') result.executable = bool(value.executable);
  if (value.kind === 'replace_binary') result.blob = hash(value.blob);
  if (value.kind === 'set_eol') { result.eol = eol(value.eol); result.expectedEolRevision = id(value.expectedEolRevision); }
  return result;
}
export function decodeSubmission(value) {
  object(value, ['schemaVersion', 'scope', 'operationId', 'operations'], ['preconditions']);
  const result = { schemaVersion: version(value.schemaVersion), scope: decodeScope(value.scope), operationId: id(value.operationId), operations: array(value.operations, 1024, true).map(decodeOperation) };
  if (Object.hasOwn(value, 'preconditions')) {
    result.preconditions = array(value.preconditions, LIMITS.liveFiles, true).map(entry => {
      object(entry, ['fileId', 'expectedVersion']); return { fileId: id(entry.fileId), expectedVersion: counter(entry.expectedVersion, 1) };
    }); unique(result.preconditions.map(entry => entry.fileId));
  } return result;
}
function wireOperations(operations) { return operations.map(op => op.kind === 'edit' ? { ...op, update: encodeUpdate(op.update) } : { ...op }); }
export function encodeSubmission(value) {
  const wire = { ...value, operations: wireOperations(value.operations) }; decodeSubmission(wire); return wire;
}
export function decodeManifestFile(value) {
  const base = ['id', 'path', 'version', 'blob', 'bytes', 'encoding', 'executable'];
  object(value, value?.encoding === 'utf8' ? [...base, 'eol', 'eolRevision', 'utf8Bom'] : base);
  if (!['utf8', 'binary'].includes(value.encoding)) fail();
  const bytes = counter(value.bytes); if (bytes > LIMITS.blobBytes) fail('File exceeds bounds');
  return { id: id(value.id), path: path(value.path), version: counter(value.version, 1), blob: hash(value.blob), bytes, encoding: value.encoding, executable: bool(value.executable), ...(value.encoding === 'utf8' ? { eol: eol(value.eol), eolRevision: id(value.eolRevision), utf8Bom: bool(value.utf8Bom) } : {}) };
}
export function compareUtf8(a, b) {
  const aa = encoder.encode(a), bb = encoder.encode(b);
  for (let i = 0; i < Math.min(aa.length, bb.length); i++) if (aa[i] !== bb[i]) return aa[i] - bb[i]; return aa.length - bb.length;
}
export function decodeManifest(value) {
  const files = array(value, LIMITS.liveFiles).map(decodeManifestFile);
  unique(files.map(f => f.id)); unique(files.map(f => f.path));
  if (files.reduce((n, f) => n + f.bytes, 0) > LIMITS.workspaceBytes) fail('Workspace exceeds bounds');
  return files.sort((a, b) => compareUtf8(a.path, b.path));
}
export function decodeSnapshot(value) {
  object(value, ['schemaVersion', 'scope', 'revision', 'update', 'files', 'manifestHash']);
  const result = { schemaVersion: version(value.schemaVersion), scope: decodeScope(value.scope), revision: decodeRevision(value.revision), update: decodeUpdate(value.update), files: decodeManifest(value.files), manifestHash: hash(value.manifestHash) };
  if (!sameScope(result.scope, result.revision.scope)) fail('Snapshot scope mismatch'); return result;
}
export function decodeCommit(value) {
  object(value, ['schemaVersion', 'receipt', 'update', 'files', 'manifestHash']);
  return { schemaVersion: version(value.schemaVersion), receipt: decodeSaved(value.receipt), update: decodeUpdate(value.update), files: decodeManifest(value.files), manifestHash: hash(value.manifestHash) };
}
export function encodeSnapshot(value) { const wire = { ...value, update: encodeUpdate(value.update) }; decodeSnapshot(wire); return wire; }
export function encodeCommit(value) { const wire = { ...value, update: encodeUpdate(value.update) }; decodeCommit(wire); return wire; }
export function decodeCommitPage(value) {
  object(value, ['schemaVersion', 'scope', 'afterSequence', 'throughSequence', 'headRevision', 'commits']);
  const result = { schemaVersion: version(value.schemaVersion), scope: decodeScope(value.scope), afterSequence: counter(value.afterSequence), throughSequence: counter(value.throughSequence), headRevision: decodeRevision(value.headRevision), commits: array(value.commits, LIMITS.pageCommits).map(decodeCommit) };
  if (!sameScope(result.scope, result.headRevision.scope) || result.throughSequence !== result.afterSequence + result.commits.length || result.throughSequence > result.headRevision.sequence || (!result.commits.length && result.throughSequence !== result.headRevision.sequence)) fail('Invalid commit page cursor');
  result.commits.forEach((commit, index) => { if (!sameScope(result.scope, commit.receipt.revision.scope) || commit.receipt.revision.sequence !== result.afterSequence + index + 1) fail('Commit gap or scope mismatch'); });
  unique(result.commits.map(c => c.receipt.operationId)); unique(result.commits.map(c => c.receipt.revision.id));
  const tail = result.commits.at(-1)?.receipt.revision;
  if (tail && result.throughSequence === result.headRevision.sequence && canonicalJson(tail) !== canonicalJson(result.headRevision)) fail('Page head revision mismatch');
  if (result.throughSequence < result.headRevision.sequence && result.commits.some(c => c.receipt.revision.id === result.headRevision.id)) fail('Page head reuses an earlier revision');
  return result;
}
export function encodeCommitPage(value) { const wire = { ...value, commits: value.commits.map(encodeCommit) }; decodeCommitPage(wire); return wire; }
export function decodeError(value) {
  object(value, ['code', 'retryable', 'message']); if (!codes.has(value.code) || typeof value.message !== 'string' || value.message.length > 256) fail('Invalid source error');
  return { code: value.code, retryable: bool(value.retryable), message: value.message };
}
export function decodeResult(value, decodeValue) {
  object(value, value?.ok === true ? ['ok', 'value'] : ['ok', 'error']);
  if (value.ok === true) return { ok: true, value: decodeValue(value.value) };
  if (value.ok !== false) fail(); return { ok: false, error: decodeError(value.error) };
}
function decodeProjectionAck(value) {
  object(value, ['schemaVersion', 'scope', 'revision', 'manifestHash', 'state']); if (value.state !== 'projected') fail();
  const result = { schemaVersion: version(value.schemaVersion), scope: decodeScope(value.scope), revision: decodeRevision(value.revision), manifestHash: hash(value.manifestHash), state: 'projected' };
  if (!sameScope(result.scope, result.revision.scope)) fail(); return result;
}
export function decodeProjection(value) {
  object(value, ['schemaVersion', 'scope', 'sourceRevision', 'state', 'acknowledgment'], value?.state === 'failed' ? ['error'] : []);
  if (!['ready', 'pending', 'failed'].includes(value.state)) fail();
  const result = { schemaVersion: version(value.schemaVersion), scope: decodeScope(value.scope), sourceRevision: decodeRevision(value.sourceRevision), state: value.state, acknowledgment: value.acknowledgment === null ? null : decodeProjectionAck(value.acknowledgment) };
  if (!sameScope(result.scope, result.sourceRevision.scope) || (result.acknowledgment && !sameScope(result.scope, result.acknowledgment.scope))) fail();
  if (result.acknowledgment && (result.acknowledgment.revision.sequence > result.sourceRevision.sequence || (result.acknowledgment.revision.sequence === result.sourceRevision.sequence && canonicalJson(result.sourceRevision) !== canonicalJson(result.acknowledgment.revision)) || (result.acknowledgment.revision.sequence < result.sourceRevision.sequence && result.acknowledgment.revision.id === result.sourceRevision.id))) fail('Projection revision mismatch');
  if (value.state === 'ready' && (!result.acknowledgment || canonicalJson(result.sourceRevision) !== canonicalJson(result.acknowledgment.revision))) fail('Ready projection lacks current acknowledgment');
  if (value.state === 'failed') result.error = decodeError(value.error); return result;
}
export function decodeSessionInfo(value) {
  object(value, ['userId', 'scope', 'role', 'membershipVersion']); if (!['owner', 'editor', 'viewer'].includes(value.role)) fail();
  return { userId: id(value.userId), scope: decodeScope(value.scope), role: value.role, membershipVersion: counter(value.membershipVersion, 1) };
}
export function canonicalJson(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') { if (!Number.isFinite(value)) fail(); return JSON.stringify(value); }
  if (typeof value === 'string') { if (!value.isWellFormed()) fail('Malformed Unicode'); return JSON.stringify(value); }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) return `{${Object.keys(value).sort().map(key => `${canonicalJson(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  fail('Non-JSON value');
}
export async function sha256(bytes) { return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join(''); }
export function logicalRequestJson(value) {
  const wire = encodeSubmission(value); if (wire.preconditions) wire.preconditions = [...wire.preconditions].sort((a, b) => compareUtf8(a.fileId, b.fileId)); return canonicalJson(wire);
}
export async function logicalRequestHash(value) { return sha256(encoder.encode(logicalRequestJson(value))); }
export function manifestJson(scope, files) { return canonicalJson({ schemaVersion: 2, scope: decodeScope(scope), files: decodeManifest(files) }); }
export async function manifestHash(scope, files) { return sha256(encoder.encode(manifestJson(scope, files))); }
export function validateLogicalText(text) { if (typeof text !== 'string' || !text.isWellFormed() || text.includes('\r') || text.startsWith('\uFEFF')) fail('Unsupported logical text'); return text; }
export function normalizeInsertedText(text) { if (typeof text !== 'string' || !text.isWellFormed() || /\r(?!\n)/.test(text)) fail('Unsupported inserted text'); return text.replaceAll('\r\n', '\n'); }
export function importUtf8(bytes, requestedEol) {
  if (!(bytes instanceof Uint8Array) || bytes.length > LIMITS.blobBytes) fail('Invalid file bytes');
  let text; try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { fail('Unsupported UTF-8 bytes'); }
  const utf8Bom = text.startsWith('\uFEFF'); if (utf8Bom) text = text.slice(1);
  if (text.startsWith('\uFEFF') || /\r(?!\n)/.test(text) || (text.includes('\r\n') && /(?<!\r)\n/.test(text))) fail('Unsupported editable byte format');
  const observed = text.includes('\r\n') ? 'crlf' : text.includes('\n') ? 'lf' : null;
  const selected = requestedEol === undefined ? observed ?? 'lf' : eol(requestedEol);
  if (observed && selected !== observed) fail('Declared EOL differs from bytes');
  return { text: validateLogicalText(text.replaceAll('\r\n', '\n')), eol: selected, utf8Bom };
}
export function renderText(text, format) { validateLogicalText(text); eol(format.eol); bool(format.utf8Bom); return encoder.encode((format.utf8Bom ? '\uFEFF' : '') + (format.eol === 'crlf' ? text.replaceAll('\n', '\r\n') : text)); }
export function fileTypeName(fileId) { return `file:${id(fileId)}`; }
export function createSourceDoc() { const doc = new Y.Doc({ gc: false }); doc.getMap(ROOT_MANIFEST); doc.getMap(ROOT_TOMBSTONES); return doc; }
export function getFileText(doc, fileId) { const name = fileTypeName(fileId); if (!doc.share.has(name) && doc.getMap(ROOT_MANIFEST).get(fileId)?.encoding !== 'utf8') fail('File text is not in committed document'); return doc.getText(name); }
export function readManifest(doc) { return decodeManifest([...doc.getMap(ROOT_MANIFEST).values()]); }
export function cloneSourceDoc(doc) { const clone = createSourceDoc(); Y.applyUpdate(clone, Y.encodeStateAsUpdate(doc)); return clone; }
