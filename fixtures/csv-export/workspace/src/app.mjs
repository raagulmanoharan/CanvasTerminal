import { DEMO_RECORDS, listRecords } from './records.mjs';

function json(status, value) {
  return { status, headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(value) };
}

// An intentionally small transport-neutral task fixture, not production authentication.
export async function handleRequest({ method = 'GET', pathname = '/records', query = {}, user = null, records = DEMO_RECORDS } = {}) {
  if (method !== 'GET') return json(405, { error: 'Method not allowed' });
  if (pathname === '/health') return json(200, { ok: true });
  if (pathname === '/records') {
    if (!user) return json(401, { error: 'Authentication required' });
    if (!user.permissions?.includes('records:read')) return json(403, { error: 'Read permission required' });
    try {
      return json(200, listRecords(records, query));
    } catch (error) {
      return json(400, { error: error.message });
    }
  }
  return json(404, { error: 'Not found' });
}
