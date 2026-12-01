-- DEV ONLY. Never run on production data.

-- A) Approve the draft terms so the app can read them (the app reads approved_terms only).
-- In real life a pharmacist/doctor reviews each term first.
UPDATE terms
SET status = 'approved',
    reviewed_by = (SELECT id FROM admins ORDER BY id LIMIT 1),
    reviewed_at = now()
WHERE status = 'draft' AND ar IS NOT NULL
  AND EXISTS (SELECT 1 FROM admins);

-- B) A verified test doctor available Sunday-Thursday 08:00-16:00 (account cannot log in).
DO $$
DECLARE uid BIGINT;
BEGIN
  INSERT INTO users (name, email, password_hash, role, status)
  VALUES ('د. تجريبي', 'doctor.test@example.com', '!disabled', 'doctor', 'active')
  ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO uid;

  INSERT INTO doctors (user_id, specialty, city, is_verified)
  VALUES (uid, 'طب عام', 'المسيلة', true)
  ON CONFLICT (user_id) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM doctor_availability WHERE doctor_id = uid) THEN
    INSERT INTO doctor_availability (doctor_id, weekday, start_time, end_time)
    SELECT uid, w, '08:00', '16:00' FROM generate_series(0, 4) AS w;
  END IF;
END $$;
