import * as Y from 'yjs';
import { HocuspocusProvider } from '@hocuspocus/provider';
import {
  createSourceDoc, cloneSourceDoc, getFileText, readManifest, fileTypeName,
  decodeSessionInfo, decodeResult, decodeSnapshot, decodeCommit, decodeCommitPage,
  decodeSaved, decodeError, decodeProjection, decodeSubmission, encodeSubmission,
  encodeUpdate, manifestHash, manifestJson, sameScope, sha256, renderText,
  validateLogicalText, SourceProtocolError, Y as SharedY,
} from '@canvas/source-runtime';
import { canonicalPath } from '../common/positions.js';
import { PendingStore } from './pending-store.js';
import { FileHistory } from './history.js';
import { SourceProofControls } from './proof-controls.js';
import { SOURCE_PROOF_VARIANTS } from '../common/proof-variants.js';

const sameRevision = (a, b) => Boolean(a && b && a.id === b.id && a.sequence === b.sequence && a.writerEpoch === b.writerEpoch && sameScope(a.scope, b.scope));
const sameReceipt = (a, b) => a.operationId === b.operationId && a.durability === b.durability && sameRevision(a.revision, b.revision);

export class SourceWorkspaceSession {
  constructor(publication) {
    if (Y.Doc !== SharedY.Doc || Y.Text !== SharedY.Text) throw new Error('Multiple Yjs constructor identities in source adapter');
    this.publication = publication; publication.session = this;
    this.enabled = true; this.online = false; this.initialized = false;
    this.committed = createSourceDoc(); this.doc = createSourceDoc();
    this.files = new Map(); this.bindings = new Map(); this.histories = new Map();
    this.pending = []; this.pendingRendered = new Map(); this.receipts = new Map(); this.known = new Map(); this.heads = new Map(); this.buffered = new Map(); this.issued = new Map(); this.savedWatermarks = new Map();
    this.revisionIdentities = new Map(); this.revisionSequences = new Map(); this.observedOperations = new Map(); this.revisionOperations = new Map(); this.observedSignatures = new Map();
    this.listeners = new Set(); this.ordinal = 0; this.sequence = 0;
    this.persistTail = Promise.resolve(); this.reconcileTail = Promise.resolve();
    this.events = []; this.localOrigin = { kind: 'canvas-local-text' };
    this.proofControls = new SourceProofControls(this);
  }
  async start() {
    if (!this.starting) this.starting = this.bootstrap().catch(error => { this.fault(error, 'bootstrap'); throw error; });
    return this.starting;
  }
  onChange(listener) { this.listeners.add(listener); return { dispose: () => this.listeners.delete(listener) }; }
  notify(kind, detail = {}) {
    this.events.push({ kind, at: Date.now(), ...detail }); if (this.events.length > 256) this.events.shift();
    for (const listener of this.listeners) listener(this.status());
  }
  markOnline() {
    if (this.online) return;
    this.online = true;
    this.notify('connected');
  }
  status() { return { enabled: this.enabled, initialized: this.initialized, online: this.online, scope: this.context?.scope, role: this.context?.role, revision: this.revision, pending: this.pending.map(p => ({ operationId: p.request.operationId, files: p.fileIds, status: p.status })), draft: this.draft ? { reason: this.draft.reason, files: Object.keys(this.draft.rendered) } : null, fault: this.failure?.message ?? null }; }
  runtimeIdentity() { return { sharedDocConstructor: Y.Doc === SharedY.Doc, sharedTextConstructor: Y.Text === SharedY.Text, applicationReplicasUseSharedConstructor: [this.doc, this.committed, this.mirror].filter(Boolean).every(doc => doc instanceof SharedY.Doc), replicasAreDistinct: this.doc !== this.committed && (!this.mirror || (this.mirror !== this.doc && this.mirror !== this.committed)) }; }
  isVariant(name) { return this.configuration?.proofInstrumentation === true && this.configuration.proofVariant === name; }
  async request(path, decoder, init = {}) {
    const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15000), ...init });
    const body = await response.json();
    const result = decodeResult(body, decoder);
    if (!result.ok) throw Object.assign(new SourceProtocolError(result.error.message, result.error.code, result.error.retryable), { status: response.status });
    if (!response.ok) throw new SourceProtocolError('Invalid source success response');
    return result.value;
  }
  async authenticate() {
    this.context = await this.request('/__source-proof/session', decodeSessionInfo);
    this.base = `/api/v1/workspaces/${encodeURIComponent(this.context.scope.workspaceId)}/source`;
    this.markOnline();
    return this.context;
  }
  async bootstrap() {
    const configurationResponse = await fetch('/__canvas-source/config', { credentials: 'same-origin', cache: 'no-store' });
    if (!configurationResponse.ok) throw new Error('Source mode configuration unavailable');
    const configuration = await configurationResponse.json();
    this.configuration = configuration;
    if (configuration.enabled === false) { this.enabled = false; this.initialized = true; return; }
    if (configuration.enabled !== true || configuration.root !== '/workspace/repo') throw new Error('Invalid source mode configuration');
    if (!SOURCE_PROOF_VARIANTS.includes(configuration.proofVariant ?? 'none') || ((configuration.proofVariant ?? 'none') !== 'none' && !configuration.proofInstrumentation)) throw new Error('Invalid source proof variant');
    await this.authenticate();
    let replicaId = sessionStorage.getItem('canvas-source-replica-v2');
    if (!replicaId) { replicaId = crypto.randomUUID(); sessionStorage.setItem('canvas-source-replica-v2', replicaId); }
    this.replicaId = replicaId;
    this.store = new PendingStore(`${this.context.userId}:${this.context.scope.workspaceId}:${replicaId}`);
    this.subscribe(); // Buffer first, then read a consistent snapshot.
    const snapshot = await this.request(`${this.base}/snapshot`, decodeSnapshot);
    await this.validateState(snapshot.scope, snapshot.files, snapshot.manifestHash, snapshot.update);
    Y.applyUpdate(this.committed, snapshot.update, 'snapshot');
    Y.applyUpdate(this.doc, snapshot.update, 'snapshot');
    this.revision = snapshot.revision; this.sequence = snapshot.revision.sequence;
    this.observeRevision(snapshot.revision);
    this.heads.set(this.sequence, { revision: snapshot.revision, manifestHash: snapshot.manifestHash });
    this.files = new Map(snapshot.files.map(file => [file.id, file]));
    await this.reconcile();
    const stored = await this.store.read();
    this.restorePending(stored);
    this.initialized = true;
    this.timer = setInterval(() => this.reconcile().then(() => this.pump()).catch(error => this.transportFailure(error)), 900);
    // Read-only raw sync is an explicitly separate committed mirror, never the editor doc.
    this.mirror = createSourceDoc();
    this.provider = new HocuspocusProvider({ url: `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/source-sync`, name: this.context.scope.workspaceId, document: this.mirror, token: null });
    this.notify('ready');
    if (!this.draft) this.pump();
  }
  restorePending(stored) {
    if (stored?.scope && !sameScope(stored.scope, this.context.scope)) throw new Error('Stored draft scope mismatch');
    if (stored?.draft) this.draft = stored.draft;
    for (const wire of stored?.pending ?? []) {
      const request = decodeSubmission(wire);
      if (!sameScope(request.scope, this.context.scope)) throw new Error('Stored operation scope mismatch');
      const record = this.record(request); this.pending.push(record);
      for (const op of request.operations) if (op.kind === 'edit') Y.applyUpdate(this.doc, op.update, 'restore-pending');
    }
    if (stored?.pendingRendered !== undefined) {
      if (!stored.pendingRendered || typeof stored.pendingRendered !== 'object' || Array.isArray(stored.pendingRendered)) throw new Error('Invalid stored pending text');
      const pendingIds = new Set(this.pending.flatMap(record => record.fileIds));
      for (const [id, text] of Object.entries(stored.pendingRendered)) {
        if (!pendingIds.has(id)) throw new Error('Stored pending text has no matching operation');
        validateLogicalText(text); this.pendingRendered.set(id, text);
      }
    }
  }
  subscribe() {
    this.subscription?.close();
    this.subscription = new EventSource(`${this.base}/events`, { withCredentials: true });
    this.subscription.addEventListener('commit', event => {
      try { const commit = decodeCommit(JSON.parse(event.data)); this.observeFeed(commit).then(() => this.reconcile().catch(error => this.transportFailure(error))).catch(error => this.fault(error, 'commit-feed')); }
      catch (error) { this.fault(error, 'commit-feed'); }
    });
    this.subscription.addEventListener('source-error', event => {
      try { const error = decodeError(JSON.parse(event.data)); this.transportFailure(Object.assign(new Error(error.message), error)); }
      catch (error) { this.fault(error, 'commit-feed-error'); }
      this.subscription.close();
    });
    this.subscription.onerror = () => { this.online = false; this.notify('disconnected'); };
  }
  async observeFeed(commit) {
    await this.checkKnown(commit);
    const sequence = commit.receipt.revision.sequence;
    const existing = this.buffered.get(sequence);
    if (existing && await this.signature(existing) !== await this.signature(commit)) throw new Error('Conflicting buffered source commit identity');
    this.buffered.set(sequence, commit);
  }
  reconcile() {
    const run = this.reconcileTail.then(async () => {
      if (!this.base || !this.revision || this.failure) return;
      let more = true;
      while (more) {
        const page = await this.request(`${this.base}/commits?afterSequence=${this.sequence}`, decodeCommitPage);
        if (!sameScope(page.scope, this.context.scope) || page.afterSequence !== this.sequence) throw new Error('Source replay cursor mismatch');
        this.observeRevision(page.headRevision);
        for (const commit of page.commits) await this.applyCommit(commit);
        if (page.throughSequence !== this.sequence) throw new Error('Noncontiguous source page');
        if (!page.commits.length && page.headRevision.sequence !== this.sequence) throw new Error('Source replay skipped a gap');
        if (page.headRevision.sequence === this.sequence && !sameRevision(page.headRevision, this.revision)) throw new Error('Source replay head identity mismatch');
        more = this.sequence < page.headRevision.sequence;
      }
      for (const [sequence, commit] of this.buffered) {
        if (sequence <= this.sequence) { await this.checkKnown(commit); this.buffered.delete(sequence); }
      }
      this.markOnline();
    });
    this.reconcileTail = run.catch(() => {});
    return run;
  }
  async validateState(scope, files, expectedHash, update, base) {
    if (!sameScope(scope, this.context.scope)) throw new Error('Source scope mismatch');
    if (await manifestHash(scope, files) !== expectedHash) throw new Error('Source manifest hash mismatch');
    const candidate = base ? cloneSourceDoc(base) : createSourceDoc();
    try {
      Y.applyUpdate(candidate, update, 'validate');
      if (candidate.store.pendingStructs || candidate.store.pendingDs) throw new Error('Unresolved source update');
      if (manifestJson(scope, readManifest(candidate)) !== manifestJson(scope, files)) throw new Error('Manifest/update mismatch');
      for (const file of files) if (file.encoding === 'utf8') {
        const logical = getFileText(candidate, file.id).toString();
        validateLogicalText(logical);
        const bytes = renderText(logical, file);
        if (bytes.byteLength !== file.bytes || await sha256(bytes) !== file.blob) throw new Error('Rendered source text does not match committed blob');
      }
    } finally { candidate.destroy(); }
  }
  async signature(commit) { return `${JSON.stringify(commit.receipt)}:${commit.manifestHash}:${await sha256(commit.update)}`; }
  observeRevision(revision) {
    if (!sameScope(revision.scope, this.context.scope)) throw new Error('Source revision scope mismatch');
    const known = this.revisionIdentities.get(revision.sequence);
    if (known && !sameRevision(known, revision)) throw new Error('Conflicting source revision identity');
    const sequence = this.revisionSequences.get(revision.id);
    if (sequence !== undefined && sequence !== revision.sequence) throw new Error('Source revision ID reused at another sequence');
    for (const other of this.revisionIdentities.values()) {
      if ((other.sequence < revision.sequence && other.writerEpoch > revision.writerEpoch) || (other.sequence > revision.sequence && other.writerEpoch < revision.writerEpoch)) throw new Error('Source writer epoch decreased across revisions');
    }
    this.revisionIdentities.set(revision.sequence, revision); this.revisionSequences.set(revision.id, revision.sequence);
  }
  observeReceipt(receipt) {
    this.observeRevision(receipt.revision);
    const prior = this.observedOperations.get(receipt.operationId);
    if (prior && !sameReceipt(prior, receipt)) throw new Error('Conflicting source operation receipt identity');
    const operation = this.revisionOperations.get(receipt.revision.sequence);
    if (operation !== undefined && operation !== receipt.operationId) throw new Error('Source revision has conflicting operation identities');
    this.observedOperations.set(receipt.operationId, receipt); this.revisionOperations.set(receipt.revision.sequence, receipt.operationId);
  }
  async checkKnown(commit) {
    if (!sameScope(commit.receipt.revision.scope, this.context.scope)) throw new Error('Source receipt scope mismatch');
    this.observeReceipt(commit.receipt);
    const signature = await this.signature(commit);
    const observed = this.observedSignatures.get(commit.receipt.revision.sequence);
    if (observed && observed !== signature) throw new Error('Conflicting observed source commit identity');
    this.observedSignatures.set(commit.receipt.revision.sequence, signature);
    const known = this.known.get(commit.receipt.revision.sequence);
    if (known && known !== signature) throw new Error('Conflicting committed source identity');
    const head = this.heads.get(commit.receipt.revision.sequence);
    if (head && (!sameRevision(head.revision, commit.receipt.revision) || head.manifestHash !== commit.manifestHash)) throw new Error('Conflicting known source head identity');
    const receipt = this.receipts.get(commit.receipt.operationId);
    if (receipt && !sameReceipt(receipt, commit.receipt)) throw new Error('Conflicting source receipt identity');
  }
  async applyCommit(commit) {
    await this.checkKnown(commit);
    const revision = commit.receipt.revision;
    if (revision.sequence <= this.sequence) return;
    if (revision.sequence !== this.sequence + 1) throw new Error('Source sequence gap');
    const prior = this.receipts.get(commit.receipt.operationId);
    if (prior && !sameReceipt(prior, commit.receipt)) throw new Error('Operation appeared at multiple source revisions');
    await this.validateState(revision.scope, commit.files, commit.manifestHash, commit.update, this.committed);
    const before = this.files;
    const next = new Map(commit.files.map(file => [file.id, file]));
    const installLifecycle = await this.prepareLifecycle?.(before, next);
    const activeBindings = [...this.bindings.values()].flatMap(set => [...set]).filter(binding => !binding.disposed && !this.draft);
    const selections = new Map(activeBindings.map(binding => [binding, binding.selectionState()]));
    const models = activeBindings.map(binding => binding.model.textEditorModel);
    const record = this.pending.find(item => item.request.operationId === commit.receipt.operationId);
    this.publication.install(revision.id, models, () => {
      Y.applyUpdate(this.committed, commit.update, 'committed');
      Y.applyUpdate(this.doc, commit.update, record ? this.localOrigin : 'committed');
      this.files = next; this.revision = revision; this.sequence = revision.sequence;
      this.receipts.set(commit.receipt.operationId, commit.receipt);
      if (record) { record.status = 'committed'; record.resolve(commit.receipt); }
      this.pending = this.pending.filter(item => item.status !== 'committed');
      for (const [fileId, history] of this.histories) history.observeCommit(commit.receipt, before.get(fileId), next.get(fileId));
      for (const set of this.bindings.values()) for (const binding of set) if (!binding.disposed) binding.install(selections.get(binding));
      installLifecycle?.(selections);
      if (record?.request.preconditions && record.fileIds.length > 1) for (const id of record.fileIds) this.history(id).barrier('Multi-file semantic undo is unsupported');
      this.logicalFileEvents?.(before, next);
    });
    this.known.set(revision.sequence, await this.signature(commit));
    this.heads.set(revision.sequence, { revision, manifestHash: commit.manifestHash });
    await this.publication.completed();
    await this.persist();
    this.notify('commit', { sequence: revision.sequence, operationId: commit.receipt.operationId });
  }
  fileForPath(path) { return [...this.files.values()].find(file => file.path === path); }
  fileForUri(uri) { const path = canonicalPath(uri); return path === undefined ? undefined : this.fileForPath(path); }
  bindingForUri(uri) { const file = this.fileForUri(uri); return file ? [...(this.bindings.get(file.id) ?? [])].find(binding => binding.model.uri === uri.toString()) : undefined; }
  getText(fileId) { return getFileText(this.doc, fileId); }
  attach(binding) {
    let set = this.bindings.get(binding.fileId); if (!set) this.bindings.set(binding.fileId, set = new Set());
    set.add(binding);
    binding.history = this.history(binding.fileId);
    return { dispose: () => set.delete(binding) };
  }
  history(fileId) {
    let history = this.histories.get(fileId);
    if (!history) { history = new FileHistory(this, fileId); this.histories.set(fileId, history); }
    return history;
  }
  assertWritable(fileId) {
    if (!this.initialized || this.failure || this.draft || !['owner', 'editor'].includes(this.context?.role)) throw new SourceProtocolError('Source is not writable', 'unsupported_writer');
    const file = this.files.get(fileId);
    if (fileId && file?.encoding !== 'utf8') throw new SourceProtocolError('File is deleted or opaque', 'unsupported_writer');
  }
  dirty(fileId) { return Boolean(this.draft?.rendered[fileId] !== undefined) || this.pending.some(record => record.fileIds.includes(fileId)); }
  record(request) {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); promise.catch(() => {});
    const record = { request, fileIds: [...new Set(request.operations.flatMap(op => op.kind === 'edit' ? op.fileIds : [op.fileId]))], ordinal: ++this.ordinal, status: 'pending', promise, resolve, reject };
    this.issued.set(request.operationId, record); return record;
  }
  enqueue(operations, preconditions) {
    this.assertWritable();
    const request = { schemaVersion: 2, scope: this.context.scope, operationId: `op-${crypto.randomUUID()}`, operations, ...(preconditions?.length ? { preconditions } : {}) };
    // Shared encoder validates and records the exact immutable logical request.
    const record = this.record(decodeSubmission(encodeSubmission(request)));
    this.pending.push(record);
    if (record.fileIds.length === 1) this.lastLocalFileId = record.fileIds[0];
    this.persist().then(() => { this.refreshDirty(); this.pump(); }).catch(error => this.fault(error, 'pending-storage'));
    this.notify('pending', { operationId: record.request.operationId });
    return record;
  }
  localText(fileId, edits) {
    this.assertWritable(fileId);
    const text = this.getText(fileId);
    let candidate = text.toString();
    for (const edit of edits) candidate = candidate.slice(0, edit.start) + edit.text + candidate.slice(edit.end);
    validateLogicalText(candidate);
    const update = this.capture([fileId], this.localOrigin, () => { for (const edit of edits) { text.delete(edit.start, edit.end - edit.start); text.insert(edit.start, edit.text); } });
    return this.enqueue([{ kind: 'edit', fileIds: [fileId], update }]);
  }
  capture(fileIds, origin, mutate) {
    let update;
    const listener = (bytes, actualOrigin) => { if (actualOrigin === origin) update = bytes; };
    this.doc.on('update', listener);
    try { this.doc.transact(mutate, origin); }
    finally { this.doc.off('update', listener); }
    if (update) return update;
    // Encoding this.doc against its own vector still includes historical DeleteSets.
    const empty = createSourceDoc();
    try { return Y.encodeStateAsUpdate(empty); }
    finally { empty.destroy(); }
  }
  async pump() {
    if (this.pumping || !this.initialized || this.failure || this.draft || !this.online) return;
    this.pumping = true;
    try {
      await this.persistTail;
      while (this.pending.length && !this.draft && !this.failure) {
        const record = this.pending[0]; record.status = 'sending';
        try {
          const receipt = await this.request(`${this.base}/append`, decodeSaved, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(encodeSubmission(record.request)) });
          if (receipt.operationId !== record.request.operationId || !sameScope(receipt.revision.scope, this.context.scope)) throw new Error('Append receipt identity mismatch');
          this.observeReceipt(receipt);
          const prior = this.receipts.get(receipt.operationId);
          if (prior && !sameReceipt(prior, receipt)) throw new Error('Append/replay receipt identity mismatch');
          this.receipts.set(receipt.operationId, receipt); record.resolve(receipt);
          await this.reconcile();
          if (this.sequence < receipt.revision.sequence) throw new Error('Receipt absent from durable replay');
          this.pending = this.pending.filter(item => item !== record);
          await this.persist(); this.refreshDirty();
        } catch (error) {
          record.status = 'uncertain';
          if (['stale_source', 'path_conflict', 'idempotency_conflict', 'invalid_source_update', 'unsupported_writer', 'forbidden', 'revoked'].includes(error.code)) {
            this.quarantine(error, record); record.reject(error);
          } else this.transportFailure(error);
          break;
        }
      }
    } finally { this.pumping = false; }
  }
  async barrier(fileId) {
    const watermark = this.ordinal;
    const records = [...this.issued.values()].filter(record => record.fileIds.includes(fileId) && record.ordinal <= watermark && record.ordinal > (this.savedWatermarks.get(fileId) ?? 0));
    const ids = records.map(record => record.request.operationId);
    this.notify('save-barrier', { fileId, operations: ids });
    await this.proofControls.reached('save-barrier', { fileId, operationIds: ids, watermark, revision: this.revision });
    await this.waitRecords(records);
    this.savedWatermarks.set(fileId, watermark);
    return ids;
  }
  async waitRecords(records) {
    if (!records.length) return;
    if (!this.online && records.some(record => !this.receipts.has(record.request.operationId))) throw new SourceProtocolError('Source disconnected; changes remain unsaved', 'storage_unavailable', true);
    let subscription;
    const failure = new Promise((_resolve, reject) => {
      subscription = this.onChange(status => {
        if (status.fault || status.draft || !status.online) reject(new SourceProtocolError('Source save has not completed; pending work is retained', 'storage_unavailable', true));
      });
    });
    try { await Promise.race([Promise.all(records.map(record => record.promise)), failure]); }
    finally { subscription.dispose(); }
  }
  async flush() { await this.waitRecords([...this.pending]); await this.reconcile(); }
  async semantic(operations, preconditions, fileIds) {
    const record = this.enqueue(operations, preconditions);
    const receipt = await record.promise;
    await this.reconcile(); await this.publication.settled();
    return receipt;
  }
  async setEol(fileId, eol, guard, ownedIdCallback, beforeEnqueue) {
    this.assertWritable(fileId); await this.flush();
    const file = this.files.get(fileId);
    beforeEnqueue?.();
    const record = this.enqueue([{ kind: 'set_eol', fileId, expectedVersion: file.version, expectedEolRevision: guard ?? file.eolRevision, eol }]);
    ownedIdCallback?.(record.request.operationId);
    const receipt = await record.promise; await this.reconcile(); return receipt;
  }
  async upload(bytes) {
    const blob = await sha256(bytes);
    await this.request(`${this.base}/blobs`, value => { if (value?.blob !== blob || value.bytes !== bytes.byteLength) throw new Error('Blob admission mismatch'); return value; }, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Content-SHA256': blob }, body: bytes });
    return blob;
  }
  async projection() { return this.request(`${this.base}/projection`, decodeProjection); }
  refreshDirty() {
    for (const set of this.bindings.values()) for (const binding of set) binding.refreshDirty();
    this.notify('status');
  }
  rememberPendingText() {
    const retained = new Map();
    const unresolved = Boolean(this.doc.store.pendingStructs || this.doc.store.pendingDs);
    for (const id of new Set(this.pending.flatMap(record => record.fileIds))) {
      // A tombstoned snapshot may no longer carry a usable CRDT base. Keep the
      // last durable local rendering until this exact pending work is retired.
      if ((!this.files.has(id) || unresolved) && this.pendingRendered.has(id)) retained.set(id, this.pendingRendered.get(id));
      else if (!unresolved && (this.files.get(id)?.encoding === 'utf8' || this.doc.share.has(fileTypeName(id)))) retained.set(id, this.getText(id).toString());
    }
    this.pendingRendered = retained;
    return retained;
  }
  recoveryText() {
    const rendered = Object.fromEntries([...this.files].filter(([, file]) => file.encoding === 'utf8').map(([id]) => [id, this.getText(id).toString()]));
    for (const [id, text] of this.rememberPendingText()) rendered[id] = text;
    const pendingTextIds = new Set(this.pending.flatMap(record => record.request.operations.flatMap(operation => operation.kind === 'edit' ? operation.fileIds : operation.kind === 'set_eol' ? [operation.fileId] : [])));
    const unavailableFileIds = [...pendingTextIds].filter(id => !Object.hasOwn(rendered, id));
    return { rendered, ...(unavailableFileIds.length ? { unavailableFileIds } : {}) };
  }
  persist() {
    const pendingRendered = Object.fromEntries(this.rememberPendingText());
    if (!this.store) return Promise.resolve();
    const value = { schemaVersion: 2, scope: this.context.scope, pending: this.pending.map(record => encodeSubmission(record.request)), pendingRendered, draft: this.draft ?? null };
    this.persistTail = this.persistTail.then(() => this.store.write(value));
    return this.persistTail;
  }
  transportFailure(error) {
    this.online = false;
    if (['forbidden', 'revoked'].includes(error.code)) { this.subscription?.close(); this.provider?.disconnect(); this.quarantine(error); }
    else if ((error.code && !error.retryable && !['storage_unavailable', 'stale_writer'].includes(error.code)) || (!error.code && !['TypeError', 'AbortError', 'TimeoutError'].includes(error.name))) { this.fault(error, 'source-integrity'); return; }
    this.notify('transport-error', { code: error.code ?? 'disconnected' });
    // Retry original requests only after a successful authenticated durable replay.
  }
  quarantine(error, rejected) {
    if (this.draft) {
      // Later transport/auth failures cannot replace the original recovery material.
      this.notify('draft-rejection-repeated', { code: error.code ?? error.message });
      return;
    }
    const recovery = this.recoveryText(), { rendered } = recovery;
    for (const [id, set] of this.bindings) for (const binding of set) rendered[id] = binding.model.textEditorModel.getValue();
    if (recovery.unavailableFileIds) recovery.unavailableFileIds = recovery.unavailableFileIds.filter(id => !Object.hasOwn(rendered, id));
    this.draft = { reason: error.code ?? error.message, rejected: rejected?.request.operationId ?? null, ...recovery, operations: this.pending.map(record => encodeSubmission(record.request)), history: Object.fromEntries([...this.histories].map(([id, history]) => [id, history.describe()])), at: Date.now() };
    for (const record of this.pending) record.reject(error);
    this.pending = [];
    for (const history of this.histories.values()) history.dispose(); this.histories.clear();
    this.doc.destroy(); this.doc = cloneSourceDoc(this.committed);
    this.persist().catch(() => {}); this.refreshDirty(); this.notify('draft-retained');
  }
  fault(error, boundary) {
    if (this.failure) return;
    this.failure = { message: `Source adapter stopped at ${boundary}: ${error.code ?? error.message}`, boundary };
    this.online = false; this.subscription?.close(); this.provider?.disconnect();
    if (this.initialized) this.quarantine(error);
    this.notify('fault');
  }
  exportDraft() { return this.draft ?? { reason: 'pending', ...this.recoveryText(), operations: this.pending.map(record => encodeSubmission(record.request)) }; }
  dispose() { clearInterval(this.timer); this.subscription?.close(); this.provider?.destroy(); for (const history of this.histories.values()) history.dispose(); this.mirror?.destroy(); this.doc.destroy(); this.committed.destroy(); }
}
