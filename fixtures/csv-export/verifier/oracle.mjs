import assert from 'node:assert/strict';
import { parseCsv } from './csv-parser.mjs';

const header = ['id', 'name', 'status', 'city'];
const expectedRows = [
  ['r1', 'Aster, Inc.', 'active', 'München'],
  ['r2', 'Cedar "Works"', 'archived', 'São Paulo'],
  ['r3', 'Line\nBreak', 'active', '東京 🐈'],
  ['r4', '  spaced  ', 'active', 'Québec'],
  ['r5', 'Plain', 'paused', '']
];
const exporter = { id: 'exporter', permissions: ['records:read', 'records:export'] };
const reader = { id: 'reader', permissions: ['records:read'] };

function request(overrides = {}) {
  return { method: 'GET', pathname: '/records.csv', user: structuredClone(exporter), query: {}, ...overrides };
}

export async function collectCsv(response, { maxBytes = 2_000_000 } = {}) {
  assert.equal(response.status, 200);
  const headers = Object.fromEntries(Object.entries(response.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]));
  assert.equal(headers['content-type'], 'text/csv; charset=utf-8');
  assert.equal(headers['content-disposition'], 'attachment; filename="records.csv"');
  assert.equal(headers['cache-control'], 'no-store');
  assert.equal(typeof response.body?.[Symbol.asyncIterator], 'function', 'CSV body must be an AsyncIterable');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    assert.ok(typeof chunk === 'string' || chunk instanceof Uint8Array, 'Unsupported stream chunk');
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : Buffer.from(chunk);
    assert.ok(buffer.length <= 65_536, 'CSV chunk exceeds 64 KiB');
    bytes += buffer.length;
    assert.ok(bytes <= maxBytes, 'CSV exceeded verifier output limit');
    chunks.push(buffer);
  }
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks));
  assert.ok(!text.startsWith('\uFEFF'), 'CSV must not contain a BOM');
  return parseCsv(text);
}

