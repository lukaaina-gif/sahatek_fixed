// ---- Services tabs ----
const services = [
  { t: "تعريب المصطلحات وترجمة الوصفات",
    p: "افهم ما كتبه الطبيب بالدارجة أو الفصحى.",
    l: ["شرح المصطلحات الطبية بلغة بسيطة", "قراءة الوصفة وتحويلها إلى تعليمات واضحة", "مراجعة المحتوى الطبي قبل اعتماده"] },
  { t: "المواعيد والتذكير",
    p: "احجز موعدك دون طابور.",
    l: ["حجز المواعيد بين المرضى والأطباء", "تذكير بمواعيد الأدوية", "تذكير بالمواعيد الطبية"] },
  { t: "الإحالات والتحاليل",
    p: "انتقل بين الأطباء والمخابر بسهولة.",
    l: ["إحالة المريض إلى طبيب آخر", "استلام التحاليل في ملفك", "شرح نتائج التحاليل بلغة مبسطة"] },
  { t: "مجتمع المرضى",
    p: "لست وحدك في تجربتك الصحية.",
    l: ["دردشة بين المرضى", "تبادل الخبرات والدعم"] },
  { t: "استشارات الطبيب",
    p: "استشارة مباشرة بين الطبيب والمريض، على غرار ZocDoc.",
    l: ["البحث عن الطبيب المناسب", "حجز استشارة بسهولة", "تواصل مباشر مع الطبيب"] }
];
const tabs = [...document.querySelectorAll('[role="tab"]')];
const panel = document.getElementById('panel');
function show(i) {
  tabs.forEach((b, n) => b.setAttribute('aria-selected', n === i));
  const s = services[i];
  document.getElementById('p-title').textContent = s.t;
  document.getElementById('p-text').textContent = s.p;
  document.getElementById('p-list').innerHTML = s.l.map(x => `<li>${x}</li>`).join('');
  panel.setAttribute('aria-labelledby', tabs[i].id);
}
tabs.forEach((b, i) => b.addEventListener('click', () => show(i)));
show(0);

// ---- Chat demo ----
const chat = document.getElementById('chat');
const quick = document.getElementById('quick');
function say(text, who) {
  const d = document.createElement('div');
  d.className = 'bubble ' + who;
  d.textContent = text;
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
}
function options(list) {
  quick.innerHTML = '';
  list.forEach(o => {
    const b = document.createElement('button');
    b.textContent = o.label;
    b.addEventListener('click', () => { say(o.label, 'me'); setTimeout(o.next, 450); });
    quick.appendChild(b);
  });
}
function start() {
  say('مرحبا! كيفاش نقدر نعاونك؟', 'bot');
  options([
    { label: 'حجز موعد', next: book },
    { label: 'شرح وصفة', next: recipe },
    { label: 'نتائج التحاليل', next: lab }
  ]);
}
function again() { options([{ label: 'ابدأ من جديد', next: () => { chat.innerHTML = ''; start(); } }]); }
function book() {
  say('اختار الوقت المناسب لك.', 'bot');
  options(['09:00', '10:30', '14:00'].map(t => ({
    label: t,
    next: () => { say(`تم حجز موعدك على ${t}. نفكرك قبل الموعد.`, 'bot'); again(); }
  })));
}
function recipe() {
  say('ابعثلي تصويرة الوصفة.', 'bot');
  options([{ label: 'أرسل الصورة', next: () => {
    say('حبة وحدة، ثلاث مرات في اليوم، بعد الماكلة. نذكرك في كل مرة.', 'bot'); again();
  } }]);
}
function lab() {
  say('نتائجك وصلت من المخبر. نشرحلك ولا نبعثها لطبيبك؟', 'bot');
  options([
    { label: 'اشرحها لي', next: () => { say('النتائج في المعدل الطبيعي. ننصحك تعرضها على طبيبك للتأكد.', 'bot'); again(); } },
    { label: 'أرسلها لطبيبي', next: () => { say('تم إرسال النتائج إلى طبيبك.', 'bot'); again(); } }
  ]);
}
start();

// ---- Join form ----
document.getElementById('form').addEventListener('submit', e => {
  e.preventDefault();
  const v = document.getElementById('who').value.trim();
  const ok = /^\S+@\S+\.\S+$/.test(v) || /^[+\d][\d\s-]{7,}$/.test(v);
  const msg = document.getElementById('msg');
  msg.textContent = ok ? 'شكرًا، سنتواصل معك قريبًا.' : 'أدخل بريدًا إلكترونيًا أو رقم هاتف صحيحًا.';
  // TODO: send the value to your backend (e.g. fetch('/api/join', {...}))
});
