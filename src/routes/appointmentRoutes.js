'use strict';

const express = require('express');
const {
  createAppointment,
  listAppointments,
  updateAppointment,
} = require('../controllers/appointmentController');
const { rateLimit, requireAdminKey } = require('../middleware/security');

const router = express.Router();

// Public: patients submit a request (max 10 per IP every 15 minutes).
router.post('/', rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), createAppointment);

// Front desk: review submitted requests.
router.get('/', requireAdminKey, listAppointments);

router.patch('/:id', requireAdminKey, updateAppointment);

module.exports = router;
