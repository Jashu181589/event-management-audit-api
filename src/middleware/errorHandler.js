const { loggers } = require('../utils/logger');

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    loggers.error('Malformed JSON request body');
    return res.status(400).json({
      error: {
        status: 400,
        code: 'MALFORMED_JSON',
        message: 'Malformed JSON request body',
      },
    });
  }

  const status = err && Number.isInteger(err.status) ? err.status : 500;
  loggers.error('Request error [%d]: %s', status, err && err.message);

  const payload = {
    error: {
      status,
      code: (err && err.code) || (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
      message: status >= 500 ? 'Internal server error' : err.message,
    },
  };

  if (err && err.details) {
    payload.error.details = err.details;
  }

  return res.status(status).json(payload);
}

module.exports = {
  errorHandler,
};
