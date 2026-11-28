import { Y, ROOT_MANIFEST, ROOT_TOMBSTONES, LIMITS, createSourceDoc, fileTypeName,
  readManifest, decodeManifest, importUtf8, renderText, validateLogicalText,
  manifestHash, canonicalJson, encodeCommit, encodeCommitPage } from '@canvas/source-runtime';
import { reject } from './errors.js';

function invalid(message) { reject('invalid_source_update', message); }
export function loadDoc(bytes) {
  const doc = createSourceDoc(); Y.applyUpdate(doc, bytes);
  for (const file of readManifest(doc)) if (file.encoding === 'utf8') doc.getText(fileTypeName(file.id));
  for (const name of doc.share.keys()) if (name.startsWith('file:')) doc.getText(name);
  for(const [key,file]of doc.getMap(ROOT_MANIFEST))if(key!==file.id)invalid('Manifest identity mismatch');
  for(const name of doc.share.keys())if(name!==ROOT_MANIFEST&&name!==ROOT_TOMBSTONES&&(!name.startsWith('file:')||(!doc.getMap(ROOT_MANIFEST).has(name.slice(5))&&!doc.getMap(ROOT_TOMBSTONES).has(name.slice(5)))))invalid('Unexpected stored root');
  if (doc.store.pendingStructs || doc.store.pendingDs) invalid('Stored document has unresolved dependencies'); return doc;
}
function fileOfItem(doc, item, declared) {
  if (!(item instanceof Y.Item) || !(item.content instanceof Y.ContentString) || item.parentSub !== null) invalid('Only plain text structures are writable');
  for (const [name, type] of doc.share) if (type === item.parent) {
    if (!name.startsWith('file:') || !declared.has(name.slice(5))) invalid('Update writes an undeclared or structural type'); return name.slice(5);
  }
  invalid('Nested or unresolved text type');
}
/** Inspect every encoded struct/deletion, including already-deleted effects. */
export function applyTextUpdate(doc, operation) {
  const declared = new Set(operation.fileIds), manifest = doc.getMap(ROOT_MANIFEST);
  for (const fileId of declared) if (manifest.get(fileId)?.encoding !== 'utf8' || !doc.share.has(fileTypeName(fileId))) reject('stale_source', 'Editable file is unavailable');
  let decoded; try { decoded = Y.decodeUpdate(operation.update); } catch { invalid('Malformed collaborative update'); }
  for (const item of decoded.structs) {
    if (!(item instanceof Y.Item) || !(item.content instanceof Y.ContentString) || item.parentSub !== null) invalid('Only plain text structures are writable');
    if (typeof item.parent === 'string' && (!item.parent.startsWith('file:') || !declared.has(item.parent.slice(5)))) invalid('Forbidden collaborative root');
    if (item.parent && typeof item.parent !== 'string') invalid('Nested collaborative types are unsupported');
    const existing = doc.store.clients.get(item.id.client);
    const nextClock = existing?.length ? existing.at(-1).id.clock + existing.at(-1).length : 0;
    if (!Number.isSafeInteger(item.id.client) || !Number.isSafeInteger(item.id.clock) || item.id.clock < nextClock) invalid('Update redefines an existing structure');
  }
  const originalRoots = new Set(doc.share.keys());
  try { Y.applyUpdate(doc, operation.update, 'source-candidate'); } catch { invalid('Malformed collaborative update'); }
  if (doc.store.pendingStructs || doc.store.pendingDs) invalid('Unresolved collaborative dependencies');
  if ([...doc.share.keys()].some(name => !originalRoots.has(name))) invalid('Client created a new root');
  for (const item of decoded.structs) fileOfItem(doc, Y.getItem(doc.store, item.id), declared);
  for (const [client, intervals] of decoded.ds.clients) for (const interval of intervals) {
    let clock = interval.clock; const end = clock + interval.len;
    if (!Number.isSafeInteger(end) || interval.len <= 0) invalid('Invalid deletion range');
    while (clock < end) {
      const item = Y.getItem(doc.store, Y.createID(client, clock)); fileOfItem(doc, item, declared);
      clock = Math.min(end, item.id.clock + item.length);
    }
  }
  for (const fileId of declared) validateLogicalText(doc.getText(fileTypeName(fileId)).toString());
}
/** A retained commit must fit even when a later page head uses wider identifiers/counters. */
export function commitPageBudget(commit) {
  const revision=commit.receipt.revision;
  const page={schemaVersion:2,scope:revision.scope,afterSequence:revision.sequence-1,throughSequence:revision.sequence,headRevision:revision,commits:[commit]};
  const current=Buffer.byteLength(JSON.stringify({ok:true,value:encodeCommitPage(page)}));
  const widestHead={...revision,id:'r'.repeat(128),sequence:Number.MAX_SAFE_INTEGER,writerEpoch:Number.MAX_SAFE_INTEGER};
  return current+Buffer.byteLength(JSON.stringify(widestHead))-Buffer.byteLength(JSON.stringify(revision));
}
export async function buildCandidate(row, transaction, revision, cas, admitted) {
  const doc = loadDoc(row.snapshot), before = new Map(readManifest(doc).map(file => [file.id,file]));
  const manifest = doc.getMap(ROOT_MANIFEST), tombstones = doc.getMap(ROOT_TOMBSTONES);
  const touched = new Set(), converted = new Set();
  function boundLiveState(){
    if(manifest.size>LIMITS.liveFiles)invalid('Live file count exceeds bounds');let total=0;
    for(const file of manifest.values()) {const bytes=file.encoding==='utf8'?renderText(doc.getText(fileTypeName(file.id)).toString(),file).length:file.bytes;if(bytes>LIMITS.blobBytes)invalid('File exceeds bounds');total+=bytes;if(total>LIMITS.workspaceBytes)invalid('Workspace exceeds bounds');}
  }
  function guard(fileId, expected) { if (!before.has(fileId) || before.get(fileId).version !== expected) reject('stale_source', 'File version changed'); }
  for (const entry of transaction.preconditions ?? []) guard(entry.fileId,entry.expectedVersion);
  for (const operation of transaction.operations) if ('expectedVersion' in operation) {
    guard(operation.fileId,operation.expectedVersion);
    if (operation.kind === 'set_eol' && (before.get(operation.fileId).encoding !== 'utf8' || before.get(operation.fileId).eolRevision !== operation.expectedEolRevision)) reject('stale_source','EOL intent changed');
  }
  for (const operation of transaction.operations) {
    if (operation.kind === 'edit') {
      if(operation.fileIds.some(fileId=>!before.has(fileId)&&manifest.has(fileId)))invalid('New-file text must be included in the create blob');
      applyTextUpdate(doc,operation); for (const fileId of operation.fileIds) touched.add(fileId); boundLiveState();continue;
    }
    const fileId = operation.fileId, current = manifest.get(fileId);
    if (operation.kind === 'create') {
      if (current || tombstones.has(fileId) || doc.share.has(fileTypeName(fileId))) reject('path_conflict','File identity already exists');
      await admitted(operation.blob); const bytes = await cas.read(operation.blob);
      const format = operation.encoding === 'utf8' ? importUtf8(bytes,operation.eol) : null;
      if (format) doc.getText(fileTypeName(fileId)).insert(0,format.text);
      manifest.set(fileId,{id:fileId,path:operation.path,version:1,blob:operation.blob,bytes:bytes.length,encoding:operation.encoding,executable:operation.executable,...(format ? {eol:format.eol,utf8Bom:format.utf8Bom,eolRevision:revision.id} : {})});
    } else {
      if (!current) reject('stale_source','File is unavailable');
      switch (operation.kind) {
        case 'rename': manifest.set(fileId,{...current,path:operation.path}); break;
        case 'delete': manifest.delete(fileId);tombstones.set(fileId,{id:fileId,path:current.path,version:before.get(fileId).version+1,deletedAt:revision.id});break;
        case 'mode': manifest.set(fileId,{...current,executable:operation.executable});break;
        case 'replace_binary':
          if (current.encoding !== 'binary') invalid('Binary replacement requires a binary file');
          await admitted(operation.blob); const bytes = await cas.read(operation.blob); manifest.set(fileId,{...current,blob:operation.blob,bytes:bytes.length}); break;
        case 'set_eol':
          if (current.encoding !== 'utf8' || converted.has(fileId)) invalid('Ambiguous or nontext EOL command');
          converted.add(fileId);manifest.set(fileId,{...current,eol:operation.eol,eolRevision:revision.id});break;
        default: invalid('Unsupported operation');
      }
    }
    touched.add(fileId);
    boundLiveState();
  }
  const blobReferences = [];
  for (const fileId of touched) {
    const file = manifest.get(fileId); if (!file) continue;
    let rendered = file;
    if (file.encoding === 'utf8') {
      const bytes = renderText(doc.getText(fileTypeName(fileId)).toString(), file);
      const stored = await cas.put(bytes); rendered = {...file,blob:stored.blob,bytes:stored.bytes}; blobReferences.push(stored);
    }
    const version = before.has(fileId) ? before.get(fileId).version + 1 : 1;
    if (!Number.isSafeInteger(version)) invalid('File version exhausted');
    manifest.set(fileId,{...rendered,version});
  }
  const values = [...manifest.values()];
  if (new Set(values.map(file=>file.path)).size !== values.length) reject('path_conflict','Destination is occupied');
  const paths = new Set(values.map(file=>file.path));
  for (const value of values) { const parts = value.path.split('/'); while(parts.length>1) {parts.pop();if(paths.has(parts.join('/'))) reject('path_conflict','File conflicts with a directory');} }
  const files = decodeManifest(values), digest = await manifestHash(transaction.scope,files);
  const snapshot = Y.encodeStateAsUpdate(doc); if (snapshot.length > LIMITS.snapshotBytes) invalid('Retained source history exceeds bounds');
  const update = Y.encodeStateAsUpdate(doc, Y.encodeStateVector(loadDoc(row.snapshot)));
  const receipt = {operationId:transaction.operationId,revision,durability:'committed'};
  const commit = {schemaVersion:2,receipt,update,files,manifestHash:digest};
  if (commitPageBudget(commit) > LIMITS.pageBytes) invalid('Whole commit exceeds replay-page bounds');
  return {snapshot,commit,blobReferences};
}
