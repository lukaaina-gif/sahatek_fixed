const $ = s => document.querySelector(s);
const TZ = 'Africa/Algiers';
let token = sessionStorage.getItem('tok');
let chosen = null;

async function api(url, opt = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(url, { ...opt, headers });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && token) { logout(); }
  if (!r.ok) throw new Error(j.error || 'حدث خطأ');
  return j;
}
const hhmm = iso => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const full = iso => new Intl.DateTimeFormat('ar-DZ-u-nu-latn', { timeZone: TZ, dateStyle: 'full', timeStyle: 'short' }).format(new Date(iso));
function say(sel, text, ok) { const el = $(sel); el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'err'); }
function li(text, onDelete) {
  const el = document.createElement('li');
  const s = document.createElement('span'); s.textContent = text; el.appendChild(s);
  if (onDelete) { const b = document.createElement('button'); b.textContent = 'إلغاء'; b.onclick = onDelete; el.appendChild(b); }
  return el;
}
function fill(sel, rows, build) {
  const ul = $(sel); ul.innerHTML = '';
  if (!rows.length) return ul.appendChild(li('لا يوجد شيء بعد.'));
  rows.forEach(r => ul.appendChild(build(r)));
}

// ---------- Arabization ----------
$('#go-ar').onclick = async () => {
  try {
    const d = await api('/api/arabize', { method: 'POST', body: JSON.stringify({ text: $('#rx').value }) });
    $('#ar-out').hidden = false; $('#ar-empty').hidden = true;
    $('#ar-text').textContent = d.annotated;
    $('#ar-dose').replaceChildren(...d.dosage.map(x => li(x)));
    $('#ar-meds').replaceChildren(...d.medicines.map(m =>
      li([m.name, m.generic_name, m.form, m.strength].filter(Boolean).join(' | '))));
    const dl = $('#ar-terms'); dl.replaceChildren();
    d.found.forEach(t => {
      const dt = document.createElement('dt'); dt.textContent = t.term_fr;
      const dd = document.createElement('dd');
      dd.textContent = [t.term_ar, t.term_darija, t.explanation_ar].filter(Boolean).join(' — ');
      dl.append(dt, dd);
    });
    $('#ar-unknown').textContent = d.unknown.length
      ? 'كلمات لم نعرفها بعد وأرسلناها للمراجعة: ' + d.unknown.join('، ') : '';
    say('#ar-msg', d.found.length || d.dosage.length || d.medicines.length ? '' : 'لم نجد مصطلحات مطابقة في القاموس بعد.');
  } catch (e) { say('#ar-msg', e.message); }
};

// ---------- Login / register ----------
function render() {
  $('#login-box').hidden = !!token;
  $('#member').hidden = !token;
  $('#who').textContent = token ? sessionStorage.getItem('name') || '' : '';
  $('#userbox').hidden = !token;
  if (token) { loadDoctors(); loadMine(); loadMeds(); }
}
function logout() { token = null; sessionStorage.clear(); render(); }
function saved(d) { token = d.token; sessionStorage.setItem('tok', token); sessionStorage.setItem('name', d.name || ''); render(); }

$('#show-reg').onclick = () => {
  const toRegister = $('#reg').hidden;
  $('#reg').hidden = !toRegister; $('#go-reg').hidden = !toRegister; $('#go-login').hidden = toRegister;
  $('#show-reg').textContent = toRegister ? 'لديك حساب؟ سجّل الدخول' : 'ليس لديك حساب؟ سجّل الآن';
};
$('#go-login').onclick = async () => {
  try { saved(await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: $('#email').value, password: $('#pass').value }) })); }
  catch (e) { say('#login-msg', e.message); }
};
$('#go-reg').onclick = async () => {
  try {
    saved(await api('/api/auth/register', { method: 'POST', body: JSON.stringify({
      name: $('#rname').value, email: $('#email').value, phone: $('#rphone').value, password: $('#pass').value }) }));
  } catch (e) { say('#login-msg', e.message); }
};
$('#go-out').onclick = logout;

