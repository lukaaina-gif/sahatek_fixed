// Pure logic, no DB: matches dictionary terms inside a prescription text.
// terms: [{ term_fr, term_ar, term_darija }]
const base = s => s.split('').map(c => c.normalize('NFD')[0]).join('').toLowerCase(); // same length, accents removed
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const IGNORE = new Set(['pendant', 'jours', 'jour', 'fois', 'avec', 'sans', 'dans', 'pour', 'tous', 'toutes', 'les', 'des', 'une']);

function dosage(text) {
  const t = base(text), out = [];
  let m;
  const a = /(\d+(?:[.,]\d+)?)\s*(?:cp|comprimes?|gelules?|gel|sachets?)\s*[x×*]\s*(\d+)\s*(?:\/|par)\s*j(?:ours?)?/g;
  while ((m = a.exec(t))) out.push(`${m[1]} حبة، ${m[2]} مرات في اليوم`);
  const b = /(\d+)\s*fois\s*(?:par|\/)\s*jour/g;
  while ((m = b.exec(t))) out.push(`${m[1]} مرات في اليوم`);
  const c = /pendant\s+(\d+)\s+jours?/g;
  while ((m = c.exec(t))) out.push(`لمدة ${m[1]} أيام`);
  return out;
}

function translate(text, terms) {
  const norm = base(text), used = [], found = new Map();
  const sorted = [...terms].sort((x, y) => y.term_fr.length - x.term_fr.length);
  for (const t of sorted) {
    const re = new RegExp('(?<![\\p{L}\\d])' + esc(base(t.term_fr)) + '(?![\\p{L}\\d])', 'gu');
    let m;
    while ((m = re.exec(norm))) {
      const s = m.index, e = s + m[0].length;
      if (used.some(r => s < r.e && e > r.s)) continue;
      used.push({ s, e, t });
      found.set(t.term_fr, t);
    }
  }
  used.sort((a, b) => a.s - b.s);
  let out = '', pos = 0;
  for (const { s, e, t } of used) {
    const alt = t.term_darija && t.term_darija !== t.term_ar ? ` (${t.term_darija})` : '';
    out += text.slice(pos, s) + t.term_ar + alt;
    pos = e;
  }
  out += text.slice(pos);

  // Latin words (4+ letters) not covered by any term: candidates for the dictionary
  const unknown = [];
  const w = /[a-z]{4,}/g;
  let k;
  while ((k = w.exec(norm))) {
    const s = k.index, e = s + k[0].length;
    if (IGNORE.has(k[0]) || used.some(r => s < r.e && e > r.s)) continue;
    if (!unknown.includes(k[0])) unknown.push(k[0]);
  }
  return { annotated: out, found: [...found.values()], dosage: dosage(text), unknown };
}
module.exports = { translate };
