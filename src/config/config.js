const dotenv = require('dotenv');

function loadConfig(options = {}) {
  if (options.envPath) {
    dotenv.config({ path: options.envPath, override: Boolean(options.override) });
  } else {
    dotenv.config({ override: Boolean(options.override) });
  }

  const parsedPort = Number(options.port || process.env.PORT);
  const parsedTimeout = Number(options.requestTimeout || process.env.REQUEST_TIMEOUT);

  return {
    port: Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 3000,
    nodeEnv: options.nodeEnv || process.env.NODE_ENV || 'development',
    debug: options.debug || process.env.DEBUG || '',
    upstreamServiceUrl:
      options.upstreamServiceUrl ||
      process.env.UPSTREAM_SERVICE_URL ||
      'http://127.0.0.1:4000',
    requestTimeout:
      Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 2000,
  };
}

module.exports = {
  loadConfig,
};
