'use strict';

const path = require('node:path');
const express = require('express');

const origin = 'http://127.0.0.1:5001';
const localHosts = new Set(['127.0.0.1:5001', 'localhost:5001']);
const demoDir = path.join(__dirname, 'src', 'data', 'demo');
process.env.ADMIN_API_KEY = '';
process.env.STAFF_ACCOUNTS_DIR = path.join(demoDir, 'staff');
process.env.STAFF_COOKIE_NAME = 'metro_demo_staff';
process.env.NODE_ENV = 'development';
process.env.DATA_FILE = path.join(demoDir, 'appointments.json');
process.env.CONTENT_FILE = path.join(demoDir, 'site-content.json');
process.env.CORS_ORIGIN = origin + ',http://localhost:5001';
process.env.TRUST_PROXY = '';

const demo = express();
demo.disable('x-powered-by');
demo.use((req, res, next) => {
  const host = req.get('host');
  if (!localHosts.has(host) || (req.get('origin') && req.get('origin') !== 'http://' + host)) {
    return res.sendStatus(403);
  }
  next();
});
demo.get('/js/api-config.js', (req, res) => {
  res.type('js').send("window.metroApiBase = '';");
});
demo.use(require('./server'));
const { createAccount } = require('./src/models/staffAccounts');
async function startDemo() {
  try {
    await createAccount('staff', 'Metro-Demo-Local');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  demo.listen(5001, '127.0.0.1', () => {
    console.log(`Local demo: ${origin}/admin/`);
  });
}
startDemo().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
