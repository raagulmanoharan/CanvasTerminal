import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateHandler } from './oracle.mjs';

const candidate = process.argv[2];
if (!candidate) {
  process.stderr.write('Usage: node verifier/verify.mjs <candidate-entrypoint>\n');
  process.exitCode = 2;
} else {
  try {
    const candidatePath = resolve(candidate);
    const { handleRequest } = await import(pathToFileURL(candidatePath).href);
    const result = await evaluateHandler(handleRequest);
    process.stdout.write(JSON.stringify({ ...result, candidate: candidatePath, runtime: process.version }, null, 2) + '\n');
    process.exitCode = result.passed ? 0 : 1;
  } catch (error) {
    process.stdout.write(JSON.stringify({ schemaVersion: 1, fixtureId: 'csv-export-v1', scope: 'fixture_only', productScenariosVerified: [], passed: false, error: error.message }, null, 2) + '\n');
    process.exitCode = 2;
  }
}
