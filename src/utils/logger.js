const debug = require('debug');

const loggers = {
  server: debug('audit:server'),
  events: debug('audit:events'),
  sync: debug('audit:sync'),
  error: debug('audit:error'),
};

module.exports = {
  debug,
  loggers,
};
