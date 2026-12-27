function createAuditController(auditService, eventService) {
  return {
    list(req, res) {
      const { action } = req.query;
      const records = auditService.listAuditRecords({ action });
      res.status(200).json({ data: records, count: records.length });
    },

    summary(req, res) {
      res.status(200).json({
        audit: auditService.getAuditSummary(),
        events: eventService.getEventSummary(),
      });
    },
  };
}

module.exports = {
  createAuditController,
};
