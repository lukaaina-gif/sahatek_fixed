-- Run AFTER schema_v1.sql and terminology_v1.sql (it needs users, patients, medicines).
-- Adds only what the appointments / reminders / medicines features need.

-- 1) Medicines: extra columns used by the national nomenclature import
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS manufacturer TEXT;
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS registration_number TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_medicines_reg
  ON medicines (registration_number) WHERE registration_number IS NOT NULL;

-- 2) Medication reminders / تذكير بالأدوية
CREATE TABLE IF NOT EXISTS med_reminders (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(user_id) ON DELETE CASCADE,
  drug_name  TEXT NOT NULL,
  times      TEXT[] NOT NULL CHECK (cardinality(times) > 0),   -- e.g. {08:00,20:00}
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date   DATE,
  active     BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_med_reminders_active ON med_reminders (active) WHERE active;

-- 3) Messages sent to users (WhatsApp later) / الإشعارات المرسلة
CREATE TABLE IF NOT EXISTS notifications (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('appointment', 'medication')),
  message    TEXT NOT NULL,
  dedupe_key TEXT UNIQUE,                 -- stops the same reminder being sent twice
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, id DESC);
