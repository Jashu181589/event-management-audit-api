const { after, before, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

describe('Events CRUD, validation, sorting, and date-range filtering', () => {
  let server;
  let baseUrl;
  let context;

  before(async () => {
    context = createApp();
    server = context.app.listen(0);
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  beforeEach(() => {
    context.eventService.seed([]);
    context.auditService.reset();
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  async function reqJson(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const body = await res.json();
    return { status: res.status, body };
  }

  it('GET /health returns service health status', async () => {
    const { status, body } = await reqJson('/health');
    assert.equal(status, 200);
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'event-management-audit-api');
  });

  it('creates, retrieves, updates, and deletes events with unique UUIDs', async () => {
    const c1 = await reqJson('/api/events', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Deploy Started',
        category: 'deployment',
        severity: 'info',
        source: 'ci',
        timestamp: '2026-12-20T10:00:00Z',
      }),
    });
    const c2 = await reqJson('/api/events', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Deploy Finished',
        category: 'deployment',
        severity: 'info',
        source: 'ci',
        timestamp: '2026-12-20T09:00:00Z',
      }),
    });

    assert.equal(c1.status, 201);
    assert.equal(c2.status, 201);
    assert.notEqual(c1.body.data.id, c2.body.data.id);

    const list = await reqJson('/api/events');
    assert.equal(list.status, 200);
    assert.equal(list.body.count, 2);
    // Chronological sorting: 09:00 before 10:00
    assert.equal(list.body.data[0].title, 'Deploy Finished');

    const getOne = await reqJson(`/api/events/${c1.body.data.id}`);
    assert.equal(getOne.status, 200);
    assert.equal(getOne.body.data.title, 'Deploy Started');

    const updated = await reqJson(`/api/events/${c1.body.data.id}`, {
      method: 'PUT',
      body: JSON.stringify({ severity: 'warn' }),
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.severity, 'warn');

    const removed = await reqJson(`/api/events/${c1.body.data.id}`, { method: 'DELETE' });
    assert.equal(removed.status, 200);

    const missing = await reqJson(`/api/events/${c1.body.data.id}`);
    assert.equal(missing.status, 404);
  });

  it('rejects invalid event input and duplicate event IDs', async () => {
    const invalid = await reqJson('/api/events', {
      method: 'POST',
      body: JSON.stringify({ title: '', severity: 'unknown', timestamp: 'bad-date' }),
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, 'INVALID_EVENT');

    const fixedId = '550e8400-e29b-41d4-a716-446655440999';
    await reqJson('/api/events', {
      method: 'POST',
      body: JSON.stringify({
        id: fixedId,
        title: 'First',
        category: 'ops',
        severity: 'info',
        source: 'test',
      }),
    });
    const dup = await reqJson('/api/events', {
      method: 'POST',
      body: JSON.stringify({
        id: fixedId,
        title: 'Duplicate',
        category: 'ops',
        severity: 'info',
        source: 'test',
      }),
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'DUPLICATE_EVENT');
  });

  it('filters events by category and date range', async () => {
    await reqJson('/api/events', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Day 1 Event',
        category: 'security',
        severity: 'warn',
        source: 'auth',
        timestamp: '2026-12-10T12:00:00Z',
      }),
    });
    await reqJson('/api/events', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Day 2 Event',
        category: 'ops',
        severity: 'info',
        source: 'cron',
        timestamp: '2026-12-15T12:00:00Z',
      }),
    });

    const filtered = await reqJson('/api/events?category=security&from=2026-12-09&to=2026-12-11');
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.count, 1);
    assert.equal(filtered.body.data[0].title, 'Day 1 Event');
  });
});
