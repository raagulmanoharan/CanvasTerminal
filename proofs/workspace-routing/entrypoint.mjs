import { cp, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const workspace = process.env.CANVAS_WORKSPACE;
if (!['a', 'b'].includes(workspace)) throw new Error('CANVAS_WORKSPACE must explicitly select a or b');
await cp('/opt/canvas/proof/fixture', '/workspace/repo', { recursive: true });
await mkdir('/workspace/repo/src', { recursive: true });
await mkdir('/workspace/repo/.proof', { recursive: true });
const member = workspace === 'a' ? 'alphaOnly' : 'betaOnly';
const marker = workspace === 'a' ? 'ALPHA' : 'BETA';
await writeFile('/workspace/repo/src/identity.ts', `${workspace === 'b' ? '// Different definition line in B\n' : ''}export const identity = { ${member}: '${marker}' as const };\nidentity.\n// edit ${marker}\n`);
await writeFile('/workspace/repo/workspace.json', JSON.stringify({ workspaceId: workspace, generation: 1, marker }));
const child = spawn('/opt/canvas/theia/node_modules/.bin/theia', ['start', '/workspace/repo', '--hostname=0.0.0.0', '--port=3001', '--plugins=local-dir:/opt/canvas/plugins'], { cwd: '/opt/canvas/theia', stdio: 'inherit' });
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal));
child.on('exit', code => process.exit(code ?? 1));
