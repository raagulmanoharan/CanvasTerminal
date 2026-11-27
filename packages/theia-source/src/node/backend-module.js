import { ContainerModule, decorate, injectable } from '@theia/core/shared/inversify';
import { BackendApplicationContribution } from '@theia/core/lib/node/backend-application';
import { FileSystemProvider } from '@theia/filesystem/lib/common/files';
import { DiskFileSystemProvider } from '@theia/filesystem/lib/node/disk-file-system-provider';
import { NodeFileUploadService } from '@theia/filesystem/lib/node/upload/node-file-upload-service';
import { canonicalPath } from '../common/positions.js';
import { SOURCE_PROOF_VARIANTS } from '../common/proof-variants.js';

const enabled = () => process.env.CANVAS_COLLABORATIVE_SOURCE === '1';
const deny = () => Object.assign(new Error('unsupported_writer: canonical source is read-only; use a supported source command'), { code: 'NoPermissions' });
export class SourceDiskProvider extends DiskFileSystemProvider {
  constructor(...args) { super(...args); this.sourceReadHandles = new Set(); }
  guard(...uris) { if (enabled() && uris.some(uri => canonicalPath(uri) !== undefined)) throw deny(); }
  writeFile(uri, ...args) { this.guard(uri); return super.writeFile(uri, ...args); }
  updateFile(uri, ...args) { this.guard(uri); return super.updateFile(uri, ...args); }
  rename(from, to, ...args) { this.guard(from, to); return super.rename(from, to, ...args); }
  copy(from, to, ...args) { this.guard(from, to); return super.copy(from, to, ...args); }
  mkdir(uri, ...args) { this.guard(uri); return super.mkdir(uri, ...args); }
  delete(uri, ...args) { this.guard(uri); return super.delete(uri, ...args); }
  async open(uri, options) {
    if (options.create) this.guard(uri);
    const handle = await super.open(uri, options);
    if (enabled() && canonicalPath(uri) !== undefined) this.sourceReadHandles.add(handle);
    return handle;
  }
  write(handle, ...args) { if (this.sourceReadHandles.has(handle)) throw deny(); return super.write(handle, ...args); }
  async close(handle) { try { return await super.close(handle); } finally { this.sourceReadHandles.delete(handle); } }
}
decorate(injectable(), SourceDiskProvider);

export class SourceUploadService extends NodeFileUploadService {
  async handleFileUpload(request, response) {
    if (enabled() && typeof request.body?.uri === 'string' && canonicalPath(request.body.uri) !== undefined) {
      response.status(422).json({ error: 'unsupported_writer', message: 'Canonical upload overwrite is unsupported' }); return;
    }
    return super.handleFileUpload(request, response);
  }
}
decorate(injectable(), SourceUploadService);

class SourceBackendConfig {
  configure(app) {
    const proofInstrumentation = enabled() && process.env.CANVAS_SOURCE_PROOF_INSTRUMENTATION === '1';
    const proofVariant = enabled() ? process.env.CANVAS_SOURCE_PROOF_VARIANT ?? 'none' : 'none';
    if (!SOURCE_PROOF_VARIANTS.includes(proofVariant) || (proofVariant !== 'none' && !proofInstrumentation)) throw new Error('Invalid or unarmed source proof variant');
    app.get('/__canvas-source/config', (_request, response) => response.set('Cache-Control', 'no-store').json({ enabled: enabled(), root: '/workspace/repo', proofInstrumentation, proofVariant }));
  }
}
decorate(injectable(), SourceBackendConfig);

export default new ContainerModule((bind, _unbind, _isBound, rebind) => {
  bind(SourceDiskProvider).toSelf();
  rebind(FileSystemProvider).toService(SourceDiskProvider);
  rebind(NodeFileUploadService).to(SourceUploadService).inSingletonScope();
  bind(SourceBackendConfig).toSelf().inSingletonScope();
  bind(BackendApplicationContribution).toService(SourceBackendConfig);
});
