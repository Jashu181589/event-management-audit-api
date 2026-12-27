function createEventController(eventService, syncService) {
  return {
    list(req, res) {
      const { category, severity, from, to } = req.query;
      const events = eventService.listEvents({ category, severity, from, to });
      res.status(200).json({ data: events, count: events.length });
    },

    getById(req, res, next) {
      try {
        const event = eventService.getEventById(req.params.id);
        res.status(200).json({ data: event });
      } catch (err) {
        next(err);
      }
    },

    create(req, res, next) {
      try {
        const created = eventService.createEvent(req.body);
        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },

    update(req, res, next) {
      try {
        const updated = eventService.updateEvent(req.params.id, req.body);
        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },

    remove(req, res, next) {
      try {
        const removed = eventService.deleteEvent(req.params.id);
        res.status(200).json({ message: 'Event deleted', data: removed });
      } catch (err) {
        next(err);
      }
    },

    async sync(req, res, next) {
      try {
        const result = await syncService.syncFromUpstream();
        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createEventController,
};
