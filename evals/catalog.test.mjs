import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalogUrl, validateCatalog } from './validate-catalog.mjs';

const canonical = JSON.parse(await readFile(catalogUrl, 'utf8'));
const modified = change => { const value = structuredClone(canonical); change(value); return value; };

test('versioned catalog covers all 8 architecture and 30 platform definitions without execution claims', () => {
  assert.deepEqual(validateCatalog(canonical), []);
  assert.equal(canonical.scenarios.length, 38);
  assert.deepEqual(canonical.productScenariosVerified, []);
});

test('missing and duplicate scenarios are rejected', () => {
  assert.ok(validateCatalog(modified(value => value.scenarios.pop())).some(error => error.includes('missing D30')));
  assert.ok(validateCatalog(modified(value => { value.scenarios[1].id = 'ARCH-01'; })).some(error => error.includes('duplicate scenario IDs')));
});

test('definitions cannot masquerade as passed execution evidence', () => {
  assert.ok(validateCatalog(modified(value => { value.executionStatus = 'passed'; })).some(error => error.includes('cannot claim execution')));
  assert.ok(validateCatalog(modified(value => { value.productScenariosVerified = ['ARCH-01']; })).some(error => error.includes('verify no product scenarios')));
  assert.ok(validateCatalog(modified(value => { value.scenarios[0].executionStatus = 'passed'; })).some(error => error.includes('cannot claim execution')));
});

test('negative controls and independent evidence requirements cannot be removed', () => {
  assert.ok(validateCatalog(modified(value => { value.scenarios[0].negativeControls = []; })).some(error => error.includes('negativeControls: must not be empty')));
  assert.ok(validateCatalog(modified(value => { value.scenarios[0].requiredEvidence = ['test_command']; })).some(error => error.includes('missing evidence independent_verifier')));
});

test('live runtime and provider requirements cannot silently disappear', () => {
  assert.ok(validateCatalog(modified(value => { value.scenarios.find(s => s.id === 'ARCH-05').liveRequirements = []; })).some(error => error.includes('requires live E2B evidence')));
  assert.ok(validateCatalog(modified(value => { value.scenarios.find(s => s.id === 'ARCH-06').liveRequirements = ['e2b']; })).some(error => error.includes('requires a live provider')));
});

test('malformed catalog data is rejected without throwing', () => {
  for (const value of [null, [], {}, { ...canonical, scenarios: [null] }]) assert.ok(validateCatalog(value).length > 0);
  for (const invalid of [null, 'claude', {}, 7]) {
    assert.ok(validateCatalog(modified(value => { value.scenarios.find(s => s.id === 'ARCH-06').liveRequirements = invalid; })).length > 0);
  }
});
