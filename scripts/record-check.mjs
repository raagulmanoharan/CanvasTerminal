#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boundedOutput, evidenceDirectory } from './lib/evidence-output.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = await evidenceDirectory(root);
const argv = process.argv.slice(2), separator = argv.indexOf('--');
const flags = separator < 0 ? argv : argv.slice(0, separator);
const command = separator < 0 ? [] : argv.slice(separator + 1);
const get = (name, fallback) => { const i = flags.indexOf(name); return i < 0 ? fallback : flags[i + 1]; };
const id = get('--id'), cardId = get('--card'), actor = get('--actor');
if (!/^[A-Za-z0-9_-]+$/.test(id ?? '') || !cardId || !actor || !command.length || !get('--check')) {
  console.error('Usage: record-check.mjs --id ID --card CARD --actor ROLE --check CHECK[,CHECK] [--kind integration] [--boundary local|live|mock] -- COMMAND [ARGS]');
  process.exit(2);
}
const git = args => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
const revision = git(['rev-parse','HEAD']);
if (revision.status !== 0) throw new Error('Evidence must be tied to a git revision.');
const before = git(['status','--porcelain','--untracked-files=all']).stdout;
const dirty = before.split('\n').filter(Boolean).filter(line => {
  const filename = line.slice(3);
  return filename !== 'delivery/board.json' && !filename.startsWith('delivery/evidence/');
});
const startedAt = new Date().toISOString();
const secrets = Object.entries(process.env).filter(([k,v]) => /SECRET|TOKEN|PASSWORD|API_KEY/.test(k) && v?.length >= 8).map(([,v]) => v);
const redact = value => secrets.reduce((result, secret) => result.split(secret).join('[REDACTED]'), value);
const capture = boundedOutput();
const child = spawn(command[0], command.slice(1), { cwd: root, env: process.env, shell: false, stdio: ['ignore','pipe','pipe'] });
child.stdout.on('data', data => capture.append(data)); child.stderr.on('data', data => capture.append(data));
const { code, signal } = await new Promise(resolve => {
  child.on('error', error => { capture.append('\n' + error.message); resolve({code:1,signal:null}); });
  child.on('close',(code,signal) => resolve({code:code ?? 1,signal}));
});
const afterCommit = git(['rev-parse','HEAD']).stdout.trim();
if (afterCommit !== revision.stdout.trim()) capture.append('\nERROR: checkout changed while verification was running.\n');
const after = git(['status','--porcelain','--untracked-files=all']).stdout;
const sourceChanged = after.split('\n').filter(Boolean).some(line => line.slice(3) !== 'delivery/board.json' && !line.slice(3).startsWith('delivery/evidence/'));
const { truncated } = capture;
const contents = redact(capture.text) + (truncated ? '\n[OUTPUT TRUNCATED]\n' : '');
const artifactPath = `delivery/evidence/${id}.txt`;
const record = {
  id, cardId, actor, kind: get('--kind','check'), commit:revision.stdout.trim(),
  checks:get('--check').split(','), command:redact(command.map(x=>JSON.stringify(x)).join(' ')),
  result:code === 0 && !signal && !truncated && afterCommit === revision.stdout.trim() ? 'passed':'failed',
  exitCode:code, signal, boundary:get('--boundary','local'),
  liveBoundaries:get('--live-boundaries','').split(',').filter(Boolean),
  environment:`${process.platform}/${process.arch}; Node ${process.version}`,
  sourceDirty:dirty.length > 0 || sourceChanged, sourceChanges:dirty,
  startedAt,finishedAt:new Date().toISOString(),truncated,
  artifacts:[{path:artifactPath,sha256:createHash('sha256').update(contents).digest('hex')}],
};
await evidenceDirectory(root);
await writeFile(path.join(outputDirectory,`${id}.txt`),contents,{flag:'wx'});
await writeFile(path.join(outputDirectory,`${id}.json`),JSON.stringify(record,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(record,null,2));
if (code !== 0 || record.sourceDirty || truncated || afterCommit !== revision.stdout.trim()) process.exitCode=1;
