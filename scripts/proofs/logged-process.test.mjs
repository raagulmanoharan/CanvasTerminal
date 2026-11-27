import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loggedProcess } from '../../proofs/workspace-routing/logged-process.mjs';

test('a signal-terminated build tool cannot become success, and its output is flushed', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-arch01-signal-'));
  const logPath = join(directory, 'child.log');
  const result = await loggedProcess('/bin/sh', ['-c', 'printf "before termination\\n"; kill -TERM "$$"'], { logPath });
  assert.equal(result.signal, 'SIGTERM');
  assert.equal(result.rawExitCode, null);
  assert.notEqual(result.exitCode, 0);
  assert.match(await readFile(logPath, 'utf8'), /before termination/);
});

test('spawn failure is non-success and an ordinary success retains its exit code', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'canvas-arch01-exit-'));
  const failed = await loggedProcess('/definitely-not-a-canvas-proof-tool', [], { logPath: join(directory, 'missing.log') });
  assert.notEqual(failed.exitCode, 0);
  assert.equal(failed.spawnError.code, 'ENOENT');
  const passed = await loggedProcess('/bin/sh', ['-c', 'printf ok'], { logPath: join(directory, 'success.log') });
  assert.equal(passed.exitCode, 0);
  assert.equal(passed.signal, null);
  assert.equal(await readFile(join(directory, 'success.log'), 'utf8'), 'ok');
});
