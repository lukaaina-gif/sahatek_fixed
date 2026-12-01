const router = require('express').Router();
const db = require('../db');
const { auth } = require('../auth');
const { notify } = require('../reminders');
const { OFFSET, algiersParts } = require('../time');

const SLOT_MIN = 30; // fixed 30-minute slots, as in schema_v1
const wrap = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e); res.status(500).json({ error: 'خطأ في الخادم' });
});
const dateOk = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const normTime = t => { const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(t).trim()); return m && `${m[1].padStart(2, '0')}:${m[2]}`; };

async function getDoctor(id) {
  if (!/^\d+$/.test(String(id))) return null;
  return (await db.query(
    `SELECT d.user_id AS id, u.name FROM doctors d JOIN users u ON u.id = d.user_id
     WHERE d.user_id = $1 AND d.is_verified AND u.status = 'active'`, [id])).rows[0];
}
async function slotsFor(doctorId, date) {
  const weekday = new Date(date + 'T12:00:00Z').getUTCDay(); // 0 = Sunday, as in doctor_availability
  const ranges = (await db.query(
    'SELECT start_time, end_time FROM doctor_availability WHERE doctor_id = $1 AND weekday = $2',
    [doctorId, weekday])).rows;
  const toMin = t => { const [h, m] = t.split(':'); return +h * 60 + +m; };
  const out = [];
  for (const r of ranges)
    for (let m = toMin(r.start_time); m + SLOT_MIN <= toMin(r.end_time); m += SLOT_MIN) {
      const hh = String(Math.floor(m / 60)).padStart(2, '0'), mm = String(m % 60).padStart(2, '0');
      out.push(new Date(`${date}T${hh}:${mm}:00${OFFSET}`));
    }
  return out;
}

// ---- Doctors & slots (public) ----
router.get('/doctors', wrap(async (req, res) => {
  const { rows } = await db.query(
    `SELECT d.user_id AS id, u.name AS full_name, d.specialty, d.city, d.clinic_name
     FROM doctors d JOIN users u ON u.id = d.user_id
     WHERE d.is_verified AND u.status = 'active' ORDER BY u.name`);
  res.json(rows);
}));

router.get('/doctors/:id/slots', wrap(async (req, res) => {
  const { date } = req.query;
  if (!dateOk(date)) return res.status(400).json({ error: 'تاريخ غير صالح' });
  const doc = await getDoctor(req.params.id);
  if (!doc) return res.status(404).json({ error: 'الطبيب غير موجود' });
  const start = new Date(`${date}T00:00:00${OFFSET}`);
  const booked = (await db.query(
    `SELECT scheduled_at FROM appointments
     WHERE doctor_id = $1 AND status IN ('pending','confirmed')
       AND scheduled_at >= $2 AND scheduled_at < $3`,
    [doc.id, start, new Date(start.getTime() + 864e5)])).rows.map(r => +r.scheduled_at);
  const now = new Date();
  const free = (await slotsFor(doc.id, date)).filter(s => s > now && !booked.includes(+s));
  res.json({ slots: free.map(s => s.toISOString()) });
}));

// ---- Appointments (patient) ----
router.post('/appointments', auth('patient'), wrap(async (req, res) => {
  const { doctor_id, starts_at, reason } = req.body;
  const starts = new Date(starts_at);
  if (isNaN(starts) || starts <= new Date()) return res.status(400).json({ error: 'وقت غير صالح' });
  const doc = await getDoctor(doctor_id);
  if (!doc) return res.status(404).json({ error: 'الطبيب غير موجود' });
  const { date, time } = algiersParts(starts);
  if (!(await slotsFor(doc.id, date)).some(s => +s === +starts))
    return res.status(400).json({ error: 'هذا الوقت خارج ساعات عمل الطبيب' });
  try {
    const a = (await db.query(
      `INSERT INTO appointments (patient_id, doctor_id, scheduled_at, status, reason)
       VALUES ($1,$2,$3,'confirmed',$4) RETURNING id, scheduled_at`,
      [req.user.id, doc.id, starts, String(reason || '').slice(0, 300) || null])).rows[0];
    await notify(req.user.id, 'appointment',
      `تم حجز موعدك عند ${doc.name} يوم ${date} على الساعة ${time}`, `appt-${a.id}-confirm`);
    res.status(201).json(a);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'هذا الموعد محجوز، اختر وقتًا آخر' });
    if (e.code === '23503') return res.status(400).json({ error: 'ملف المريض غير مكتمل' });
    throw e;
  }
}));

router.get('/appointments', auth('patient'), wrap(async (req, res) => {
  const { rows } = await db.query(
    `SELECT a.id, a.scheduled_at, a.status, u.name AS doctor
     FROM appointments a JOIN users u ON u.id = a.doctor_id
     WHERE a.patient_id = $1 AND a.status IN ('pending','confirmed') AND a.scheduled_at > now()
     ORDER BY a.scheduled_at`, [req.user.id]);
  res.json(rows);
}));

router.delete('/appointments/:id', auth('patient'), wrap(async (req, res) => {
  const r = await db.query(
    `UPDATE appointments SET status = 'cancelled'
     WHERE id::text = $1 AND patient_id = $2 AND status IN ('pending','confirmed')`,
    [req.params.id, req.user.id]);
  if (!r.rowCount) return res.status(404).json({ error: 'الموعد غير موجود' });
  res.json({ ok: true });
}));

// ---- Medication reminders (patient) ----
router.post('/med-reminders', auth('patient'), wrap(async (req, res) => {
  const { drug_name, times, end_date } = req.body;
  if (!String(drug_name || '').trim()) return res.status(400).json({ error: 'أدخل اسم الدواء' });
  const t = Array.isArray(times) ? times.map(normTime) : [];
  if (!t.length || t.some(x => !x)) return res.status(400).json({ error: 'الأوقات بصيغة HH:MM مثل 08:00' });
  if (end_date && !dateOk(end_date)) return res.status(400).json({ error: 'تاريخ غير صالح' });
  const { rows } = await db.query(
    `INSERT INTO med_reminders (patient_id, drug_name, times, end_date)
     VALUES ($1,$2,$3,$4) RETURNING id, drug_name, times, end_date`,
    [req.user.id, String(drug_name).trim().slice(0, 120), [...new Set(t)], end_date || null]);
  res.status(201).json(rows[0]);
}));

router.get('/med-reminders', auth('patient'), wrap(async (req, res) => {
  const { rows } = await db.query(
    'SELECT id, drug_name, times, end_date FROM med_reminders WHERE patient_id = $1 AND active ORDER BY id',
    [req.user.id]);
  res.json(rows);
}));

router.delete('/med-reminders/:id', auth('patient'), wrap(async (req, res) => {
  const r = await db.query(
    'UPDATE med_reminders SET active = false WHERE id::text = $1 AND patient_id = $2 AND active',
    [req.params.id, req.user.id]);
  if (!r.rowCount) return res.status(404).json({ error: 'التذكير غير موجود' });
  res.json({ ok: true });
}));

// ---- Messages sent to the user ----
router.get('/notifications', auth(), wrap(async (req, res) => {
  const { rows } = await db.query(
    'SELECT message, created_at FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 20', [req.user.id]);
  res.json(rows);
}));

module.exports = router;
