import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {realpathSync} from 'node:fs';
import {Y,createSourceDoc} from '@canvas/source-runtime';
import * as DirectY from 'yjs';
import {Document} from '@hocuspocus/server';
test('packed consumer and Hocuspocus use one physical Yjs constructor',()=>{
  assert.equal(Y.Doc,DirectY.Doc);assert.ok(createSourceDoc() instanceof DirectY.Doc);assert.ok(Document.prototype instanceof Y.Doc);
  const require=createRequire(import.meta.url);
  const paths=['@canvas/source-runtime','@hocuspocus/server'].map(name=>realpathSync(createRequire(require.resolve(name)).resolve('yjs')));
  assert.equal(paths[0],paths[1]);
});
