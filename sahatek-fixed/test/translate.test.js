const assert = require('assert');
const { translate } = require('../src/translate');
const terms = [
  { term_fr: 'comprimé', term_ar: 'قرص', term_darija: 'حبّة' },
  { term_fr: 'après les repas', term_ar: 'بعد الوجبات', term_darija: 'بعد الماكلة' }
];
const r = translate('Doliprane 1 comprime x 3/j apres les repas pendant 5 jours', terms);
assert.strictEqual(r.found.length, 2);
assert.deepStrictEqual(r.dosage, ['1 حبة، 3 مرات في اليوم', 'لمدة 5 أيام']);
assert.deepStrictEqual(r.unknown, ['doliprane']);
console.log('translate OK');
