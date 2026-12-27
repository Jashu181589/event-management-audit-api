const { Router } = require('express');

function createAuditRoutes(controller) {
  const router = Router();
  router.get('/', controller.list);
  router.get('/summary', controller.summary);
  return router;
}

module.exports = {
  createAuditRoutes,
};
