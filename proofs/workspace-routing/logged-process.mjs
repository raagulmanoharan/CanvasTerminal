import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';

export async function loggedProcess(file, args, options) {
  const log = createWriteStream(options.logPath);
  const child = spawn(file, args, { cwd: options.cwd, env: options.env });
  let spawnError;
  child.on('error', error => { spawnError = { code: error.code, message: error.message }; log.write(`${error.message}\n`); });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { if (options.echo) process.stdout.write(chunk); log.write(chunk); });
  const { code, signal } = await new Promise(resolve => child.on('close', (code, signal) => resolve({ code, signal })));
  await new Promise((resolve, reject) => { log.on('error', reject); log.end(resolve); });
  return { command: [file, ...args], exitCode: code === 0 && !signal && !spawnError ? 0 : (Number.isInteger(code) && code > 0 ? code : 1), rawExitCode: code, signal, spawnError, finishedAt: new Date().toISOString() };
}