// ---------- Appointments ----------
const today = new Date().toISOString().slice(0, 10);
$('#day').min = today; $('#day').value = today;

async function loadDoctors() {
  try {
    const ds = await api('/api/doctors');
    $('#doc').replaceChildren(...ds.map(d => new Option(`${d.full_name}${d.specialty ? ' - ' + d.specialty : ''}`, d.id)));
    if (!ds.length) say('#ap-msg', 'لا يوجد أطباء متاحون بعد.');
  } catch (e) { say('#ap-msg', e.message); }
}

$('#go-slots').onclick = async () => {
  try {
    chosen = null; $('#slots').replaceChildren();
    const { slots } = await api(`/api/doctors/${$('#doc').value}/slots?date=${$('#day').value}`);
    if (!slots.length) return say('#ap-msg', 'لا توجد أوقات متاحة في هذا اليوم.');
    say('#ap-msg', '', true);
    slots.forEach(s => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = hhmm(s); b.setAttribute('aria-pressed', 'false');
      b.onclick = () => {
        chosen = s;
        $('#slots').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      };
      $('#slots').appendChild(b);
    });
  } catch (e) { say('#ap-msg', e.message); }
};

$('#go-book').onclick = async () => {
  try {
    if (!chosen) throw new Error('اختر وقتًا من الأوقات المتاحة');
    await api('/api/appointments', { method: 'POST', body: JSON.stringify({
      doctor_id: $('#doc').value, starts_at: chosen, reason: $('#reason').value }) });
    say('#ap-msg', 'تم حجز موعدك. سنذكّرك قبل الموعد.', true);
    chosen = null; $('#slots').replaceChildren(); loadMine();
  } catch (e) { say('#ap-msg', e.message); }
};

async function loadMine() {
  try {
    fill('#mine', await api('/api/appointments'), a => li(`${a.doctor} - ${full(a.scheduled_at)}`, async () => {
      await api('/api/appointments/' + a.id, { method: 'DELETE' }); loadMine();
    }));
  } catch (e) { say('#ap-msg', e.message); }
}

// ---------- Medication reminders ----------
async function loadMeds() {
  try {
    fill('#meds', await api('/api/med-reminders'), m => li(`${m.drug_name} - ${m.times.join(' ، ')}`, async () => {
      await api('/api/med-reminders/' + m.id, { method: 'DELETE' }); loadMeds();
    }));
  } catch (e) { say('#med-msg', e.message); }
}
$('#go-med').onclick = async () => {
  try {
    const times = $('#times').value.split(/[,،\s]+/).filter(Boolean);
    await api('/api/med-reminders', { method: 'POST', body: JSON.stringify({
      drug_name: $('#drug').value, times, end_date: $('#until').value || null }) });
    say('#med-msg', 'تم تفعيل التذكير.', true); loadMeds();
  } catch (e) { say('#med-msg', e.message); }
};

// ---------- Notifications ----------
$('#go-notes').onclick = async () => {
  try { fill('#notes', await api('/api/notifications'), n => li(`${n.message} (${full(n.created_at)})`)); }
  catch (e) { say('#ap-msg', e.message); }
};

render();

// ---------- UI shell: tabs, example, busy buttons ----------
function showTab(name) {
  if (name !== 'ar' && name !== 'ap') name = 'ar';
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== 'view-' + name; });
  document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
}
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));
showTab(location.hash.slice(1));

$('#ex').onclick = () => { $('#rx').value = 'Paracétamol 1 cp x 3/j après les repas pendant 5 jours'; $('#rx').focus(); };

// Disable a button and show a spinner while its async handler runs
['go-ar', 'go-login', 'go-reg', 'go-slots', 'go-book', 'go-med', 'go-notes'].forEach(id => {
  const b = document.getElementById(id), h = b.onclick;
  b.onclick = async e => {
    b.disabled = true; b.classList.add('busy');
    try { await h(e); } finally { b.disabled = false; b.classList.remove('busy'); }
  };
});
