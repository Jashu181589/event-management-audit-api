const { v4: uuidv4 } = require('uuid');
const _ = require('lodash');
const { loggers } = require('../utils/logger');
const {
  nowIso,
  isValidTimestamp,
  compareTimestamps,
  isWithinDateRange,
  getDailyKey,
} = require('../utils/dateUtils');

function createHttpError(status, code, message, details) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  if (details) err.details = details;
  return err;
}

function validateEventInput(payload, { partial = false } = {}) {
  const errors = [];
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return ['Request body must be a JSON object'];
  }

  for (const field of ['title', 'category', 'source']) {
    if (!partial || payload[field] !== undefined) {
      if (typeof payload[field] !== 'string' || payload[field].trim().length === 0) {
        errors.push(`${field} must be a non-empty string`);
      }
    }
  }

  if (!partial || payload.severity !== undefined) {
    const allowed = ['info', 'warn', 'error', 'critical'];
    if (
      typeof payload.severity !== 'string' ||
      !allowed.includes(payload.severity.trim().toLowerCase())
    ) {
      errors.push(`severity must be one of: ${allowed.join(', ')}`);
    }
  }

  if (payload.timestamp !== undefined && !isValidTimestamp(payload.timestamp)) {
    errors.push('timestamp must be a valid ISO-8601 date/time string');
  }

  if (payload.weight !== undefined) {
    if (typeof payload.weight !== 'number' || !Number.isFinite(payload.weight) || payload.weight < 0) {
      errors.push('weight must be a non-negative number');
    }
  }

  return errors;
}

function createEventService(auditService, initialEvents = []) {
  let events = [];

  function seed(seedEvents = []) {
    const unique = _.uniqBy(seedEvents, 'id');
    events = unique.map((item) => {
      const ts = item.timestamp && isValidTimestamp(item.timestamp) ? item.timestamp : nowIso();
      return {
        id: item.id || uuidv4(),
        title: item.title,
        category: item.category,
        severity: item.severity || 'info',
        weight: typeof item.weight === 'number' ? item.weight : 1,
        source: item.source || 'seed',
        timestamp: ts,
        day: getDailyKey(ts),
        updatedAt: ts,
      };
    });
  }

  seed(initialEvents);

  function listEvents({ category, severity, from, to } = {}) {
    let result = events;
    if (category) {
      result = _.filter(result, (e) => e.category.toLowerCase() === String(category).toLowerCase());
    }
    if (severity) {
      result = _.filter(result, (e) => e.severity.toLowerCase() === String(severity).toLowerCase());
    }
    if (from || to) {
      result = _.filter(result, (e) => isWithinDateRange(e.timestamp, from, to));
    }
    return [...result].sort((a, b) => compareTimestamps(a.timestamp, b.timestamp));
  }

  function getEventById(id) {
    const found = events.find((e) => e.id === id);
    if (!found) {
      throw createHttpError(404, 'EVENT_NOT_FOUND', `Event "${id}" not found`);
    }
    return { ...found };
  }

  function createEvent(payload) {
    const errors = validateEventInput(payload, { partial: false });
    if (errors.length > 0) {
      throw createHttpError(400, 'INVALID_EVENT', 'Invalid event payload', errors);
    }

    if (payload.id && events.some((e) => e.id === payload.id)) {
      throw createHttpError(409, 'DUPLICATE_EVENT', `Event with id "${payload.id}" already exists`);
    }

    const timestamp = payload.timestamp ? payload.timestamp.trim() : nowIso();
    const created = {
      id: payload.id || uuidv4(),
      title: payload.title.trim(),
      category: payload.category.trim(),
      severity: payload.severity.trim().toLowerCase(),
      weight: payload.weight !== undefined ? payload.weight : 1,
      source: payload.source.trim(),
      timestamp,
      day: getDailyKey(timestamp),
      updatedAt: nowIso(),
    };

    events.push(created);
    loggers.events('Created event %s (%s)', created.id, created.title);
    auditService.recordAction({
      action: 'EVENT_CREATED',
      entityId: created.id,
      details: { title: created.title, category: created.category },
    });

    return { ...created };
  }

  function updateEvent(id, payload) {
    const index = events.findIndex((e) => e.id === id);
    if (index === -1) {
      throw createHttpError(404, 'EVENT_NOT_FOUND', `Event "${id}" not found`);
    }

    const errors = validateEventInput(payload, { partial: true });
    if (errors.length > 0) {
      throw createHttpError(400, 'INVALID_EVENT', 'Invalid event update payload', errors);
    }

    const existing = events[index];
    const timestamp = payload.timestamp !== undefined ? payload.timestamp.trim() : existing.timestamp;
    const updated = {
      ...existing,
      title: payload.title !== undefined ? payload.title.trim() : existing.title,
      category: payload.category !== undefined ? payload.category.trim() : existing.category,
      severity:
        payload.severity !== undefined
          ? payload.severity.trim().toLowerCase()
          : existing.severity,
      weight: payload.weight !== undefined ? payload.weight : existing.weight,
      source: payload.source !== undefined ? payload.source.trim() : existing.source,
      timestamp,
      day: getDailyKey(timestamp),
      updatedAt: nowIso(),
    };

    events[index] = updated;
    loggers.events('Updated event %s', updated.id);
    auditService.recordAction({
      action: 'EVENT_UPDATED',
      entityId: updated.id,
      details: { title: updated.title },
    });

    return { ...updated };
  }

  function deleteEvent(id) {
    const index = events.findIndex((e) => e.id === id);
    if (index === -1) {
      throw createHttpError(404, 'EVENT_NOT_FOUND', `Event "${id}" not found`);
    }
    const [removed] = events.splice(index, 1);
    loggers.events('Deleted event %s', removed.id);
    auditService.recordAction({
      action: 'EVENT_DELETED',
      entityId: removed.id,
      details: { title: removed.title },
    });
    return { ...removed };
  }

  function upsertSyncedEvents(externalEvents) {
    const uniqueExternal = _.uniqBy(externalEvents, (e) => e.id || `${e.title}:${e.timestamp}`);
    let added = 0;
    let duplicatesSkipped = externalEvents.length - uniqueExternal.length;

    for (const ext of uniqueExternal) {
      if (ext.id && events.some((existing) => existing.id === ext.id)) {
        duplicatesSkipped += 1;
        continue;
      }

      const timestamp = ext.timestamp && isValidTimestamp(ext.timestamp) ? ext.timestamp : nowIso();
      events.push({
        id: ext.id || uuidv4(),
        title: String(ext.title || 'External Event').trim(),
        category: String(ext.category || 'external').trim(),
        severity: String(ext.severity || 'info').trim().toLowerCase(),
        weight: typeof ext.weight === 'number' ? ext.weight : 1,
        source: String(ext.source || 'upstream-sync').trim(),
        timestamp,
        day: getDailyKey(timestamp),
        updatedAt: nowIso(),
      });
      added += 1;
    }

    return {
      added,
      duplicatesSkipped,
      totalEvents: events.length,
    };
  }

  function getEventSummary() {
    return {
      totalEvents: events.length,
      totalWeight: _.sumBy(events, 'weight'),
      byCategory: _.mapValues(_.groupBy(events, 'category'), (list) => list.length),
      byDay: _.mapValues(_.groupBy(events, 'day'), (list) => list.length),
    };
  }

  return {
    seed,
    listEvents,
    getEventById,
    createEvent,
    updateEvent,
    deleteEvent,
    upsertSyncedEvents,
    getEventSummary,
  };
}

module.exports = {
  createHttpError,
  createEventService,
};
