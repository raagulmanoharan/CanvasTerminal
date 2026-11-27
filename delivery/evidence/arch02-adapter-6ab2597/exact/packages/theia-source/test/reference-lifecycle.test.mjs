import test from 'node:test';
import assert from 'node:assert/strict';
import { ReferenceCollection } from '@theia/core/lib/common/reference.js';

test('source-scoped disposed reference cannot remove a later model at reused URI', async () => {
  const collection = new ReferenceCollection(() => ({ canvasSourceReferenceSafety: true, dispose() {} }));
  const first = await collection.acquire('file:///workspace/repo/a.ts'); const old = first.object;
  first.dispose();
  const second = await collection.acquire('file:///workspace/repo/a.ts');
  old.dispose();
  assert.equal(collection.get('file:///workspace/repo/a.ts'), second.object);
  second.dispose(); collection.dispose();
});

test('same reused-key oracle detects stock reference disposal behavior', async () => {
  const collection = new ReferenceCollection(() => ({ dispose() {} }));
  const first = await collection.acquire('file:///workspace/repo/a.ts'); const old = first.object;
  first.dispose(); const second = await collection.acquire('file:///workspace/repo/a.ts');
  old.dispose(); assert.equal(collection.get('file:///workspace/repo/a.ts'), undefined);
  second.dispose(); collection.dispose();
});
