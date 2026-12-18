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

const sessions = require('../models/staffSessions');

function requireStaffOrigin(req, res, next) {
  const origin = req.get('origin');
  const allowed = (process.env.CORS_ORIGIN || '').split(',').map(value => value.trim());
  const sameOrigin = origin === req.protocol + '://' + req.get('host');
  if (req.get('x-staff-request') !== '1' || (origin && !sameOrigin && !allowed.includes(origin))) {
    return res.status(403).json({ message: 'Use the configured staff portal to access this resource.' });
  }
  next();
}

/** Protects front-desk access in every environment. */
function requireAdminKey(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (sessions.current(req)) return requireStaffOrigin(req, res, next);
  const expected = process.env.ADMIN_API_KEY;
  if (!expected || req.get('x-api-key') !== expected) {
    const error = new Error('Sign in to the staff portal.');
    error.status = 401;
    return next(error);
  }
  return next();
}

module.exports = { rateLimit, requireAdminKey, requireStaffOrigin };
