import test from 'node:test';
import assert from 'node:assert/strict';
import { prototypeAsset } from '../../../scripts/serve-interaction-prototype.mjs';

test('local development server exposes only the static prototype allowlist',()=>{
  assert.deepEqual(prototypeAsset('/'),['index.html','text/html; charset=utf-8']);
  assert.ok(prototypeAsset('/app.js'));assert.ok(prototypeAsset('/app.css'));
  for(const path of ['/api/run','/api/source','/.env','/package.json','/../../../etc/passwd','/src/model.mjs']) assert.equal(prototypeAsset(path),null);
});
