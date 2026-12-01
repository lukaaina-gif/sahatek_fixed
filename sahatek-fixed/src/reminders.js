const cron = require('node-cron');
const db = require('./db');
const { algiersParts } = require('./time');

// Saves the message and logs it. Replace the console.log with your WhatsApp / SMS call.
async function notify(userId, kind, message, key) {
  const r = await db.query(
    `INSERT INTO notifications (user_id, kind, message, dedupe_key)
     VALUES ($1,$2,$3,$4) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [userId, kind, message, key]);
  if (!r.rowCount) return false;
  const phone = (await db.query('SELECT phone FROM users WHERE id = $1', [userId])).rows[0]?.phone;
  console.log(`[notify ${kind}] user ${userId} (${phone || 'no phone'}): ${message}`);
  return true;
}

async function tick() {
  const { date, time } = algiersParts();

  const meds = await db.query(
    `SELECT id, patient_id, drug_name FROM med_reminders
     WHERE active AND start_date <= $1 AND (end_date IS NULL OR end_date >= $1) AND $2 = ANY(times)`,
    [date, time]);
  for (const m of meds.rows)
    await notify(m.patient_id, 'medication', `حان وقت دواء ${m.drug_name}`, `med-${m.id}-${date}-${time}`);

  const mins = parseInt(process.env.REMINDER_MINUTES_BEFORE || '30', 10);
  const appts = await db.query(
    `SELECT a.id, a.patient_id, a.scheduled_at, u.name AS doctor
     FROM appointments a JOIN users u ON u.id = a.doctor_id
     WHERE a.status = 'confirmed' AND a.reminder_sent_at IS NULL
       AND a.scheduled_at BETWEEN now() AND now() + make_interval(mins => $1)`, [mins]);
  for (const a of appts.rows) {
    await notify(a.patient_id, 'appointment',
      `تذكير: موعدك عند ${a.doctor} على الساعة ${algiersParts(a.scheduled_at).time}`, `appt-${a.id}-reminder`);
    await db.query('UPDATE appointments SET reminder_sent_at = now() WHERE id = $1', [a.id]);
  }
}

function start() {
  cron.schedule('* * * * *', () => tick().catch(e => console.error('reminder error:', e.message)));
  console.log('Reminder scheduler running (every minute)');
}
module.exports = { start, notify };
