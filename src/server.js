const { createApp } = require('./app');
const { loggers } = require('./utils/logger');

function startServer(options = {}) {
  const { app, config } = createApp(options);
  return new Promise((resolve) => {
    const server = app.listen(config.port, () => {
      const addr = server.address();
      loggers.server('event-management-audit-api listening on port %d', addr.port);
      resolve({ server, port: addr.port, config });
    });
  });
}

if (require.main === module) {
  startServer().then(({ port }) => {
    console.log(`event-management-audit-api listening on port ${port}`);
  });
}

module.exports = {
  startServer,
};
