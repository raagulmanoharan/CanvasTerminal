export const DEMO_RECORDS = Object.freeze([
  Object.freeze({ id: 'r1', name: 'Aster, Inc.', status: 'active', city: 'München' }),
  Object.freeze({ id: 'r2', name: 'Cedar "Works"', status: 'archived', city: 'São Paulo' }),
  Object.freeze({ id: 'r3', name: 'Line\nBreak', status: 'active', city: '東京 🐈' }),
  Object.freeze({ id: 'r4', name: '  spaced  ', status: 'active', city: 'Québec' }),
  Object.freeze({ id: 'r5', name: 'Plain', status: 'paused', city: '' })
]);

export function normalizeFilters(query = {}) {
  const status = query.status ?? '';
  const q = query.q ?? '';
  if (typeof status !== 'string' || !['', 'active', 'archived', 'paused'].includes(status)) {
    throw new RangeError('Unsupported status filter');
  }
  if (typeof q !== 'string') throw new TypeError('q must be a string');
  return { status, q: q.toLowerCase() };
}

export function selectRecords(records, query = {}) {
  const { status, q } = normalizeFilters(query);
  return (function* select() {
    for (const record of records) {
      if (status && record.status !== status) continue;
      if (q && !`${record.name}\n${record.city}`.toLowerCase().includes(q)) continue;
      yield record;
    }
  })();
}

export function listRecords(records, query = {}) {
  const limit = query.limit === undefined ? 2 : Number(query.limit);
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new RangeError('Invalid limit');
  if (!Number.isInteger(offset) || offset < 0) throw new RangeError('Invalid offset');
  const matches = [...selectRecords(records, query)];
  return { total: matches.length, items: matches.slice(offset, offset + limit) };
}
