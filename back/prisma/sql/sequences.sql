-- Readable IDs (`unique_id`). Idempotent: safe to run again on an empty or an existing database.
-- Run before `prisma db push`: the `unique_id` column defaults call withu_readable_id().
-- After a data import, move each sequence past the imported values (see docs/db/mapping.md).

-- prefix || next sequence value, left-padded with zeros to at least `width` digits.
-- Unlike the old MySQL trigger (LPAD), a longer number is never truncated.
CREATE OR REPLACE FUNCTION withu_readable_id(prefix text, seq regclass, width integer)
RETURNS text
LANGUAGE sql
VOLATILE
AS $$
  SELECT prefix || lpad(n, greatest(width, length(n)), '0')
  FROM (SELECT nextval(seq)::text AS n) AS next_value
$$;

-- Sequences, one per table with a `unique_id` column (grouped by schema file).

-- accounting.prisma
CREATE SEQUENCE IF NOT EXISTS account_trees_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS account_type_trees_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS journals_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS journals_easies_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS cost_centers_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS taxes_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS payment_terms_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS financial_bonds_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS accounting_invoices_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS product_invoices_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS bill_payments_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS creditor_notices_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS pledges_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS data_pledges_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS fixed_assets_categories_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS fixed_assets_unique_id_seq;

-- auth.prisma
CREATE SEQUENCE IF NOT EXISTS users_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS admins_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS user_ordinaries_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS main_departments_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS sub_departments_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS permissions_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS notifications_unique_id_seq;

-- catalog.prisma
CREATE SEQUENCE IF NOT EXISTS properties_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS property_locations_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS units_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS unit_categories_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS unit_types_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS unit_main_infos_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS unit_main_descriptions_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS type_hostings_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS reservation_types_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS entry_methods_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS all_features_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS exceptions_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS images_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS prices_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS price_last_weeks_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS long_prices_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS services_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS blocked_dates_unique_id_seq;

-- chat.prisma
CREATE SEQUENCE IF NOT EXISTS chats_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS chat_participants_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS messages_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS units_chats_unique_id_seq;

-- cms.prisma
CREATE SEQUENCE IF NOT EXISTS banners_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS pages_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS menus_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS footers_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS groups_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS social_media_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS items_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS cities_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS languages_translations_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS banks_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS reason_complaints_unique_id_seq;

-- einvoice.prisma
CREATE SEQUENCE IF NOT EXISTS electronic_invoices_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS electronic_invoice_products_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS creditor_e_invoices_unique_id_seq;

-- experiences.prisma
CREATE SEQUENCE IF NOT EXISTS experiences_categories_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS category_children_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS exciting_experiences_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS experience_locations_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS experiences_features_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS experiences_exceptions_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS languages_unique_id_seq;

-- finance.prisma
CREATE SEQUENCE IF NOT EXISTS account_statements_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS payments_to_delivered_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS payments_due_to_lessors_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS payment_methods_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS way_receive_amounts_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS bank_accounts_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS business_tenants_unique_id_seq;

-- hr.prisma
CREATE SEQUENCE IF NOT EXISTS employee_types_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS employees_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS settings_hr_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS employee_rewards_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS social_insurance_plans_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS employee_discounts_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS salary_settings_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS employee_attendances_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS advances_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS end_of_service_benefits_unique_id_seq;

-- pricing.prisma
CREATE SEQUENCE IF NOT EXISTS coupons_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS offers_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS deals_unique_id_seq;

-- reservations.prisma
CREATE SEQUENCE IF NOT EXISTS reservations_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS reserved_units_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS contracts_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS terms_conditions_users_unique_id_seq;

-- social.prisma
CREATE SEQUENCE IF NOT EXISTS favorites_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS unit_reviews_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS business_reviews_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS comments_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS unit_complaints_unique_id_seq;

-- warehouse.prisma
CREATE SEQUENCE IF NOT EXISTS ware_houses_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS product_categories_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS product_brands_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS product_units_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS suppliers_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS products_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS products_combined_unique_id_seq;
CREATE SEQUENCE IF NOT EXISTS stockings_unique_id_seq;
