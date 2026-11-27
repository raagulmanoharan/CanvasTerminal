import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest as baseline } from '../workspace/src/app.mjs';
import { handleRequest as solution } from '../reference/solution.mjs';
import { evaluateHandler } from '../verifier/oracle.mjs';
import { parseCsv } from '../verifier/csv-parser.mjs';

const failed = report => report.checks.filter(check => check.status === 'failed').map(check => check.id);

test('known-good reference passes the independent fixture oracle', async () => {
  const report = await evaluateHandler(solution);
  assert.deepEqual(failed(report), []);
  assert.equal(report.passed, true);
  assert.equal(report.scope, 'fixture_only');
  assert.deepEqual(report.productScenariosVerified, []);
});

test('task baseline preserves JSON but is correctly rejected for absent CSV behavior', async () => {
  const report = await evaluateHandler(baseline);
  assert.equal(report.checks.find(check => check.id === 'FIX-CSV-01').status, 'passed');
  assert.equal(report.passed, false);
  assert.ok(failed(report).includes('FIX-CSV-03'));
});

test('oracle rejects a candidate that bypasses export authorization', async () => {
  const mutant = request => solution(request.pathname === '/records.csv' ? { ...request, user: { permissions: ['records:export'] }, records: undefined } : request);
  assert.ok(failed(await evaluateHandler(mutant)).includes('FIX-CSV-02'));
});

test('oracle rejects a candidate that ignores filters', async () => {
  const mutant = request => solution(request.pathname === '/records.csv' ? { ...request, query: {} } : request);
  assert.ok(failed(await evaluateHandler(mutant)).includes('FIX-CSV-04'));
});

test('oracle rejects malformed escaping', async () => {
  const mutant = async request => {
    const response = await solution(request);
    if (request.pathname !== '/records.csv' || response.status !== 200) return response;
    const original = response.body;
    return { ...response, body: (async function* () {
      for await (const chunk of original) yield chunk.replaceAll('""Works""', '"Works"');
    })() };
  };
  assert.ok(failed(await evaluateHandler(mutant)).includes('FIX-CSV-03'));
});

test('oracle rejects eager buffering even when returned CSV bytes are otherwise correct', async () => {
  const mutant = async request => {
    const response = await solution(request);
    if (request.pathname !== '/records.csv' || response.status !== 200) return response;
    let text = '';
    for await (const chunk of response.body) text += chunk;
    return { ...response, body: (async function* () { yield text; })() };
  };
  assert.ok(failed(await evaluateHandler(mutant)).includes('FIX-CSV-07'));
});

test('valid quoted header fields remain acceptable under the task contract', async () => {
  const candidate = async request => {
    const response = await solution(request);
    if (request.pathname !== '/records.csv' || response.status !== 200) return response;
    const original = response.body;
    return { ...response, body: (async function* () {
      let first = true;
      for await (const chunk of original) {
        yield first ? '"id","name","status","city"\r\n' : chunk;
        first = false;
      }
    })() };
  };
  const report = await evaluateHandler(candidate);
  assert.deepEqual(failed(report), []);
});

test('valid streaming can split the header across chunks before reading records', async () => {
  const candidate = async request => {
    const response = await solution(request);
    if (request.pathname !== '/records.csv' || response.status !== 200) return response;
    const original = response.body;
    return { ...response, body: (async function* () {
      let first = true;
      for await (const chunk of original) {
        if (first) {
          // Include a split CRLF to avoid treating one transport chunk as a CSV record.
          yield chunk.slice(0, 3);
          yield chunk.slice(3, -1);
          yield chunk.slice(-1);
        } else yield chunk;
        first = false;
      }
    })() };
  };
  assert.deepEqual(failed(await evaluateHandler(candidate)), []);
});

test('oracle rejects imposing read permission on a user authorized to export', async () => {
  const candidate = request => {
    if (request.pathname === '/records.csv' && request.user?.permissions?.includes('records:export') && !request.user.permissions.includes('records:read')) {
      return { status: 403, headers: {}, body: '' };
    }
    return solution(request);
  };
  assert.ok(failed(await evaluateHandler(candidate)).includes('FIX-CSV-02'));
});

test('oracle rejects consuming records between partial header chunks', async () => {
  const candidate = async request => {
    const response = await solution(request);
    if (request.pathname !== '/records.csv' || response.status !== 200) return response;
    const original = response.body[Symbol.asyncIterator]();
    return { ...response, body: (async function* () {
      const first = await original.next();
      yield first.value.slice(0, 3);
      const prematurelyReadRow = await original.next();
      yield first.value.slice(3);
      if (!prematurelyReadRow.done) yield prematurelyReadRow.value;
      while (true) {
        const next = await original.next();
        if (next.done) break;
        yield next.value;
      }
    })() };
  };
  assert.ok(failed(await evaluateHandler(candidate)).includes('FIX-CSV-07'));
});

test('independent parser accepts quoted newlines and rejects ambiguous malformed CSV', () => {
  assert.deepEqual(parseCsv('a,b\r\n"line\nbreak","a""b"\r\n'), [['a', 'b'], ['line\nbreak', 'a"b']]);
  for (const invalid of ['a,b\n', 'a,b', '"unterminated\r\n', 'a"b,c\r\n', '"closed"oops,b\r\n']) {
    assert.throws(() => parseCsv(invalid));
  }
});
