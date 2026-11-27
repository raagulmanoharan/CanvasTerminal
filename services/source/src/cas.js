import * as fs from 'node:fs/promises';
import { constants } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { LIMITS, hash, sha256 } from '@canvas/source-runtime';
import { reject, noFault } from './errors.js';

export class Cas {
  constructor(directory, fault = noFault) { this.directory = directory; this.fault = fault; }
  async initialize() {
    await fs.mkdir(this.directory, { recursive:true, mode:0o700 });
    const stat = await fs.lstat(this.directory); if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Unsafe CAS directory');
    const handle = await fs.open(this.directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try { await handle.sync(); } finally { await handle.close(); }
  }
  async read(digest) {
    hash(digest); const file = await fs.open(join(this.directory, digest), constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await file.stat(); if (!stat.isFile() || stat.size > LIMITS.blobBytes) throw new Error('Invalid CAS object');
      const bytes = new Uint8Array(await file.readFile()); if (await sha256(bytes) !== digest) throw new Error('Corrupt CAS object'); return bytes;
    } finally { await file.close(); }
  }
  async put(bytes, expected) {
    if (!(bytes instanceof Uint8Array) || bytes.length > LIMITS.blobBytes) reject('invalid_source_update', 'Blob exceeds bounds');
    const digest = await sha256(bytes); if (expected !== undefined && hash(expected) !== digest) reject('invalid_source_update', 'Blob digest mismatch');
    const temporary = join(this.directory, `.tmp-${randomUUID()}`), destination = join(this.directory, digest);
    const handle = await fs.open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(bytes); await this.fault('cas.temp_written', {blob:digest,bytes:bytes.length});
      await handle.sync(); await this.fault('cas.file_synced', {blob:digest,bytes:bytes.length});
    } finally { await handle.close(); }
    try { await fs.link(temporary, destination); }
    catch (error) { if (error.code !== 'EEXIST') throw error; await this.read(digest); }
    await this.fault('cas.name_published', {blob:digest,bytes:bytes.length});
    await fs.unlink(temporary);
    const directory = await fs.open(this.directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try { await directory.sync(); } finally { await directory.close(); }
    await this.fault('cas.directory_synced', {blob:digest,bytes:bytes.length});
    return {blob:digest,bytes:bytes.length};
  }
}
