const { Router } = require('express');

function createEventRoutes(controller) {
  const router = Router();
  router.post('/sync', controller.sync);
  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', controller.create);
  router.put('/:id', controller.update);
  router.delete('/:id', controller.remove);
  return router;
}

module.exports = {
  createEventRoutes,
};
