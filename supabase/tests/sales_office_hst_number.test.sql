-- ============================================================================
-- Tests for SalesOffices.hst_number (the office's HST registration number)
-- Migration: 20261130130000_sales_office_hst_number.sql
-- Spec:      docs/specs/sales-office-hst-number.md (§3)
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/sales_office_hst_number.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- What it pins down:
--   * the column exists and is nullable, and an office that never had one reads null;
--   * an admin writes and reads back a valid number, and may clear it with null;
--   * the check refuses lower case, 14 and 16 characters, a letter among the digits, a digit among
--     the letters, an empty string and a trailing space (23514);
--   * an account manager's update changes nothing (the policy still lets only an admin write).
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(13);

-- ── Fixtures ────────────────────────────────────────────────────────────────

INSERT INTO public."UserStatuses" (id, status)
VALUES ('7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5', 'Inactive')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Plain', 'Admin', 'sohst_admin@test.com', 'clerk_sohst_admin', true, false);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Plain', 'AM', 'sohst_am@test.com', 'clerk_sohst_am', false, false)
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."QboConnections" (display_name, encrypted_token_value)
VALUES ('SOHST conn', '__pending__') RETURNING id AS conn_1 \gset

INSERT INTO public."SalesOffices" (name, quickbook_uuid)
VALUES ('SOHST office', :'conn_1') RETURNING id AS office \gset

-- ═══ The shape ══════════════════════════════════════════════════════════════

SELECT is(
  (SELECT is_nullable FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'SalesOffices' AND column_name = 'hst_number'),
  'YES', 'hst_number exists and is nullable');

SELECT ok(
  (SELECT hst_number IS NULL FROM public."SalesOffices" WHERE id = :'office'),
  'an office that never had a number reads null');

-- ═══ The check (as the database owner, so only the constraint can refuse) ══

SELECT throws_ok(
  format('UPDATE public."SalesOffices" SET hst_number = %L WHERE id = %L', '123456789rt0001', :'office'),
  '23514', NULL, 'lower case letters are refused');
SELECT throws_ok(
  format('UPDATE public."SalesOffices" SET hst_number = %L WHERE id = %L', '123456789RT000', :'office'),
  '23514', NULL, '14 characters are refused');
SELECT throws_ok(
  format('UPDATE public."SalesOffices" SET hst_number = %L WHERE id = %L', '123456789RT00012', :'office'),
  '23514', NULL, '16 characters are refused');
SELECT throws_ok(
  format('UPDATE public."SalesOffices" SET hst_number = %L WHERE id = %L', '12345678ART0001', :'office'),
  '23514', NULL, 'a letter among the nine digits is refused');
SELECT throws_ok(
  format('UPDATE public."SalesOffices" SET hst_number = %L WHERE id = %L', '123456789R10001', :'office'),
  '23514', NULL, 'a digit among the two letters is refused');
SELECT throws_ok(
  format('UPDATE public."SalesOffices" SET hst_number = %L WHERE id = %L', '', :'office'),
  '23514', NULL, 'an empty string is refused (null means no number)');
SELECT throws_ok(
  format('UPDATE public."SalesOffices" SET hst_number = %L WHERE id = %L', '123456789RT000 ', :'office'),
  '23514', NULL, 'a trailing space is refused');

-- ═══ An admin writes ════════════════════════════════════════════════════════

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_sohst_admin')::text, true);

SELECT lives_ok(
  format('UPDATE public."SalesOffices" SET hst_number = %L WHERE id = %L', '123456789RT0001', :'office'),
  'an admin writes a valid number');
SELECT is(
  (SELECT hst_number FROM public."SalesOffices" WHERE id = :'office'),
  '123456789RT0001', 'the admin''s number is stored');
SELECT lives_ok(
  format('UPDATE public."SalesOffices" SET hst_number = NULL WHERE id = %L', :'office'),
  'an admin clears the number with null');

RESET ROLE;
UPDATE public."SalesOffices" SET hst_number = '123456789RT0001' WHERE id = :'office';

-- ═══ An account manager cannot change it ════════════════════════════════════
-- The update is a silent no-op under RLS, so the proof is the read-back with full rights.

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_sohst_am')::text, true);
UPDATE public."SalesOffices" SET hst_number = '999999999ZZ9999' WHERE id = :'office';
RESET ROLE;

SELECT is(
  (SELECT hst_number FROM public."SalesOffices" WHERE id = :'office'),
  '123456789RT0001', 'an account manager''s update changed nothing');

SELECT * FROM finish();
ROLLBACK;
