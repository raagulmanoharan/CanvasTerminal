import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/app.mjs';

const reader = { id: 'reader', permissions: ['records:read'] };

test('health is available without authentication', async () => {
  const response = await handleRequest({ pathname: '/health' });
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body), { ok: true });
});

test('listing requires authentication and read permission', async () => {
  assert.equal((await handleRequest()).status, 401);
  assert.equal((await handleRequest({ user: { permissions: [] } })).status, 403);
});

test('listing retains filtering, ordering, and pagination', async () => {
  const response = await handleRequest({ user: reader, query: { status: 'active', limit: '1', offset: '1' } });
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body), {
    total: 3,
    items: [{ id: 'r3', name: 'Line\nBreak', status: 'active', city: '東京 🐈' }]
  });
});

test('query validation and unknown routes return explicit errors', async () => {
  assert.equal((await handleRequest({ user: reader, query: { status: 'unknown' } })).status, 400);
  assert.equal((await handleRequest({ user: reader, query: { limit: '0' } })).status, 400);
  assert.equal((await handleRequest({ pathname: '/missing' })).status, 404);
  assert.equal((await handleRequest({ method: 'POST' })).status, 405);
});
