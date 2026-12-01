-- Lookup rows the backend seed does not create, so every wizard step has choices (test data only).
INSERT INTO unit_main_descriptions (id, name, description, updated_at)
SELECT gen_random_uuid(), v.name, v.description, now()
FROM (VALUES ('Quiet', 'A calm place'), ('Family friendly', 'Good for families')) AS v(name, description)
WHERE NOT EXISTS (SELECT 1 FROM unit_main_descriptions d WHERE d.name = v.name);

INSERT INTO long_prices (id, key, name, description, long_price, num_day, type, updated_at)
VALUES
  (gen_random_uuid(), 'E2E_WEEK', 'Weekly discount', 'Stays of 7 nights or more', 0, 7, 'day', now()),
  (gen_random_uuid(), 'E2E_MONTH', 'Monthly discount', 'Stays of 30 nights or more', 0, 30, 'day', now())
ON CONFLICT (key) DO NOTHING;
