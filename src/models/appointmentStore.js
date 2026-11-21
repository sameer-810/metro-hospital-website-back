'use strict';

/**
 * Appointment storage — local JSON file implementation.
 *
 * The controller only uses the three async functions exported below:
 *   create(appointment)        -> saved appointment
 *   findAll({ date, department }) -> array, newest first
 *   referenceExists(referenceId)  -> boolean
 *
 * To move to MongoDB later, re-implement those three functions with a
 * Mongoose model (e.g. Appointment.create / Appointment.find / Appointment.exists)
 * and keep the same signatures. Nothing else in the app needs to change.
 */

const fs = require('fs/promises');
const path = require('path');

const DATA_FILE = process.env.DATA_FILE
  ? path.resolve(process.env.DATA_FILE)
  : path.join(__dirname, '..', 'data', 'appointments.json');

// Serializes writes so two simultaneous bookings cannot overwrite each other.
let writeQueue = Promise.resolve();

async function readAll() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function writeAll(appointments) {
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  // Write to a temp file first so a crash mid-write cannot corrupt the store.
  const tempFile = `${DATA_FILE}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(appointments, null, 2), 'utf8');
  await fs.rename(tempFile, DATA_FILE);
}

function create(appointment) {
  const task = writeQueue.then(async () => {
    const appointments = await readAll();
    appointments.push(appointment);
    await writeAll(appointments);
    return appointment;
  });
  // Keep the queue alive even if this write fails.
  writeQueue = task.catch(() => {});
  return task;
}

async function findAll({ date, department } = {}) {
  await writeQueue;
  const appointments = await readAll();
  return appointments
    .filter((item) => (date ? item.preferredDate === date : true))
    .filter((item) => (department ? item.department === department : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function referenceExists(referenceId) {
  await writeQueue;
  const appointments = await readAll();
  return appointments.some((item) => item.referenceId === referenceId);
}

module.exports = { create, findAll, referenceExists };
