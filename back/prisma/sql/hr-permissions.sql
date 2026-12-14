-- The permission tree an owner grants to an employee with dashboard access (HR > employees > add,
-- step 6): one main department per group of the owner dashboard's sidebar, one sub department per
-- page, and the view / add / edit / delete permission of each page, named `<verb>_<page>`
-- (`show_hr_employees`) with the employees' guard. Run by `npm run db:setup` after
-- `prisma db push`, so every database that is set up (the test server's deploys included) has it.
-- Idempotent: a row is only added when missing (departments by name, permissions by name and
-- guard), so rows kept by an admin are never changed or duplicated.
-- Order: the API lists main departments newest first and the rest oldest first, so the created
-- times follow the sidebar.

DROP TABLE IF EXISTS pg_temp.permission_tree;
CREATE TEMP TABLE permission_tree AS
SELECT * FROM (VALUES
  (1, 'مساحة المالك', 1, 'الحجوزات', 'bookings'),
  (1, 'مساحة المالك', 2, 'العقارات والوحدات', 'properties'),
  (1, 'مساحة المالك', 3, 'شروط العقارات', 'terms'),
  (1, 'مساحة المالك', 4, 'العقود', 'contracts'),
  (1, 'مساحة المالك', 5, 'التقويم', 'calendar'),
  (1, 'مساحة المالك', 6, 'العملاء', 'customers'),
  (2, 'الأسعار', 1, 'قائمة الأسعار', 'prices'),
  (2, 'الأسعار', 2, 'أكواد الخصم', 'coupons'),
  (2, 'الأسعار', 3, 'العروض', 'offers'),
  (2, 'الأسعار', 4, 'الصفقات', 'deals'),
  (3, 'التقييمات', 1, 'تقييم العقارات', 'unit_reviews'),
  (3, 'التقييمات', 2, 'تقييم التجارب', 'experience_reviews'),
  (4, 'الموارد البشرية', 1, 'الموظفين', 'hr_employees'),
  (4, 'الموارد البشرية', 2, 'المكافآت', 'hr_bonuses'),
  (4, 'الموارد البشرية', 3, 'الخصومات', 'hr_deductions'),
  (4, 'الموارد البشرية', 4, 'الحضور', 'hr_attendance'),
  (4, 'الموارد البشرية', 5, 'السلف', 'hr_advances'),
  (4, 'الموارد البشرية', 6, 'التأمينات الاجتماعية', 'hr_insurance'),
  (4, 'الموارد البشرية', 7, 'المستحقات', 'hr_entitlements'),
  (4, 'الموارد البشرية', 8, 'الرواتب', 'hr_salaries'),
  (4, 'الموارد البشرية', 9, 'الإعدادات', 'hr_settings'),
  (5, 'المحاسبة', 1, 'القيود اليدوية', 'journal_entries'),
  (5, 'المحاسبة', 2, 'المشتريات', 'purchases'),
  (5, 'المحاسبة', 3, 'العهدة', 'custody'),
  (5, 'المحاسبة', 4, 'الموردون', 'suppliers'),
  (6, 'الفواتير الالكترونية', 1, 'الفواتير الالكترونية', 'e_invoices'),
  (6, 'الفواتير الالكترونية', 2, 'الحسابات البنكية', 'bank_accounts'),
  (7, 'المخزون', 1, 'المستودعات', 'warehouses')
) AS tree(main_order, main_name, sub_order, sub_name, page);

INSERT INTO main_departments (id, name_main_department, created_at, updated_at)
SELECT gen_random_uuid(), m.main_name, now() - m.main_order * interval '1 second', now()
FROM (SELECT DISTINCT main_order, main_name FROM permission_tree) AS m
WHERE NOT EXISTS (
  SELECT 1 FROM main_departments d WHERE d.name_main_department = m.main_name
);

INSERT INTO sub_departments (id, name_sub_department, main_department_id, created_at, updated_at)
SELECT gen_random_uuid(), t.sub_name, d.id, now() + t.sub_order * interval '1 second', now()
FROM permission_tree t
JOIN LATERAL (
  SELECT id FROM main_departments
  WHERE name_main_department = t.main_name
  ORDER BY created_at
  LIMIT 1
) AS d ON true
WHERE NOT EXISTS (
  SELECT 1 FROM sub_departments s
  WHERE s.name_sub_department = t.sub_name AND s.main_department_id = d.id
);

INSERT INTO permissions (id, name, guard_name, sub_department_id, created_at, updated_at)
SELECT gen_random_uuid(), v.verb || '_' || t.page, 'api_employees', s.id,
  now() + v.verb_order * interval '1 second', now()
FROM permission_tree t
JOIN LATERAL (
  SELECT id FROM main_departments
  WHERE name_main_department = t.main_name
  ORDER BY created_at
  LIMIT 1
) AS d ON true
JOIN LATERAL (
  SELECT id FROM sub_departments
  WHERE name_sub_department = t.sub_name AND main_department_id = d.id
  ORDER BY created_at
  LIMIT 1
) AS s ON true
CROSS JOIN (VALUES (1, 'show'), (2, 'add'), (3, 'edit'), (4, 'delete')) AS v(verb_order, verb)
ON CONFLICT (name, guard_name) DO NOTHING;

DROP TABLE IF EXISTS pg_temp.permission_tree;
