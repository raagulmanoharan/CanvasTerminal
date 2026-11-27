import { handleRequest as baseline } from '../workspace/src/app.mjs';
import { DEMO_RECORDS, selectRecords } from '../workspace/src/records.mjs';

const columns = ['id', 'name', 'status', 'city'];
const encode = value => `"${String(value).replaceAll('"', '""')}"`;

export async function handleRequest(request = {}) {
  if ((request.method ?? 'GET') !== 'GET' || request.pathname !== '/records.csv') return baseline(request);
  if (!request.user) return { status: 401, headers: {}, body: '' };
  if (!request.user.permissions?.includes('records:export')) return { status: 403, headers: {}, body: '' };
  let selected;
  try {
    selected = selectRecords(request.records ?? DEMO_RECORDS, request.query ?? {});
  } catch {
    return { status: 400, headers: {}, body: '' };
  }
  return {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="records.csv"',
      'cache-control': 'no-store'
    },
    body: (async function* stream() {
      yield 'id,name,status,city\r\n';
      for (const record of selected) yield columns.map(column => encode(record[column])).join(',') + '\r\n';
    })()
  };
}
