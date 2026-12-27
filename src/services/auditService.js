const { v4: uuidv4 } = require('uuid');
const _ = require('lodash');
const { nowIso, getDailyKey } = require('../utils/dateUtils');

function createAuditService() {
  const records = [];

  function recordAction({ action, entityId, actor = 'system', details = {}, count = 1 }) {
    const timestamp = nowIso();
    const entry = {
      auditId: uuidv4(),
      action,
      entityId,
      actor,
      count,
      details,
      timestamp,
      day: getDailyKey(timestamp),
    };
    records.push(entry);
    return { ...entry };
  }

  function listAuditRecords({ action } = {}) {
    const filtered = action
      ? _.filter(records, (r) => r.action === action)
      : records;
    return _.orderBy(filtered, ['timestamp'], ['desc']).map((r) => ({ ...r }));
  }

  function getAuditSummary() {
    const byAction = _.mapValues(_.groupBy(records, 'action'), (items) => ({
      records: items.length,
      totalCount: _.sumBy(items, 'count'),
    }));

    const byDay = _.mapValues(_.groupBy(records, 'day'), (items) => ({
      records: items.length,
      totalCount: _.sumBy(items, 'count'),
    }));

    return {
      totalAuditRecords: records.length,
      totalAffectedItems: _.sumBy(records, 'count'),
      byAction,
      byDay,
    };
  }

  function reset() {
    records.length = 0;
  }

  return {
    recordAction,
    listAuditRecords,
    getAuditSummary,
    reset,
  };
}

module.exports = {
  createAuditService,
};
