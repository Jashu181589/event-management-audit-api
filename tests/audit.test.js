const { after, before, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config/config');

describe('Audit trail, Lodash summary, and dotenv config', () => {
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

  it('records audit entries for CRUD operations and returns Lodash-grouped summary', async () => {
    const createRes = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Audit Test Event',
        category: 'billing',
        severity: 'info',
        weight: 3,
        source: 'api',
      }),
    });
    const created = await createRes.json();

    await fetch(`${baseUrl}/api/events/${created.data.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weight: 5 }),
    });

    const auditRes = await fetch(`${baseUrl}/api/audit`);
    const auditBody = await auditRes.json();
    assert.equal(auditRes.status, 200);
    assert.equal(auditBody.count, 2);

    const summaryRes = await fetch(`${baseUrl}/api/audit/summary`);
    const summaryBody = await summaryRes.json();
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryBody.audit.totalAuditRecords, 2);
    assert.equal(summaryBody.audit.byAction.EVENT_CREATED.records, 1);
    assert.equal(summaryBody.events.totalWeight, 5);
    assert.equal(summaryBody.events.byCategory.billing, 1);
  });

  it('loads configuration from an env file using dotenv', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-dotenv-'));
    const envPath = path.join(tempDir, 'test.env');
    fs.writeFileSync(
      envPath,
      'PORT=4567\nNODE_ENV=testing\nREQUEST_TIMEOUT=1500\n',
      'utf8'
    );

    const prevPort = process.env.PORT;
    const prevEnv = process.env.NODE_ENV;
    const prevTimeout = process.env.REQUEST_TIMEOUT;

    try {
      const cfg = loadConfig({ envPath, override: true });
      assert.equal(cfg.port, 4567);
      assert.equal(cfg.nodeEnv, 'testing');
      assert.equal(cfg.requestTimeout, 1500);
    } finally {
      if (prevPort === undefined) delete process.env.PORT;
      else process.env.PORT = prevPort;
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevTimeout === undefined) delete process.env.REQUEST_TIMEOUT;
      else process.env.REQUEST_TIMEOUT = prevTimeout;
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
