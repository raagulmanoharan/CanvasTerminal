import { mkdir, realpath } from 'node:fs/promises';
import path from 'node:path';

export function boundedOutput(limit = 2 * 1024 * 1024) {
  let length = 0, truncated = false;
  const chunks = [];
  return {
    append(data) {
      const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data);
      const available = Math.max(0, limit - length);
      if (bytes.length > available) truncated = true;
      const kept = bytes.subarray(0, available);
      if (kept.length) chunks.push(kept);
      length += kept.length;
    },
    get text() { return Buffer.concat(chunks).toString('utf8'); },
    get truncated() { return truncated; },
  };
}

export async function evidenceDirectory(repositoryRoot) {
  const root = await realpath(repositoryRoot);
  const delivery = path.join(root, 'delivery');
  await mkdir(delivery, { recursive: true });
  if (await realpath(delivery) !== delivery) throw new Error('Evidence parent must not be a symlink.');
  const directory = path.join(delivery, 'evidence');
  await mkdir(directory, { recursive: true });
  if (await realpath(directory) !== directory) throw new Error('Evidence directory must not be a symlink.');
  return directory;
}
