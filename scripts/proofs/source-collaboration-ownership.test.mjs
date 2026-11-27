import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Exercise the actual CLI helpers without importing its top-level commands.
// Inventory/inspection fixtures are a component boundary, not Docker proof.
const source = await readFile(new URL('./source-collaboration.mjs', import.meta.url), 'utf8');
const ownedBody = source.slice(source.indexOf('function owned('), source.indexOf('function imageFor('));
const reconcileBody = source.slice(source.indexOf('async function reconcileOwnedResources('), source.indexOf('async function checkPort('));
const runId = 'arch02-aabbccddee';
const name = `${runId}-source`;
const labels = { 'org.canvas-ide.proof.run': runId, 'org.canvas-ide.proof': 'ARCH-02', 'org.canvas-ide.proof.role': 'source' };
const record = (id, actualName = name) => ({ Id: id, Name: `/${actualName}`, Config: { Labels: labels } });
function fixture(records, previous) {
  let writes = 0;
  const inspect = (kind, key) => {
    const actual = records.find(item => item.Id === key || item.Name === `/${key}`);
    assert.ok(actual, `Unknown fixture object: ${kind}/${key}`);
    return actual;
  };
  const docker = (kind, ...args) => kind !== 'container' ? '' : records.map(item => args.includes('{{.ID}}') ? item.Id : item.Name.slice(1)).join('\n');
  const owned = Function('inspect', 'labelKey', `${ownedBody}; return owned;`)(inspect, 'org.canvas-ide.proof.run');
  const reconcile = Function('docker', 'owned', 'writeState', `${reconcileBody}; return reconcileOwnedResources;`)(docker, owned, async () => { writes++; });
  const state = { runId, proof: 'ARCH-02', containers: previous ? { source: previous } : {}, networks: {}, volumes: {} };
  return { state, run: () => reconcile(state), writes: () => writes };
}

test('refuses a renamed recorded ID when another object occupies its fixed name', async () => {
  const f = fixture([record('old-id', `${runId}-renamed`), record('replacement-id')], { id: 'old-id', name });
  await assert.rejects(f.run(), /ownership mismatch/);
  assert.equal(f.writes(), 0);
});
test('refuses a renamed recorded ID even when the fixed name is absent', async () => {
  const f = fixture([record('old-id', `${runId}-renamed`)], { id: 'old-id', name });
  await assert.rejects(f.run(), /unexpected name/);
  assert.equal(f.writes(), 0);
});
test('recovers an exact owned fixed-name object after its state entry was lost', async () => {
  const f = fixture([record('actual-id')]);
  await f.run();
  assert.deepEqual(f.state.containers.source, { id: 'actual-id', name });
  assert.equal(f.writes(), 1);
});
test('accepts an unchanged exact name, ID and ownership tuple', async () => {
  const f = fixture([record('actual-id')], { id: 'actual-id', name });
  await f.run();
  assert.deepEqual(f.state.containers.source, { id: 'actual-id', name });
});
test('recognizes a removed object only when both fixed name and recorded ID are absent', async () => {
  const f = fixture([], { id: 'removed-id', name });
  await f.run();
  assert.match(f.state.containers.source.removedAt, /^\d{4}-/);
});
test('refuses replacement objects and foreign labels without persisting state', async () => {
  for (const change of ['id', 'run', 'role']) {
    const actual = record(change === 'id' ? 'new-id' : 'old-id');
    actual.Config = { Labels: { ...labels } };
    if (change === 'run') actual.Config.Labels['org.canvas-ide.proof.run'] = 'foreign';
    if (change === 'role') actual.Config.Labels['org.canvas-ide.proof.role'] = 'theia';
    const f = fixture([actual], change === 'id' ? { id: 'old-id', name } : undefined);
    await assert.rejects(f.run());
    assert.equal(f.writes(), 0);
  }
});
