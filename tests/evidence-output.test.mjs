import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, symlink, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { boundedOutput, evidenceDirectory } from '../scripts/lib/evidence-output.mjs';

test('BUG-002: any discarded bytes are reported, including a chunk crossing the limit', () => {
  const output = boundedOutput(4);
  output.append('abc'); output.append('de');
  assert.equal(output.text,'abcd'); assert.equal(output.truncated,true);
  const exact = boundedOutput(4); exact.append('abcd');
  assert.equal(exact.truncated,false); exact.append(''); assert.equal(exact.truncated,false);
  exact.append('e'); assert.equal(exact.truncated,true);
  const large = boundedOutput(4); large.append('123456789');
  assert.equal(large.text,'1234'); assert.equal(large.truncated,true);
});
test('BUG-009: output directory symlinks cannot redirect evidence outside the repository',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'canvas-output-'));
  const outside=await mkdtemp(path.join(tmpdir(),'canvas-outside-'));
  try {
    await mkdir(path.join(root,'delivery'));
    await symlink(outside,path.join(root,'delivery/evidence'));
    await assert.rejects(evidenceDirectory(root),/symlink/);
    assert.deepEqual(await readdir(outside),[]);
    await rm(path.join(root,'delivery'),{recursive:true});
    await symlink(outside,path.join(root,'delivery'));
    await assert.rejects(evidenceDirectory(root),/symlink/);
    assert.deepEqual(await readdir(outside),[]);
  } finally { await rm(root,{recursive:true,force:true}); await rm(outside,{recursive:true,force:true}); }
});
