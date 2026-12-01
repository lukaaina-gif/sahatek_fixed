const router = require('express').Router();
const db = require('../db');
const { optional } = require('../auth');
const { translate } = require('../translate');

// POST /api/arabize  { text: "Paracétamol 1 cp x 3/j après les repas" }
// Reads approved_terms only (draft terms never reach patients), and the medicines table.
router.post('/', optional, async (req, res) => {
  const text = String(req.body.text || '').slice(0, 5000);
  if (!text.trim()) return res.status(400).json({ error: 'أدخل نص الوصفة' });
  try {
    const { rows } = await db.query('SELECT fr, ar, ar_simple, dz, definition FROM approved_terms');
    const terms = rows.map(r => ({
      term_fr: r.fr, term_ar: r.ar_simple || r.ar, term_darija: r.dz, explanation_ar: r.definition
    }));
    const out = translate(text, terms);

    // Brand names found in the national medicines list
    const words = [...new Set((text.match(/[\p{L}][\p{L}\d-]{2,}/gu) || []).map(w => w.toLowerCase()))].slice(0, 60);
    const meds = words.length ? (await db.query(
      `SELECT name, generic_name, form, strength FROM medicines
       WHERE is_active AND lower(name) = ANY($1) ORDER BY name LIMIT 20`, [words])).rows : [];
    const known = new Set(meds.map(m => m.name.toLowerCase()));

    // Words nobody knew yet go to the review box (term_suggestions)
    const unknown = out.unknown.filter(w => !known.has(w)).slice(0, 10);
    for (const w of unknown) {
      await db.query(
        `INSERT INTO term_suggestions (text, lang, context, suggested_by)
         SELECT $1, 'fr', 'prescription', $2
         WHERE NOT EXISTS (SELECT 1 FROM term_suggestions WHERE lower(text) = $1 AND status = 'new')`,
        [w.slice(0, 60), req.user?.id || null]);
    }
    res.json({ annotated: out.annotated, found: out.found, dosage: out.dosage, medicines: meds, unknown });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'خطأ في الخادم' });
  }
});
module.exports = router;
