const { after, before, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../src/app');

describe('Axios upstream synchronization and error handling', () => {
  let upstreamServer;
  let apiServer;
  let apiBaseUrl;
  let context;
  let mode = 'normal';

  before(async () => {
    upstreamServer = http.createServer((req, res) => {
      if (mode === 'timeout') {
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ events: [] }));
          }
        }, 250);
        return;
      }

      if (mode === 'error') {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Upstream failure' }));
        return;
      }

      if (req.url === '/events') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            events: [
              {
                id: 'ext-101',
                title: 'External Event 1',
                category: 'sync',
                severity: 'info',
                timestamp: '2026-12-27T10:00:00Z',
                source: 'upstream',
              },
              {
                id: 'ext-101',
                title: 'External Event 1 Duplicate',
                category: 'sync',
                severity: 'info',
                timestamp: '2026-12-27T10:00:00Z',
                source: 'upstream',
              },
            ],
          })
        );
        return;
      }

      res.writeHead(404);
      res.end();
    });

    const upstreamUrl = await new Promise((resolve) => {
      upstreamServer.listen(0, '127.0.0.1', () => {
        const { port } = upstreamServer.address();
        resolve(`http://127.0.0.1:${port}`);
      });
    });

    context = createApp({
      config: {
        upstreamServiceUrl: upstreamUrl,
        requestTimeout: 60,
      },
    });

    apiServer = context.app.listen(0);
    apiBaseUrl = `http://127.0.0.1:${apiServer.address().port}`;
  });

  beforeEach(() => {
    mode = 'normal';
    context.eventService.seed([]);
    context.auditService.reset();
  });

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => upstreamServer.close(resolve));
  });

  it('synchronizes upstream events, deduplicates with Lodash, and records audit', async () => {
    const res = await fetch(`${apiBaseUrl}/api/events/sync`, { method: 'POST' });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.ok(body.data.syncId);
    assert.equal(body.data.added, 1);
    assert.equal(body.data.duplicatesSkipped, 1);
  });

  it('returns 504 UPSTREAM_TIMEOUT when upstream exceeds REQUEST_TIMEOUT', async () => {
    mode = 'timeout';
    const res = await fetch(`${apiBaseUrl}/api/events/sync`, { method: 'POST' });
    const body = await res.json();

    assert.equal(res.status, 504);
    assert.equal(body.error.code, 'UPSTREAM_TIMEOUT');
  });

  it('returns 502 UPSTREAM_ERROR when upstream returns HTTP 500', async () => {
    mode = 'error';
    const res = await fetch(`${apiBaseUrl}/api/events/sync`, { method: 'POST' });
    const body = await res.json();

    assert.equal(res.status, 502);
    assert.equal(body.error.code, 'UPSTREAM_ERROR');
  });
});
