'use strict';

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

function queueWrite(change) {
  const task = writeQueue.then(async () => {
    const appointments = await readAll();
    const result = change(appointments);
    await writeAll(appointments);
    return result;
  });
  // Keep the queue alive even if this write fails.
  writeQueue = task.catch(() => {});
  return task;
}

function create(appointment) {
  return queueWrite((appointments) => {
    appointments.push(appointment);
    return appointment;
  });
}

function updateStatus(id, status, previousStatus) {
  return queueWrite((appointments) => {
    const item = appointments.find((appointment) => appointment.id === id);
    if (!item) throw Object.assign(new Error('Appointment not found.'), { status: 404 });
    if ((item.status || 'pending') !== previousStatus && item.status !== status) {
      throw Object.assign(new Error('Another staff member changed this request. Refresh the list before editing.'), { status: 409 });
    }
    item.status = status;
    return item;
  });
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

module.exports = { create, findAll, referenceExists, updateStatus };
