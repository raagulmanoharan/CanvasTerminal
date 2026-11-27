import { canonicalPath } from '../common/positions.js';

export const PUBLICATION = Symbol.for('canvas.source.publication.v1');

/** One synchronous frontend install, followed by one ordered RPC per plugin host. */
export class SourcePublication {
  constructor() { this.hosts = new Map(); this.depth = 0; this.batchId = undefined; this.session = undefined; this.trace = []; this.notifications = []; this.stateUpdates = new Map(); this.after = []; this.detached = []; this.postTail = Promise.resolve(); }
  deferNotification(callback) { if (this.depth) this.notifications.push(callback); else callback(); }
  afterSettled(callback) { if (this.depth) this.after.push(callback); else this.settled().then(callback).catch(error => this.session?.fault(error, 'post-publication')); }
  afterDetached(callback) { if (this.depth) this.detached.push(callback); else this.completed().then(callback).catch(error => this.session?.fault(error, 'detached-view')); }
  forHost(rpc) {
    let host = this.hosts.get(rpc);
    if (!host) { host = new PublicationHost(this); this.hosts.set(rpc, host); }
    return host;
  }
  handles(uri) { return this.session?.enabled === true && canonicalPath(uri) !== undefined; }
  install(id, models, action) {
    if (this.depth !== 0) throw new Error('Reentrant source publication');
    this.depth = 1; this.batchId = id;
    const ends = [];
    const immediate = this.session?.isVariant('native-immediate');
    const endLifecycle = immediate ? undefined : this.beginLifecycle?.();
    try {
      if (!immediate) for (const model of models) ends.push(model.beginCanvasSourceUpdate());
      const value = action();
      if (value?.then) throw new Error('Source publication installation cannot be asynchronous');
      return value;
    } finally {
      try {
        for (const end of ends) end();
        endLifecycle?.();
        for (const callback of this.notifications.splice(0)) callback();
        this.releasingLifecycle = true;
        for (const callback of this.stateUpdates.values()) callback();
        this.stateUpdates.clear(); this.releasingLifecycle = false;
      }
      finally {
        this.depth = 0;
        for (const host of this.hosts.values()) host.flush(id);
        const after = this.after.splice(0);
        const detached = this.detached.splice(0);
        this.postTail = this.settled().then(async () => { for (const callback of after) await callback(); }).catch(error => { this.session?.fault(error, 'post-publication'); throw error; });
        this.postTail.catch(() => {});
        this.postTail.then(() => { for (const callback of detached) Promise.resolve().then(callback).catch(error => this.session?.fault(error, 'detached-view')); }).catch(() => {});
        this.trace.push({ id, models: models.length, at: Date.now() });
        if (this.trace.length > 256) this.trace.shift();
        this.batchId = undefined;
      }
    }
  }
  async settled() { await Promise.all([...this.hosts.values()].map(host => host.tail)); }
  async completed() { await this.postTail; }
}

class PublicationHost {
  constructor(owner) { this.owner = owner; this.pending = []; this.tail = Promise.resolve(); this.sequence = 0; }
  deferStateUpdate(key, callback) {
    if (!this.owner.depth || this.owner.releasingLifecycle) return false;
    this.owner.stateUpdates.set(key, callback); return true;
  }
  documents(native) {
    this.native = native;
    return new Proxy(native, { get: (target, name) => {
      if (name === '$acceptModelChanged') return (uri, change, dirty) => this.owner.handles(uri) || this.owner.depth
        ? this.emit({ kind: 'change', uri, change, dirty }) : target[name](uri, change, dirty);
      if (name === '$acceptDirtyStateChanged') return (uri, dirty) => this.owner.handles(uri) || this.owner.depth
        ? this.emit({ kind: 'dirty', uri, dirty }) : target[name](uri, dirty);
      if (name === '$acceptEncodingChanged') return (uri, encoding) => this.owner.handles(uri) || this.owner.depth
        ? this.emit({ kind: 'encoding', uri, encoding }) : target[name](uri, encoding);
      if (name === '$acceptModelModeChanged') return (uri, oldModeId, newModeId) => this.owner.handles(uri) || this.owner.depth
        ? this.emit({ kind: 'language', uri, oldModeId, newModeId }) : target[name](uri, oldModeId, newModeId);
      if (name === '$acceptModelSaved') return uri => {
        if (!this.owner.handles(uri)) return target[name](uri);
        const binding = this.owner.session.bindingForUri(uri);
        return this.emit({ kind: 'saved', uri, dirty: binding?.model.dirty ?? true, barrier: binding?.lastSaveBarrier ?? [] });
      };
      if (name === '$acceptModelWillSave') return (uri, ...args) => this.owner.handles(uri) ? Promise.resolve([]) : target[name](uri, ...args);
      const value = target[name];
      return typeof value === 'function' ? value.bind(target) : value;
    } });
  }
  editors(native) {
    this.nativeEditors = native;
    return new Proxy(native, { get: (target, name) => {
      if (name === '$acceptEditorsAndDocumentsDelta') return delta => {
        const canonical = this.owner.depth || (delta.addedDocuments ?? []).some(doc => this.owner.handles(doc.uri)) || (delta.removedDocuments ?? []).some(uri => this.owner.handles(uri));
        return canonical ? this.emit({ kind: 'lifecycle', delta }) : target[name](delta);
      };
      const value = target[name]; return typeof value === 'function' ? value.bind(target) : value;
    } });
  }
  emit(event) { this.pending.push(event); if (!this.owner.depth) this.flush(`local:${++this.sequence}`); }
  flush(id) {
    if (!this.pending.length) return;
    if (!this.native) throw new Error('Document publication host is not initialized');
    const events = this.pending.splice(0);
    const removed = new Set(events.filter(event => event.kind === 'lifecycle').flatMap(event => event.delta.removedDocuments ?? []).map(uri => JSON.stringify(uri)));
    // A renamed/closed mirror is replaced by its final lifecycle snapshot in this batch.
    const batch = { id, events: events.filter(event => event.kind === 'lifecycle' || !removed.has(JSON.stringify(event.uri))) };
    this.tail = this.tail.then(async () => {
      if (this.owner.session?.isVariant('plugin-per-file')) {
        for (const event of batch.events) {
          if (event.kind === 'change') await this.native.$acceptModelChanged(event.uri, event.change, event.dirty);
          else if (event.kind === 'dirty') await this.native.$acceptDirtyStateChanged(event.uri, event.dirty);
          else if (event.kind === 'encoding') await this.native.$acceptEncodingChanged(event.uri, event.encoding);
          else if (event.kind === 'language') await this.native.$acceptModelModeChanged(event.uri, event.oldModeId, event.newModeId);
          else if (event.kind === 'saved') await this.native.$acceptModelSaved(event.uri);
          else if (event.kind === 'lifecycle') await this.nativeEditors.$acceptEditorsAndDocumentsDelta(event.delta);
        }
      } else if (this.owner.session?.isVariant('saved-clean')) {
        let pending = [];
        for (const event of batch.events) {
          if (event.kind === 'saved') {
            if (pending.length) { await this.native.$acceptDocumentBatch({ id, events: pending }); pending = []; }
            await this.native.$acceptModelSaved(event.uri);
          } else pending.push(event);
        }
        if (pending.length) await this.native.$acceptDocumentBatch({ id, events: pending });
      } else await this.native.$acceptDocumentBatch(batch);
    }).catch(error => {
      this.owner.session?.fault(error, 'plugin-publication');
      throw error;
    });
    // The session records a persistent fault; prevent a detached promise warning.
    this.tail.catch(() => {});
  }
}
