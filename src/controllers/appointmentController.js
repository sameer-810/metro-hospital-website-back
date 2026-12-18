'use strict';

const crypto = require('crypto');
const store = require('../models/appointmentStore');
const { readPublished } = require('../models/contentStore');

// Keep these lists in sync with the <select> options in frontend/index.html.
const DEPARTMENTS = [
  'General Medicine',
  'General & Laparoscopic Surgery',
  'Maternity & Gynecology',
  'Pediatrics',
  'Diagnostics & Pathology Lab',
];
const TIME_SLOTS = ['Morning', 'Afternoon', 'Evening'];
const DOCTORS = ['Dr. Norat D. Badariya'];

const HOSPITAL_TIME_ZONE = 'Asia/Kolkata';
const MAX_DAYS_AHEAD = 90;
const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

/** Today's date (YYYY-MM-DD) at the hospital, regardless of server time zone. */
function todayAtHospital() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: HOSPITAL_TIME_ZONE }).format(new Date());
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function cleanText(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/** Accepts "98765 43210", "+91-9876543210", "09876543210" -> "9876543210". */
function normalizePhone(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  let digits = String(value).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

/** Returns { errors, value }. `errors` is empty when the input is valid. */
function validateAppointment(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};

  const name = cleanText(input.name);
  if (!name) {
    errors.name = 'Please enter the patient’s full name.';
  } else if (name.length < 2 || name.length > 80) {
    errors.name = 'Name must be between 2 and 80 characters.';
  } else if (!/^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u.test(name)) {
    errors.name = 'Name can contain only letters, spaces, dots, apostrophes and hyphens.';
  }

  const phone = normalizePhone(input.phone);
  if (!/^\d{10}$/.test(phone)) {
    errors.phone = 'Please enter a valid 10-digit phone number.';
  }

  const department = cleanText(input.department);
  if (!DEPARTMENTS.includes(department)) {
    errors.department = 'Please choose a department.';
  }

  const doctor = cleanText(input.doctor);
  if (doctor && !DOCTORS.includes(doctor)) {
    errors.doctor = 'Please choose a doctor from the list.';
  }

  const preferredDate = cleanText(input.preferredDate);
  const today = todayAtHospital();
  if (!isRealDate(preferredDate)) {
    errors.preferredDate = 'Please choose a valid date.';
  } else if (preferredDate < today) {
    errors.preferredDate = 'The preferred date cannot be in the past.';
  } else if (preferredDate > addDays(today, MAX_DAYS_AHEAD)) {
    errors.preferredDate = `Please choose a date within the next ${MAX_DAYS_AHEAD} days.`;
  } else if (new Date(`${preferredDate}T00:00:00Z`).getUTCDay() === 0) {
    errors.preferredDate = 'OPD is closed on Sundays. Please choose Monday to Saturday.';
  }

  const timeSlot = cleanText(input.timeSlot);
  if (!TIME_SLOTS.includes(timeSlot)) {
    errors.timeSlot = 'Please choose a time slot.';
  }

  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
  if (notes.length > 500) {
    errors.notes = 'Notes must be 500 characters or fewer.';
  }

  if (input.consent !== true) {
    errors.consent = 'Consent is required to submit an appointment request.';
  }

  return {
    errors,
    value: { name, phone, department, doctor: doctor || null, preferredDate, timeSlot, notes },
  };
}

async function generateReferenceId() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += REFERENCE_ALPHABET[crypto.randomInt(REFERENCE_ALPHABET.length)];
    }
    const referenceId = `APT-${code}`;
    // eslint-disable-next-line no-await-in-loop
    if (!(await store.referenceExists(referenceId))) return referenceId;
  }
  throw new Error('Could not generate a unique appointment reference.');
}

/** POST /api/appointments */
async function createAppointment(req, res, next) {
  try {
    const { errors, value } = validateAppointment(req.body);

    if (Object.keys(errors).length > 0) {
      const error = new Error('Please correct the highlighted fields.');
      error.status = 400;
      error.errors = errors;
      throw error;
    }

    const published = await readPublished();
    const departmentName = published['departments' + DEPARTMENTS.indexOf(value.department) + 'Name'];
    const now = new Date().toISOString();
    const appointment = await store.create({
      id: crypto.randomUUID(),
      referenceId: await generateReferenceId(),
      ...value,
      department: departmentName || value.department,
      doctor: value.doctor ? published.doctors0Name || value.doctor : null,
      consent: true,
      consentAt: now,
      status: 'pending',
      createdAt: now,
    });

    res.status(201).json({
      success: true,
      message:
        'Appointment request received. Our front desk will call you to confirm the exact time.',
      data: {
        referenceId: appointment.referenceId,
        name: appointment.name,
        phone: appointment.phone,
        department: appointment.department,
        doctor: appointment.doctor,
        preferredDate: appointment.preferredDate,
        timeSlot: appointment.timeSlot,
        status: appointment.status,
        createdAt: appointment.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
}

/** GET /api/appointments?date=YYYY-MM-DD&department=... */
async function listAppointments(req, res, next) {
  try {
    const date = cleanText(req.query.date);
    const department = cleanText(req.query.department);

    if (date && !isRealDate(date)) {
      const error = new Error('Query parameter "date" must be in YYYY-MM-DD format.');
      error.status = 400;
      throw error;
    }

    const appointments = await store.findAll({ date, department });
    res.json({ success: true, count: appointments.length, data: appointments });
  } catch (error) {
    next(error);
  }
}

const statuses = ['pending', 'confirmed', 'completed', 'cancelled'];

async function updateAppointment(req, res, next) {
  const { status, previousStatus } = req.body || {};
  if (!statuses.includes(status) || !statuses.includes(previousStatus)) {
    return res.status(400).json({ success: false, message: 'Choose a valid appointment status.' });
  }
  try {
    const data = await store.updateStatus(req.params.id, status, previousStatus);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

module.exports = { createAppointment, listAppointments, validateAppointment, updateAppointment };
