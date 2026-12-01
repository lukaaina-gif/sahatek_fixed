# صحتك | Sahatek: التعريب والمواعيد

## الهيكل
```
sahatek/
├── server.js            # Express + الجدولة
├── src/                 # db, auth, time, translate, reminders, routes/
├── public/              # واجهة الخدمتين (تعريب + مواعيد)
├── landing/             # الصفحة التعريفية  → /landing
├── sql/                 # services_v1.sql, medicines_seed_1..3.sql, dev_sample_data.sql
├── scripts/import_medicines.py
└── test/translate.test.js
```

## ترتيب تشغيل SQL في Neon
1. `schema_v1.sql` ثم `terminology_v1.sql` ثم `terminology_seed.sql` (عندك أصلًا، مأخوذة من ملفاتك).
2. `sql/services_v1.sql` (جداول التذكير والإشعارات وأعمدة الأدوية).
3. `sql/medicines_seed_1.sql` ثم 2 ثم 3 (5381 دواءً).
4. للتجربة فقط: `sql/dev_sample_data.sql` (يعتمد المصطلحات المسودة ويضيف طبيبًا تجريبيًا).

## التشغيل
```bash
cp .env.example .env      # ضع DATABASE_URL و JWT_SECRET
npm install
npm test
npm start                 # http://localhost:3000
```
