import { spawn } from 'node:child_process';

if (process.env.CANVAS_COLLABORATIVE_SOURCE !== '1') {
  await import('/opt/canvas/proof/entrypoint.mjs');
} else {
  // /workspace/repo is a preprojected read-only mount. Never seed, chmod or write it.
  const child = spawn(process.execPath, [
    '/opt/canvas/theia/lib/backend/main.js', '/workspace/repo',
    '--hostname=0.0.0.0', '--port=3001', '--plugins=local-dir:/opt/canvas/plugins',
  ], { stdio: 'inherit', env: process.env });
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal));
  child.on('error', error => { console.error(error.message); process.exitCode = 1; });
  child.on('exit', (code, signal) => { process.exitCode = signal ? 1 : code ?? 1; });
}
