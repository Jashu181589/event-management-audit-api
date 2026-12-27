const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const { loggers } = require('../utils/logger');
const { createHttpError } = require('./eventService');

function createSyncService(config, eventService, auditService) {
  const httpClient = axios.create({
    baseURL: config.upstreamServiceUrl,
    timeout: config.requestTimeout,
    headers: {
      Accept: 'application/json',
      'User-Agent': 'event-management-audit-api/1.0.0',
    },
  });

  async function syncFromUpstream() {
    const syncId = uuidv4();
    loggers.sync('Starting sync operation %s against %s', syncId, config.upstreamServiceUrl);

    try {
      const response = await httpClient.get('/events');
      const data = response.data;
      if (!data || !Array.isArray(data.events)) {
        throw createHttpError(
          502,
          'INVALID_UPSTREAM_RESPONSE',
          'Upstream response must contain an events array'
        );
      }

      const result = eventService.upsertSyncedEvents(data.events);
      auditService.recordAction({
        action: 'SYNC_COMPLETED',
        entityId: syncId,
        count: result.added,
        details: result,
      });

      loggers.sync('Sync operation %s completed: added=%d skipped=%d', syncId, result.added, result.duplicatesSkipped);
      return {
        syncId,
        ...result,
      };
    } catch (error) {
      if (error && error.status) {
        auditService.recordAction({
          action: 'SYNC_FAILED',
          entityId: syncId,
          count: 0,
          details: { message: error.message },
        });
        throw error;
      }

      if (
        error &&
        (error.code === 'ECONNABORTED' ||
          (typeof error.message === 'string' && /timeout/i.test(error.message)))
      ) {
        auditService.recordAction({
          action: 'SYNC_FAILED',
          entityId: syncId,
          count: 0,
          details: { reason: 'timeout' },
        });
        throw createHttpError(504, 'UPSTREAM_TIMEOUT', 'Upstream sync request timed out');
      }

      auditService.recordAction({
        action: 'SYNC_FAILED',
        entityId: syncId,
        count: 0,
        details: { reason: error.message },
      });
      throw createHttpError(502, 'UPSTREAM_ERROR', 'Failed to synchronize with upstream service');
    }
  }

  return {
    syncFromUpstream,
  };
}

module.exports = {
  createSyncService,
};
