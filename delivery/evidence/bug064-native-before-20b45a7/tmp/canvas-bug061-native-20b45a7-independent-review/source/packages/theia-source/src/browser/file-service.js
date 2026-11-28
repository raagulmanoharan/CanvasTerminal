import URI from '@theia/core/lib/common/uri';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { FileChangesEvent } from '@theia/filesystem/lib/common/files';
import { FileSystemFrontendContribution } from '@theia/filesystem/lib/browser/filesystem-frontend-contribution';
import { ResourceFileEdit } from '@theia/monaco-editor-core/esm/vs/editor/browser/services/bulkEditService.js';
import * as monaco from '@theia/monaco-editor-core';
import { SourceProtocolError } from '@canvas/source-runtime';
import { canonicalPath } from '../common/positions.js';

const unsupported = () => new SourceProtocolError('This canonical filesystem writer is unsupported', 'unsupported_writer');
export class SourceFileService extends FileService {
  canonical(uri) { return this.sourceSession?.enabled && canonicalPath(uri) !== undefined; }
  registerProvider(scheme, provider) {
    const wrapped = scheme !== 'file' ? provider : new Proxy(provider, { get: (target, key) => {
      if (key === 'onDidChangeFile') return (listener, thisArgs, disposables) => target.onDidChangeFile(changes => {
        const admitted = changes.filter(change => !this.canonical(change.resource));
        if (admitted.length) listener.call(thisArgs, admitted);
      }, undefined, disposables);
      const value = target[key]; return typeof value === 'function' ? value.bind(target) : value;
    } });
    return super.registerProvider(scheme, wrapped);
  }
  async resolve(uri, options = {}) {
    if (!this.canonical(uri)) return super.resolve(uri, options);
    await this.sourceSession.start();
    if (!this.sourceSession.enabled) return super.resolve(uri, options);
    const path = canonicalPath(uri), session = this.sourceSession;
    const file = session.fileForPath(path);
    const descendants = [...session.files.values()].filter(value => !path || value.path.startsWith(`${path}/`));
    if (!file && path && !descendants.length) throw Object.assign(new Error('Source file does not exist'), { code: 'FileNotFound' });
    const stat = { resource: uri, name: uri.path.base, isFile: Boolean(file), isDirectory: !file, isSymbolicLink: false, isReadonly: file?.encoding === 'binary', size: file?.bytes ?? 0, mtime: file?.version ?? session.sequence, ctime: 0, etag: file?.blob ?? String(session.sequence) };
    if (!file) {
      const names = new Set(descendants.map(value => value.path.slice(path ? path.length + 1 : 0).split('/')[0]));
      stat.children = await Promise.all([...names].map(name => this.resolve(uri.resolve(name), {})));
    }
    return stat;
  }
  async exists(uri) { if (!this.canonical(uri)) return super.exists(uri); try { await this.resolve(uri); return true; } catch { return false; } }
  async create(uri, value = '', options) {
    if (!this.canonical(uri)) return super.create(uri, value, options);
    if (typeof value !== 'string') throw unsupported();
    return this.createFile(uri, new TextEncoder().encode(value), options);
  }
  async createFile(uri, value = new Uint8Array(), options) {
    if (!this.canonical(uri)) return super.createFile(uri, value, options);
    const bytes = value instanceof Uint8Array ? value : value?.buffer instanceof Uint8Array ? value.buffer : undefined;
    if (!bytes || options?.overwrite) throw unsupported();
    await this.sourceSession.bulkAdapter.apply([new ResourceFileEdit(undefined, monaco.Uri.parse(uri.toString()), { contents: Promise.resolve(bytes) })]);
    return this.resolve(uri);
  }
  async move(from, to, options) {
    if (!this.canonical(from) && !this.canonical(to)) return super.move(from, to, options);
    if (!this.canonical(from) || !this.canonical(to) || options?.overwrite) throw unsupported();
    await this.sourceSession.bulkAdapter.apply([new ResourceFileEdit(monaco.Uri.parse(from.toString()), monaco.Uri.parse(to.toString()))]);
    return this.resolve(to);
  }
  async delete(uri, options) {
    if (!this.canonical(uri)) return super.delete(uri, options);
    if (!this.sourceSession.fileForUri(uri)) throw unsupported();
    await this.sourceSession.bulkAdapter.apply([new ResourceFileEdit(monaco.Uri.parse(uri.toString()), undefined)]);
  }
  copy(from, to, options) { if (this.canonical(from) || this.canonical(to)) throw unsupported(); return super.copy(from, to, options); }
  createFolder(uri, options) { if (this.canonical(uri)) throw unsupported(); return super.createFolder(uri, options); }
  write(uri, ...args) { if (this.canonical(uri)) throw unsupported(); return super.write(uri, ...args); }
  writeFile(uri, ...args) { if (this.canonical(uri)) throw unsupported(); return super.writeFile(uri, ...args); }
  publish(before, after) {
    const changes = [], operations = [];
    for (const [id, file] of before) {
      const next = after.get(id);
      if (!next || next.path !== file.path) changes.push({ resource: URI.fromFilePath(`/workspace/repo/${file.path}`), type: 2 });
      else if (next.version !== file.version) changes.push({ resource: URI.fromFilePath(`/workspace/repo/${file.path}`), type: 0 });
      // Pinned native FileOperation const enum: CREATE=0, DELETE=1, MOVE=2.
      if (!next) operations.push({ operation: 1, target: URI.fromFilePath(`/workspace/repo/${file.path}`) });
      else if (next.path !== file.path) operations.push({ operation: 2, source: URI.fromFilePath(`/workspace/repo/${file.path}`), target: URI.fromFilePath(`/workspace/repo/${next.path}`) });
    }
    for (const [id, file] of after) {
      if (!before.has(id) || before.get(id).path !== file.path) changes.push({ resource: URI.fromFilePath(`/workspace/repo/${file.path}`), type: 1 });
      if (!before.has(id)) operations.push({ operation: 0, target: URI.fromFilePath(`/workspace/repo/${file.path}`) });
    }
    if (changes.length) this.sourceSession.publication.afterSettled(async () => {
      this.onDidFilesChangeEmitter.fire(new FileChangesEvent(changes));
      // Use the existing native emitter consumed by MainFileSystemEventService.
      // No arbitrary pre-save/file-operation participant can mutate canonical source.
      for (const operation of operations) await this.onDidRunUserOperationEmitter.fire({ correlationId: this.correlationIds++, ...operation });
    });
  }
}

/** Navigator sees logical changes; stock editor snapshot/revert machinery does not. */
export class SourceFilesystemContribution extends FileSystemFrontendContribution {
  updateWidgets(event) {
    const changes = event.changes.filter(change => !this.sourceSession?.enabled || canonicalPath(change.resource) === undefined);
    if (changes.length) return super.updateWidgets(new FileChangesEvent(changes));
  }
}
