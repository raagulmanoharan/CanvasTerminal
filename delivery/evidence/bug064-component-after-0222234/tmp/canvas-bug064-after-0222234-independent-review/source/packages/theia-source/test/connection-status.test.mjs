// Actual source session/publication classes; controlled empty replay responses.
// This checks state notifications, not a real browser network or visible badge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SourceWorkspaceSession } from '../src/browser/session.js';
import { SourcePublication } from '../src/browser/publication.js';
const scope = { tenantId: 'tenant', roomId: 'room', workspaceId: 'workspace' };
function fixture() {
  const session = new SourceWorkspaceSession(new SourcePublication());
  session.initialized = true; session.online = true;
  session.context = { userId: 'alice', scope, role: 'owner', membershipVersion: 1 };
  session.base = '/fixture'; session.revision = { id: 'r0', scope, sequence: 0, writerEpoch: 1 }; session.observeRevision(session.revision);
  const seen = [], requests = [], original = JSON.stringify(session.revision);
  session.onChange(status => seen.push(status));
  const page = { schemaVersion: 2, scope, afterSequence: 0, throughSequence: 0, headRevision: session.revision, commits: [] };
  session.request = async path => { requests.push(path); return path === '/__source-proof/session' ? session.context : page; };
  session.transportFailure(new TypeError('Controlled offline transport'));
  assert.equal(seen.at(-1).online, false);
  return { session, seen, requests, original, page };
}
for (const route of ['replay-only', 'authenticate-then-replay']) {
  test(`no-new-commit recovery notifies observers through ${route}`, async () => {
    const f = fixture();
    try {
      if (route === 'authenticate-then-replay') await f.session.authenticate();
      await f.session.reconcile();
      assert.equal(f.session.online, true); assert.equal(f.seen.at(-1).online, true);
      assert.equal(JSON.stringify(f.session.revision), f.original); assert.equal(f.session.pending.length, 0);
      assert.deepEqual(f.seen.map(status => status.online), [false, true]);
      const notifications = f.seen.length;
      await f.session.authenticate(); await f.session.reconcile(); await f.session.reconcile();
      assert.equal(f.seen.length, notifications, 'stable polling does not repeat a connectivity transition');
    } finally { f.session.dispose(); }
  });
}
test('failed authentication and invalid replay cannot announce recovery', async () => {
  const f = fixture();
  try {
    f.session.request = async () => { throw new TypeError('Still offline'); };
    await assert.rejects(f.session.authenticate(), /Still offline/);
    assert.equal(f.session.online, false); assert.equal(f.seen.at(-1).online, false);
    f.session.request = async () => ({ ...f.page, scope: { ...scope, workspaceId: 'wrong-workspace' } });
    await assert.rejects(f.session.reconcile(), /cursor mismatch/);
    assert.equal(f.session.online, false); assert.equal(f.seen.at(-1).online, false);
    assert.equal(JSON.stringify(f.session.revision), f.original); assert.equal(f.session.pending.length, 0);
  } finally { f.session.dispose(); }
});
