import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const target = resolve(process.argv[2]);
const { validateBoard, transition } = await import(pathToFileURL(join(target, 'scripts/lib/delivery-policy.mjs')));
const raw = readFileSync(join(target, 'delivery/board.json'), 'utf8');
const board = JSON.parse(raw);
assert.deepEqual(validateBoard(board), [], 'the actual canonical board remains policy-valid');
assert.equal(board.cards.length, 52, 'CID-005 adds a real canonical card');
assert.equal(new Set(board.cards.map(card => card.id)).size, 52, 'canonical IDs remain unique');
assert.equal(board.gates.length, 10);
assert.equal(board.metadata.releaseState, 'not_ready');
const contract = board.cards.find(card => card.id === 'CID-005');
const dependent = board.cards.find(card => card.id === 'ARCH-02');
assert.deepEqual(contract.dependsOn, ['CID-004']);
assert.deepEqual(dependent.dependsOn, ['ARCH-01', 'CID-005']);
assert.notEqual(contract.status, 'done', 'this frozen candidate has not yet been accepted');
assert.equal(dependent.status, 'backlog');
const candidate = structuredClone(board);
candidate.cards.find(card => card.id === 'ARCH-02').scope = ['temporary-verifier-assignment'];
assert.throws(() => transition(candidate, {
  id: 'ARCH-02', to: 'ready', actor: 'L', expectedRevision: candidate.revision,
  reason: 'Independent negative control; never written back',
}), /ARCH-02: prerequisite CID-005 is not verified\./);
assert.equal(readFileSync(join(target, 'delivery/board.json'), 'utf8'), raw, 'verification must not mutate the board');
process.stdout.write(JSON.stringify({ passed: true, cards: 52, gates: 10, uniqueCards: 52,
  regression: 'BUG-022', cid005Prerequisite: 'CID-004',
  arch02Prerequisites: dependent.dependsOn,
  prematureDependentAdvanceRejected: true, boardUnchanged: true,
  boundary: 'delivery-policy only; not source-service or product acceptance' }) + '\n');
