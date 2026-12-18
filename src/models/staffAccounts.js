'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
const folder = path.resolve(process.env.STAFF_ACCOUNTS_DIR || path.join(__dirname, '../data/staff'));
const validName = /^[a-z0-9][a-z0-9._-]{0,63}$/;

function normalize(username) {
  return typeof username === 'string' ? username.trim().toLowerCase() : '';
}

// Optional admin login from ADMIN_USERNAME / ADMIN_PASSWORD. Environment
// variables survive restarts on hosts whose disk is wiped (e.g. Render free tier).
const envAdmin = (() => {
  const username = normalize(process.env.ADMIN_USERNAME);
  const password = process.env.ADMIN_PASSWORD || '';
  if (!username && !password) return null;
  if (!validName.test(username) || password.length < 12) {
    console.warn('[staff] ADMIN_USERNAME/ADMIN_PASSWORD ignored: use a valid username and a password of at least 12 characters.');
    return null;
  }
  return { username, digest: createHash('sha256').update(password).digest() };
})();
function matchesEnvAdmin(username, password) {
  if (!envAdmin || username !== envAdmin.username) return false;
  return timingSafeEqual(createHash('sha256').update(password).digest(), envAdmin.digest);
}
function filename(username) {
  return path.join(folder, createHash('sha256').update(username).digest('hex') + '.json');
}
async function createAccount(name, password) {
  const username = normalize(name);
  if (!validName.test(username)) throw new Error('Use a username of 1–64 letters, numbers, dots, hyphens or underscores.');
  const salt = randomBytes(16).toString('hex');
  const hash = (await derive(password, salt, 64)).toString('hex');
  await fs.mkdir(folder, { recursive: true, mode: 0o700 });
  await fs.writeFile(filename(username), JSON.stringify({ salt, hash }), { flag: 'wx', mode: 0o600 });
}
async function authenticate(name, password) {
  const username = normalize(name);
  if (!validName.test(username) || typeof password !== 'string' || !password || password.length > 512) return null;
  if (matchesEnvAdmin(username, password)) return username;
  let account;
  try {
    account = JSON.parse(await fs.readFile(filename(username), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const hash = await derive(password, account?.salt || 'unregistered-user', 64);
  return account && timingSafeEqual(hash, Buffer.from(account.hash, 'hex')) ? username : null;
}
module.exports = { createAccount, authenticate };
