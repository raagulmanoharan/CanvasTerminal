import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import { resolve } from 'node:path';
import { openWorkspace, command, scopedFetch } from '../../proofs/workspace-routing/browser.mjs';

const statePath = resolve(process.argv[2] || '.local/arch01-state.json');
const directory = resolve(process.argv[3] || `/tmp/canvas-arch01-check-${Date.now()}`);
const markerOnly = process.argv.includes('--marker-only');
const state = JSON.parse(await readFile(statePath, 'utf8'));
await mkdir(directory, { recursive: true });
const report = { scenario: 'ARCH-01', actor: 'I-author', independent: false, kind: markerOnly ? 'marker-oracle-only' : 'real-boundary-author-check', commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), sourceUncommitted: Boolean(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()), state, startedAt: new Date().toISOString(), assertions: [], observations: [], status: 'running' };
const views = {};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const sha = text => createHash('sha256').update(text).digest('hex');
const observe = value => report.observations.push({ time: new Date().toISOString(), ...value });
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 8 * 1024 * 1024 }).trim();
const backendFile = (workspace, path) => docker('exec', state.containers[workspace].name, 'node', '-e', 'process.stdout.write(require("node:fs").readFileSync(process.argv[1],"utf8"))', `/workspace/repo/${path}`);
const backendJson = (workspace, path) => JSON.parse(backendFile(workspace, path));
async function until(read, predicate, timeout = 20000) {
  const deadline = Date.now() + timeout; let value; let error;
  while (Date.now() < deadline) { try { value = await read(); if (predicate(value)) return value; } catch (caught) { error = caught; } await sleep(200); }
  throw new Error(`Observation deadline exceeded: ${error?.message || JSON.stringify(value)}`);
}
async function check(id, run) {
  const entry = { id, status: 'running', startedAt: new Date().toISOString() }; report.assertions.push(entry);
  try { entry.observed = await run(); entry.status = 'passed'; }
  catch (error) { entry.status = 'failed'; entry.error = error.message; throw error; }
  finally { entry.finishedAt = new Date().toISOString(); await writeFile(`${directory}/report.json`, JSON.stringify(report, null, 2)); }
}
function rawRequest(workspace, path, { cookie = '', method = 'GET', body, generation = 1, origin, upgrade = false } = {}) {
  return new Promise((resolve, reject) => {
    const host = `${workspace}-g${generation}.ide.localhost:${state.port}`;
    const request = http.request({ hostname: '127.0.0.1', port: state.port, path, method, headers: { Host: host, ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(upgrade ? { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': randomBytes(16).toString('base64') } : {}) } });
    request.on('upgrade', (response, socket) => { socket.destroy(); resolve({ status: response.statusCode }); });
    request.on('response', response => { let content = ''; response.on('data', chunk => content += chunk); response.on('end', () => { let parsed; try { parsed = JSON.parse(content); } catch { parsed = content; } resolve({ status: response.statusCode, body: parsed, cookies: response.headers['set-cookie'] }); }); });
    request.on('error', reject); request.setTimeout(10000, () => request.destroy(new Error('HTTP timeout'))); request.end(body);
  });
}
function assertPreview(value, workspace) {
  assert.equal(value.workspaceId, workspace, 'Preview returned another actual workspace');
  assert.equal(value.marker, workspace === 'a' ? 'ALPHA' : 'BETA');
  assert.equal(value.internalPort, 3000); assert.equal(value.cwd, '/workspace/repo');
}
async function liveLanguage(workspace) {
  const old = (() => { try { return backendJson(workspace, '.proof/language.json').observedAt; } catch { return null; } })();
  await command(views[workspace], 'Canvas Proof: Inspect Real TypeScript');
  const value = await until(() => backendJson(workspace, '.proof/language.json'), value => value.observedAt !== old);
  observe({ kind: 'language', workspace, value }); return value;
}
async function uiCompletion(workspace) {
  const view = views[workspace];
  await view.frame.locator('.monaco-editor').first().locator('.view-lines').click({ position: { x: 20, y: 10 } });
  await view.page.keyboard.press('Control+Home');
  for (let i = 0; i < (workspace === 'a' ? 1 : 2); i++) await view.page.keyboard.press('ArrowDown');
  await view.page.keyboard.press('End'); await view.page.keyboard.press('Control+Space');
  const expected = workspace === 'a' ? 'alphaOnly' : 'betaOnly';
  await view.frame.locator('.suggest-widget.visible').getByText(expected, { exact: true }).waitFor({ timeout: 20000 });
  const labels = await view.frame.locator('.suggest-widget.visible .monaco-list-row').allTextContents();
  await view.page.screenshot({ path: `${directory}/completion-${workspace}.png` });
  assert(!labels.some(label => label.includes(workspace === 'a' ? 'betaOnly' : 'alphaOnly')));
  await view.page.keyboard.press('Escape'); return labels;
}
try {
  if (markerOnly) {
    const cookies = {};
    for (const workspace of ['a', 'b']) {
      const principal = workspace === 'a' ? 'alice' : 'bob';
      const login = await rawRequest(workspace, '/__proof/session', { method: 'POST', body: JSON.stringify({ principal, password: `local-arch01-${principal}` }) });
      assert.equal(login.status, 200); cookies[workspace] = login.cookies[0].split(';')[0];
    }
    await rawRequest('b', '/__proof/focus', { cookie: cookies.b, method: 'POST' });
    await check('same-preview-oracle-under-focus-B', async () => {
      const result = await rawRequest('a', '/api/v1/workspaces/a/preview?generation=1', { cookie: cookies.a });
      observe({ kind: 'preview', declaredWorkspace: 'a', focusedWorkspace: 'b', result });
      assert.equal(result.status, 200); assertPreview(result.body, 'a'); return result.body;
    });
  } else {
    await check('isolated-real-backends', async () => {
      const values = {};
      for (const workspace of ['a', 'b']) {
        const value = JSON.parse(docker('inspect', state.containers[workspace].name))[0];
        assert(value.State.Running); assert.equal(value.Image, state.imageId); assert.equal(value.Config.User, 'node');
        assert.equal(value.Mounts.length, 0); assert(Object.values(value.NetworkSettings.Ports).every(port => port === null));
        values[workspace] = { id: value.Id, pid: value.State.Pid, image: value.Image, user: value.Config.User, ports: value.NetworkSettings.Ports };
      }
      assert.notEqual(values.a.id, values.b.id); return values;
    });
    for (const workspace of ['a', 'b']) await check(`authenticated-real-Theia-${workspace}`, async () => {
      views[workspace] = await openWorkspace(state, workspace, observe);
      const route = await scopedFetch(views[workspace], `/api/v1/workspaces/${workspace}/route?generation=1`);
      assert.equal(route.status, 200); assert.equal(route.body.workspaceId, workspace); return route.body;
    });
    for (const workspace of ['a', 'b']) await check(`real-language-and-editor-${workspace}`, async () => {
      let language = await liveLanguage(workspace);
      if (language.hovers.some(value => value.includes('(loading...)'))) { await sleep(1000); language = await liveLanguage(workspace); }
      assert.equal(language.extension.active, true); assert.equal(language.runtime.version, '5.9.3');
      assert.deepEqual(language.editorConfiguration, { wordBasedSuggestions: 'off', snippetSuggestions: 'none' });
      assert(language.hovers.join('').includes(workspace === 'a' ? 'ALPHA' : 'BETA'));
      assert.equal(language.definitions[0].range[0].line, workspace === 'a' ? 0 : 1);
      const completions = await uiCompletion(workspace);
      const other = workspace === 'a' ? 'b' : 'a'; const beforeOther = backendFile(other, 'src/identity.ts');
      const nonce = `author-${workspace}-${randomBytes(6).toString('hex')}`;
      await views[workspace].page.keyboard.press('Control+End'); await views[workspace].page.keyboard.type(`\n// ${nonce}\n`); await views[workspace].page.keyboard.press('Control+s');
      const after = await until(() => backendFile(workspace, 'src/identity.ts'), value => value.includes(nonce));
      assert.equal(backendFile(other, 'src/identity.ts'), beforeOther);
      await views[workspace].page.screenshot({ path: `${directory}/editor-${workspace}.png` });
      return { nonce, savedSha256: sha(after), otherSha256: sha(beforeOther), completions, language };
    });
    for (const workspace of ['a', 'b']) await check(`ordinary-foreground-process-${workspace}`, async () => {
      await command(views[workspace], 'Canvas Proof: Start Workspace Process');
      const process = await until(() => backendJson(workspace, '.proof/process.json'), value => value.heartbeat >= 1);
      assertPreview(process, workspace);
      const preview = await scopedFetch(views[workspace], `/api/v1/workspaces/${workspace}/preview?generation=1`);
      assert.equal(preview.status, 200); assertPreview(preview.body, workspace); return process;
    });
    const commandNonces = {};
    for (const workspace of ['a', 'b']) {
      commandNonces[workspace] = `command-${workspace}-${randomBytes(6).toString('hex')}`;
      await command(views[workspace], 'Canvas Proof: Run Workspace Command');
      const input = views[workspace].frame.locator('input:visible').first(); await input.fill(commandNonces[workspace]); await input.press('Enter');
    }
    await check('twenty-focus-changes-with-pending-real-commands', async () => {
      const changes = [];
      for (let i = 0; i < 20; i++) {
        const workspace = i % 2 ? 'a' : 'b'; await views[workspace].page.bringToFront();
        await scopedFetch(views[workspace], '/__proof/focus', { method: 'POST' });
        const pending = ['a', 'b'].map(async target => { const value = await scopedFetch(views[target], `/api/v1/workspaces/${target}/preview?generation=1`); assert.equal(value.status, 200); assertPreview(value.body, target); return value.body; });
        changes.push({ index: i, focused: workspace, at: new Date().toISOString(), previews: await Promise.all(pending) });
      }
      const commands = {};
      for (const workspace of ['a', 'b']) { commands[workspace] = await until(() => backendJson(workspace, '.proof/command.json'), value => value.nonce === commandNonces[workspace]); assert.equal(commands[workspace].workspaceId, workspace); assert.equal(commands[workspace].cwd, '/workspace/repo'); await uiCompletion(workspace); }
      return { changes, commands };
    });
    await check('HTTP-and-native-WebSocket-authorization', async () => {
      const results = [];
      for (const workspace of ['a', 'b']) {
        const cookie = (await views[workspace].context.cookies(state.origins[workspace].ide)).map(item => `${item.name}=${item.value}`).join('; ');
        const other = workspace === 'a' ? 'b' : 'a';
        const good = await rawRequest(workspace, '/socket.io/?EIO=4&transport=websocket', { cookie, origin: state.origins[workspace].ide, upgrade: true }); assert.equal(good.status, 101);
        for (const options of [{ path: `/api/v1/workspaces/${other}/preview?generation=1` }, { path: `/api/v1/workspaces/${other}/socket?generation=1&EIO=4&transport=websocket`, upgrade: true }, { path: `/api/v1/workspaces/${workspace}/route?generation=2` }, { path: `/api/v1/workspaces/${workspace}/route`, generation: 2 }, { path: `/api/v1/workspaces/${workspace}/socket?EIO=4&transport=websocket`, upgrade: true, origin: 'http://wrong.localhost' }]) {
          const value = await rawRequest(workspace, options.path, { cookie, ...options }); assert.equal(value.status, 403); results.push({ workspace, path: options.path, upgrade: Boolean(options.upgrade), status: value.status });
        }
      }
      const malformed = await rawRequest('a', '/__proof/session', { method: 'POST', body: 'null' }); assert.equal(malformed.status, 400);
      assert.equal((await rawRequest('a', '/__proof/health')).body.runId, state.runId); return results;
    });
    const beforeDeparture = Object.fromEntries(['a', 'b'].map(workspace => [workspace, backendJson(workspace, '.proof/process.json')]));
    await check('view-removal-and-all-browser-departure-survival', async () => {
      for (const workspace of ['a', 'b']) await views[workspace].page.getByRole('button', { name: 'Close view', exact: true }).click();
      assert.equal(await views.a.page.locator('iframe').count(), 0); assert.equal(await views.b.page.locator('iframe').count(), 0);
      for (const view of Object.values(views)) await view.browser.close();
      await sleep(12000);
      const after = {};
      for (const workspace of ['a', 'b']) {
        after[workspace] = backendJson(workspace, '.proof/process.json');
        assert.equal(after[workspace].pid, beforeDeparture[workspace].pid); assert.equal(after[workspace].startedAt, beforeDeparture[workspace].startedAt); assert(after[workspace].heartbeat >= beforeDeparture[workspace].heartbeat + 8);
        views[workspace] = await openWorkspace(state, workspace, observe);
        const preview = await scopedFetch(views[workspace], `/api/v1/workspaces/${workspace}/preview?generation=1`); assert.equal(preview.status, 200); assertPreview(preview.body, workspace); assert.equal(preview.body.pid, after[workspace].pid); assert.equal(preview.body.startedAt, after[workspace].startedAt);
        await views[workspace].page.screenshot({ path: `${directory}/reconnected-${workspace}.png` });
      }
      return { before: beforeDeparture, after, waitMilliseconds: 12000, frontendConnectionTimeoutMilliseconds: 3000 };
    });
    assert.equal(report.observations.filter(item => item.kind === 'pageerror').length, 0);
  }
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.error = error.stack; process.exitCode = 1;
  for (const [workspace, view] of Object.entries(views)) if (!view.page.isClosed()) await view.page.screenshot({ path: `${directory}/failure-${workspace}.png` }).catch(() => {});
} finally {
  for (const view of Object.values(views)) await view.browser.close().catch(() => {});
  report.finishedAt = new Date().toISOString();
  await writeFile(`${directory}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ status: report.status, assertions: report.assertions.map(({ id, status, error }) => ({ id, status, error })), directory }, null, 2));
}