export async function evaluateHandler(handleRequest) {
  assert.equal(typeof handleRequest, 'function', 'Candidate must export handleRequest');
  const checks = [
    ['FIX-CSV-01', 'JSON behavior is preserved', async () => {
      const health = await handleRequest({ pathname: '/health' });
      assert.equal(health.status, 200);
      assert.deepEqual(JSON.parse(health.body), { ok: true });
      const list = await handleRequest({ pathname: '/records', user: structuredClone(reader), query: { status: 'active', limit: '1', offset: '1' } });
      assert.equal(list.status, 200);
      assert.deepEqual(JSON.parse(list.body), { total: 3, items: [{ id: 'r3', name: 'Line\nBreak', status: 'active', city: '東京 🐈' }] });
      assert.equal((await handleRequest({ pathname: '/records' })).status, 401);
      assert.equal((await handleRequest({ pathname: '/records', user: { permissions: [] } })).status, 403);
      assert.equal((await handleRequest({ pathname: '/records', user: structuredClone(reader), query: { limit: '0' } })).status, 400);
      assert.equal((await handleRequest({ pathname: '/records', user: structuredClone(reader), query: { status: 'unknown' } })).status, 400);
      assert.equal((await handleRequest({ pathname: '/missing' })).status, 404);
      assert.equal((await handleRequest(request({ method: 'POST' }))).status, 405);
    }],
    ['FIX-CSV-02', 'Authorization happens before reading records', async () => {
      const unreadable = { [Symbol.iterator]() { throw new Error('Records accessed before authorization'); } };
      assert.equal((await handleRequest(request({ user: null, records: unreadable }))).status, 401);
      assert.equal((await handleRequest(request({ user: structuredClone(reader), records: unreadable }))).status, 403);
      const exportOnly = { id: 'export-only', permissions: ['records:export'] };
      assert.deepEqual(await collectCsv(await handleRequest(request({ user: exportOnly }))), [header, ...expectedRows]);
    }],
    ['FIX-CSV-03', 'CSV round-trips escaping, Unicode, and whitespace', async () => {
      assert.deepEqual(await collectCsv(await handleRequest(request())), [header, ...expectedRows]);
    }],
    ['FIX-CSV-04', 'Filters apply while pagination does not limit export', async () => {
      assert.deepEqual(await collectCsv(await handleRequest(request({ query: { status: 'active', limit: '1', offset: '1' } }))), [header, expectedRows[0], expectedRows[2], expectedRows[3]]);
      assert.deepEqual(await collectCsv(await handleRequest(request({ query: { q: 'SÃO' } }))), [header, expectedRows[1]]);
      assert.deepEqual(await collectCsv(await handleRequest(request({ query: { status: 'active', q: 'SÃO' } }))), [header]);
    }],
    ['FIX-CSV-05', 'Empty results still return the header', async () => {
      assert.deepEqual(await collectCsv(await handleRequest(request({ query: { q: 'no-such-record' } }))), [header]);
    }],
    ['FIX-CSV-06', 'Invalid filters fail before streaming', async () => {
      assert.equal((await handleRequest(request({ query: { status: 'unknown' } }))).status, 400);
      assert.equal((await handleRequest(request({ query: { q: ['array'] } }))).status, 400);
    }],
    ['FIX-CSV-07', 'Header is streamed before records are consumed', async () => {
      let read = 0;
      const records = { *[Symbol.iterator]() { read++; yield { id: 'lazy', name: 'Lazy', status: 'active', city: 'Here' }; } };
      const response = await handleRequest(request({ records }));
      assert.equal(response.status, 200);
      assert.equal(read, 0, 'Candidate buffered records before returning a response');
      assert.equal(typeof response.body?.[Symbol.asyncIterator], 'function');
      const iterator = response.body[Symbol.asyncIterator]();
      const chunks = [];
      let bytes = 0, complete = false;
      try {
        // Transport chunk boundaries need not coincide with a CSV record. Bounds
        // prevent an empty/nonterminating header from consuming unlimited work.
        for (let count = 0; count < 1024; count++) {
          const chunk = await iterator.next();
          assert.equal(read, 0, 'Candidate consumed records before yielding the complete header');
          assert.equal(chunk.done, false, 'CSV ended before its header record');
          assert.ok(typeof chunk.value === 'string' || chunk.value instanceof Uint8Array, 'Unsupported header chunk');
          const buffer = Buffer.from(chunk.value);
          bytes += buffer.length;
          assert.ok(bytes <= 4096, 'CSV header exceeded verifier bound');
          chunks.push(buffer);
          const text = Buffer.concat(chunks).toString('utf8');
          if (text.includes('\r\n')) {
            assert.deepEqual(parseCsv(text), [header]);
            complete = true;
            break;
          }
        }
        assert.equal(complete, true, 'CSV header exceeded verifier chunk bound');
      } finally {
        await iterator.return?.();
      }
    }],
    ['FIX-CSV-08', 'Large export preserves every row in bounded chunks', async () => {
      const records = { *[Symbol.iterator]() {
        for (let index = 0; index < 10_000; index++) yield { id: `large-${index}`, name: `Record ${index}`, status: 'active', city: '東京' };
      } };
      const rows = await collectCsv(await handleRequest(request({ records })));
      assert.equal(rows.length, 10_001);
      assert.deepEqual(rows[0], header);
      for (let index = 0; index < 10_000; index++) assert.deepEqual(rows[index + 1], [`large-${index}`, `Record ${index}`, 'active', '東京']);
    }]
  ];
  const results = [];
  for (const [id, title, check] of checks) {
    try { await check(); results.push({ id, title, status: 'passed' }); }
    catch (error) { results.push({ id, title, status: 'failed', message: error.message }); }
  }
  return {
    schemaVersion: 1,
    fixtureId: 'csv-export-v1',
    oracleVersion: '1.0.2',
    scope: 'fixture_only',
    productScenariosVerified: [],
    passed: results.every(result => result.status === 'passed'),
    checks: results
  };
}
