'use strict';

/**
 * Small in-memory rate limiter (per IP). Good enough for a single server;
 * swap for a shared store (e.g. Redis) if you run several instances.
 * If the app sits behind a reverse proxy, also set `app.set('trust proxy', 1)`
 * in server.js so req.ip is the visitor's address.
 */
function rateLimit({ windowMs, max }) {
  const hits = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, windowMs);
  cleanup.unref();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      const error = new Error(
        'Too many requests. Please wait a few minutes or call the hospital directly.'
      );
      error.status = 429;
      return next(error);
    }
    return next();
  };
}

/**
 * Protects front-desk endpoints that expose patient details.
 * - ADMIN_API_KEY set: the request must send it in the "x-api-key" header.
 * - Not set in development: open, for easy local testing.
 * - Not set in production: the endpoint is disabled.
 */
function requireAdminKey(req, res, next) {
  const expected = process.env.ADMIN_API_KEY;

  if (!expected) {
    if (process.env.NODE_ENV === 'production') {
      const error = new Error('This endpoint is disabled until ADMIN_API_KEY is configured.');
      error.status = 503;
      return next(error);
    }
    return next();
  }

  if (req.get('x-api-key') !== expected) {
    const error = new Error('A valid x-api-key header is required.');
    error.status = 401;
    return next(error);
  }
  return next();
}

module.exports = { rateLimit, requireAdminKey };
