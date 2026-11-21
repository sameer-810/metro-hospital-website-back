'use strict';

/** 404 handler for routes that matched nothing. */
function notFound(req, res, next) {
  const error = new Error(`Not found: ${req.method} ${req.originalUrl}`);
  error.status = 404;
  next(error);
}

/**
 * Centralized error handler. Every error ends up here and is returned in one
 * consistent JSON shape: { success: false, message, errors? }.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Something went wrong.';

  // Errors raised by express.json()
  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large.';
  }

  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    // Never leak internal details to clients.
    message = 'Something went wrong on our side. Please try again or call the hospital.';
  }

  const body = { success: false, message };
  if (err.errors) body.errors = err.errors;

  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
