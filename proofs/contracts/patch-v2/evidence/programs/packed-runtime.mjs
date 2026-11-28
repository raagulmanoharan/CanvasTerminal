// The private package exports types only. Runtime loading must remain unavailable.
import assert from 'node:assert/strict';
for (const entry of ['index.js', 'source-v2.js', 'patch-v2.js']) {
  await assert.rejects(import(`@canvas/contracts/${entry}`), {
    code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
  });
  console.log(`${entry}: runtime import correctly unavailable`);
}
