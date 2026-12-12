-- Shared accounting reference rows a fresh database needs to save purchase invoices (a payment
-- term is required, VAT is the usual tax). Run by `npm run db:setup` after `prisma db push`, so
-- every deploy that sets up the database has them.
-- Idempotent: a table gets its defaults only while it is empty, so imported or admin-kept rows
-- are never changed or duplicated.

INSERT INTO taxes (id, name, value, created_at, updated_at)
SELECT gen_random_uuid(), 'ضريبة القيمة المضافة', 15, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM taxes);

INSERT INTO payment_terms (id, name, num_days, created_at, updated_at)
SELECT gen_random_uuid(), defaults.name, defaults.num_days, now(), now()
FROM (VALUES ('نقدي', 0), ('صافي 30 يوم', 30)) AS defaults(name, num_days)
WHERE NOT EXISTS (SELECT 1 FROM payment_terms);
