const jwt = require('jsonwebtoken');
const secret = process.env.JWT_SECRET;
if (!secret) throw new Error('JWT_SECRET is missing in .env');

const sign = u => jwt.sign({ id: Number(u.id), role: u.role }, secret, { expiresIn: '7d' });
const read = req => jwt.verify((req.headers.authorization || '').replace(/^Bearer /, ''), secret);

// auth('patient') = must be logged in as a patient; auth() = any logged-in user
const auth = role => (req, res, next) => {
  try { req.user = read(req); } catch { return res.status(401).json({ error: 'سجّل الدخول أولًا' }); }
  if (role && req.user.role !== role) return res.status(403).json({ error: 'غير مسموح' });
  next();
};
// Sets req.user when a valid token is present, never blocks
const optional = (req, _res, next) => { try { req.user = read(req); } catch {} next(); };

module.exports = { sign, auth, optional };
