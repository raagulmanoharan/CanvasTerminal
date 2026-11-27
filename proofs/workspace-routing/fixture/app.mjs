import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
const identity = JSON.parse(await readFile(new URL('./workspace.json', import.meta.url), 'utf8'));
const startedAt = new Date().toISOString();
let heartbeat = 0;
const snapshot = () => ({ ...identity, pid: process.pid, startedAt, heartbeat, cwd: process.cwd(), internalPort: 3000 });
const server = http.createServer((request, response) => {
  response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(snapshot()));
});
server.listen(3000, '0.0.0.0', () => console.log('CANVAS_PROCESS', JSON.stringify(snapshot())));
setInterval(async () => {
  heartbeat += 1;
  await writeFile('/workspace/repo/.proof/process.json', JSON.stringify(snapshot()));
  console.log('HEARTBEAT', JSON.stringify(snapshot()));
}, 1000);
