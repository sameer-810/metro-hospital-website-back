'use strict';

const router = require('express').Router();
const { authenticate } = require('../models/staffAccounts');
const sessions = require('../models/staffSessions');
const { rateLimit, requireStaffOrigin } = require('../middleware/security');

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.use(requireStaffOrigin);

router.get('/session', (req, res) => {
  const session = sessions.current(req);
  res.json({ data: { signedIn: Boolean(session), username: session?.username } });
});
router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 45 }), async (req, res, next) => {
  try {
    const username = await authenticate(req.body?.username, req.body?.password);
    if (!username) return res.status(401).json({ message: 'Incorrect username or password.' });
    if (!sessions.begin(req, res, username)) {
      return res.status(409).json({ message: 'Five sessions are already active. Sign out on another browser or device and try again.' });
    }
    res.json({ data: { username } });
  } catch (error) { next(error); }
});
router.post('/logout', (req, res) => {
  sessions.end(req, res);
  res.json({ data: { signedIn: false } });
});
module.exports = router;
