#!/usr/bin/env node
import { readFile, writeFile, open, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBoard, verifyArtifacts, transition, summarize } from './lib/delivery-policy.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const filename = path.join(root, 'delivery/board.json');
const [command = 'status', ...args] = process.argv.slice(2);
function option(name) { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; }
try {
  const board = JSON.parse(await readFile(filename, 'utf8'));
  if (command === 'status') console.log(JSON.stringify(summarize(board), null, 2));
  else if (command === 'validate') {
    const errors = [...validateBoard(board), ...await verifyArtifacts(board, root)];
    if (errors.length) throw new Error(errors.join('\n'));
    console.log(`Board valid: ${board.cards.length} cards, ${board.gates.length} gates. Evidence digests verified. This is delivery-policy validation, not product acceptance.`);
  } else if (command === 'transition') {
    const lockPath = filename + '.lock';
    const lock = await open(lockPath, 'wx').catch(() => { throw new Error('Board is locked; another writer may be active.'); });
    let temporary;
    try {
      const current = JSON.parse(await readFile(filename, 'utf8'));
      const next = transition(current, { id: args[0], to: args[1], actor: option('--actor'), expectedRevision: Number(option('--revision')), reason: option('--reason') });
      const errors = await verifyArtifacts(next, root);
      if (errors.length) throw new Error(errors.join('\n'));
      temporary = filename + `.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify(next, null, 2) + '\n', { flag: 'wx' });
      await rename(temporary, filename); temporary = undefined;
      console.log(`${args[0]} → ${args[1]}; board revision ${next.revision}`);
    } finally {
      if (temporary) await unlink(temporary).catch(() => {});
      await lock.close(); await unlink(lockPath);
    }
  } else throw new Error('Usage: board.mjs status|validate|transition ID STATE --actor L --revision N --reason TEXT');
} catch (error) { console.error(error.message); process.exitCode = 1; }
