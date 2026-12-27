const express = require('express');
const { loadConfig } = require('./config/config');
const { createAuditService } = require('./services/auditService');
const { createEventService } = require('./services/eventService');
const { createSyncService } = require('./services/syncService');
const { createEventController } = require('./controllers/eventController');
const { createAuditController } = require('./controllers/auditController');
const { createEventRoutes } = require('./routes/eventRoutes');
const { createAuditRoutes } = require('./routes/auditRoutes');
const { errorHandler } = require('./middleware/errorHandler');

function createApp(options = {}) {
  const config = loadConfig(options.config);
  const auditService = createAuditService();
  const eventService = createEventService(auditService, options.initialEvents || []);
  const syncService = createSyncService(config, eventService, auditService);

  const eventController = createEventController(eventService, syncService);
  const auditController = createAuditController(auditService, eventService);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'event-management-audit-api',
      nodeEnv: config.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/events', createEventRoutes(eventController));
  app.use('/api/audit', createAuditRoutes(auditController));

  app.use((req, res) => {
    res.status(404).json({
      error: {
        status: 404,
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} not found`,
      },
    });
  });

  app.use(errorHandler);

  return {
    app,
    config,
    eventService,
    auditService,
    syncService,
  };
}

module.exports = {
  createApp,
};
