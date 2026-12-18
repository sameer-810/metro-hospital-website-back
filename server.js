'use strict';

require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');

const appointmentRoutes = require('./src/routes/appointmentRoutes');
const { notFound, errorHandler } = require('./src/middleware/errorHandler');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const isProduction = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');

// Hosts such as Render put a proxy in front of the app. Setting TRUST_PROXY=1
// makes req.ip the visitor's address (needed for per-visitor rate limiting).
// Leave it unset when the server is reached directly.
if (process.env.TRUST_PROXY) {
  app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
}

// --- CORS -------------------------------------------------------------------
// With CORS_ORIGIN set, only those origins may call the API from a browser.
// With it empty, any origin is allowed in development and none in production
// (same-origin requests, e.g. the frontend served by this server, always work).
const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const allowed = allowedOrigins.length
        ? allowedOrigins.includes(origin)
        : !isProduction;
      return callback(null, allowed);
    },
    methods: ['GET', 'POST', 'PATCH'],
    credentials: true,
    allowedHeaders: ['Content-Type', 'x-api-key', 'x-staff-request'],
  })
);

// --- Basic hardening and body parsing ---------------------------------------
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '10kb' }));

// --- API routes -------------------------------------------------------------
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'metro-hospital-api',
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/staff', require('./src/routes/staffRoutes'));
app.use('/api/appointments', appointmentRoutes);
app.use('/api/content', require('./src/routes/contentRoutes'));

// --- Frontend (static) ------------------------------------------------------
// Serving the site from the same origin keeps deployment to a single process.
// The frontend can also be hosted separately (see README).
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// --- 404 + centralized error handling ---------------------------------------
app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Metro Hospital server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
