'use strict';

const crypto = require('node:crypto');
const sessions = new Map();
const lifetime = 12 * 60 * 60 * 1000;
const cookieName = process.env.STAFF_COOKIE_NAME || 'metro_staff';
const options = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api' };

function current(req) {
  const prefix = cookieName + '=';
  const cookie = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
  if (!cookie) return null;
  const token = cookie.slice(prefix.length);
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expires <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  return { token, username: session.username };
}

function begin(req, res, username) {
  const now = Date.now();
  const previous = current(req);
  let count = 0;
  for (const [token, session] of sessions) {
    if (session.expires <= now) sessions.delete(token);
    else if (session.username === username && token !== previous?.token) count++;
  }
  if (count >= 5) return false;
  if (previous) sessions.delete(previous.token);
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { username, expires: now + lifetime });
  res.cookie(cookieName, token, { ...options, maxAge: lifetime });
  return true;
}
function end(req, res) {
  const session = current(req);
  if (session) sessions.delete(session.token);
  res.clearCookie(cookieName, options);
}
module.exports = { current, begin, end };
