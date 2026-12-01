const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { sign } = require('../auth');

const wrap = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e); res.status(500).json({ error: 'خطأ في الخادم' });
});

// POST /api/auth/register  { name, email, phone?, password }  -> creates a patient
router.post('/register', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').replace(/[\s-]/g, '') || null;
  const password = String(req.body.password || '');
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'أدخل الاسم وبريدًا إلكترونيًا صحيحًا' });
  if (phone && !/^\+?\d{8,15}$/.test(phone)) return res.status(400).json({ error: 'رقم الهاتف غير صالح' });
  if (password.length < 8) return res.status(400).json({ error: 'كلمة السر 8 أحرف على الأقل' });

  const hash = await bcrypt.hash(password, 10);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const u = (await client.query(
      `INSERT INTO users (name, email, phone, password_hash, role, status)
       VALUES ($1,$2,$3,$4,'patient','active') RETURNING id, role`, [name, email, phone, hash])).rows[0];
    await client.query('INSERT INTO patients (user_id) VALUES ($1)', [u.id]);
    await client.query('COMMIT');
    res.status(201).json({ token: sign(u), name });
  } catch (e) {
    await client.query('ROLLBACK');
    if (e.code === '23505') return res.status(409).json({ error: 'هذا البريد مسجّل من قبل' });
    throw e;
  } finally { client.release(); }
}));

// POST /api/auth/login  { email, password }
router.post('/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const u = (await db.query('SELECT id, name, role, status, password_hash FROM users WHERE lower(email) = $1', [email])).rows[0];
  const ok = u && await bcrypt.compare(String(req.body.password || ''), u.password_hash);
  if (!ok) return res.status(401).json({ error: 'البريد أو كلمة السر غير صحيحة' });
  if (u.status !== 'active') return res.status(403).json({ error: 'الحساب غير مفعّل' });
  res.json({ token: sign(u), name: u.name, role: u.role });
}));

module.exports = router;
