'use strict';

const router = require('express').Router();
const { requireAdminKey } = require('../middleware/security');
const { fields, publish, readPublished } = require('../models/contentStore');

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/', async (req, res, next) => {
  try {
    res.json({ data: await readPublished() });
  } catch (error) { next(error); }
});

router.get('/editor', requireAdminKey, async (req, res, next) => {
  try {
    const published = await readPublished();
    const data = Object.entries(fields).map(([key, field]) => ({
      ...field, key, value: published[key] ?? field.value
    }));
    res.json({ data });
  } catch (error) { next(error); }
});

router.patch('/:key', requireAdminKey, async (req, res, next) => {
  const { key } = req.params;
  if (!Object.hasOwn(fields, key)) return res.status(404).json({ message: 'Unknown content field.' });
  const { value, previousValue } = req.body || {};
  if (typeof value !== 'string' || !value.trim() || value.length > 2000 || typeof previousValue !== 'string') {
    return res.status(400).json({ message: 'Enter between 1 and 2,000 characters.' });
  }
  const text = value.trim();
  if (key === 'phone' && (!/^\+[\d ()-]+$/.test(text) || !/^\d{8,15}$/.test(text.replace(/\D/g, '')))) {
    return res.status(400).json({ message: 'Include + and the country code, with 8 to 15 digits in total.' });
  }
  try {
    await publish(key, text, previousValue);
    res.json({ data: text });
  } catch (error) { next(error); }
});

module.exports = router;
