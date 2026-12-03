-- ============================================================================
-- Tests for the Accountant ROI tab: accountants read repairs and their services
-- Migration: 20261201120000_accountant_roi_read_access.sql
-- Spec:      docs/specs/accountant-roi-01-access.md (§2.4)
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/accountant_roi_read_access.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- Two kinds of refusal, and the test tells them apart:
--   * an INSERT that RLS refuses RAISES 42501 — asserted with throws_ok;
--   * an UPDATE or DELETE that RLS filters out RAISES NOTHING: it matches no row — asserted as
--     "0 rows affected", and the rows are read back afterwards, because an update that was filtered
--     out proves nothing about the row on its own.
--
-- What it pins down:
--   * an accountant-only user reads one MaintenanceEvents row, one MaintenanceLineItems row and one
--     DriverPayRanges row;
--   * the same user cannot insert, update or delete a repair or one of its services, and the rows
--     are unchanged afterwards;
--   * an inactive accountant, a developer, a driver and a user with no role read none of the two
--     maintenance tables;
--   * an admin, an account manager, a viewer and a maintainer still read them (nothing was taken
--     away);
--   * an account manager still writes them; a viewer still cannot, and the rows are unchanged.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(38);

-- Rows affected by a statement, run as the current (RLS-bound) role.
CREATE FUNCTION public.test_rows_affected(q text) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  EXECUTE q;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────

-- The user under test: an active accountant and nothing else.
INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Roi', 'Acct', 'roi_acct@test.com', 'clerk_roi_acct', false, false)
RETURNING id AS user_acct \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_acct', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Roi', 'AcctOff', 'roi_acct_off@test.com', 'clerk_roi_acct_off', false, false)
RETURNING id AS user_acct_off \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_acct_off', false);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Roi', 'Dev', 'roi_dev@test.com', 'clerk_roi_dev', false, false)
RETURNING id AS user_dev \gset
INSERT INTO public."Developers" (user_uuid, is_active) VALUES (:'user_dev', true);

-- A driver: a Users row with a Drivers row and no role. It owns the pay band.
INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Roi', 'Driver', 'roi_driver@test.com', 'clerk_roi_driver', false, false)
RETURNING id AS user_driver \gset
INSERT INTO public."Drivers" (user_uuid, is_active) VALUES (:'user_driver', true)
RETURNING id AS driver_row \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Roi', 'NoRole', 'roi_norole@test.com', 'clerk_roi_norole', false, false)
RETURNING id AS user_norole \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Roi', 'Admin', 'roi_admin@test.com', 'clerk_roi_admin', true, false)
RETURNING id AS user_admin \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Roi', 'AM', 'roi_am@test.com', 'clerk_roi_am', false, false)
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Roi', 'Viewer', 'roi_viewer@test.com', 'clerk_roi_viewer', false, true)
RETURNING id AS user_viewer \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Roi', 'Maint', 'roi_maint@test.com', 'clerk_roi_maint', false, false)
RETURNING id AS user_maint \gset
INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (:'user_maint', true);

-- One bleacher, one repair with one service, and one pay band.
INSERT INTO public."Bleachers" (bleacher_number, bleacher_rows, bleacher_seats)
VALUES (9961, 10, 100) RETURNING id AS bleacher \gset

INSERT INTO public."MaintenanceEvents" (event_name, event_start, event_end, cost_cents, notes)
VALUES ('ROI probe repair', '2026-11-01', '2026-11-01', 1000, 'ROI probe')
RETURNING id AS repair \gset

INSERT INTO public."MaintenanceLineItems" (maintenance_event_uuid, bleacher_uuid, severity, labor_cents)
VALUES (:'repair', :'bleacher', 'minor', 1000)
RETURNING id AS repair_line \gset

INSERT INTO public."DriverPayRanges" (driver_uuid, min_value, max_value, rate)
VALUES (:'driver_row', 0, 100, 1.5)
RETURNING id AS pay_band \gset

-- ═══ THE ACCOUNTANT: reads, and cannot write ═════════════════════════════════

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_acct')::text, true);

SELECT is((SELECT count(*)::int FROM public."MaintenanceEvents" WHERE id = :'repair'), 1,
  'an accountant can read a repair');
SELECT is((SELECT count(*)::int FROM public."MaintenanceLineItems" WHERE id = :'repair_line'), 1,
  'an accountant can read a service of a repair');
SELECT is((SELECT count(*)::int FROM public."DriverPayRanges" WHERE id = :'pay_band'), 1,
  'an accountant can read a driver pay band');

SELECT throws_ok(
  $$INSERT INTO public."MaintenanceEvents" (event_name, event_start, event_end)
    VALUES ('ROI intruder repair', '2026-11-02', '2026-11-02')$$,
  '42501', NULL, 'an accountant cannot insert a repair');
SELECT throws_ok(
  format($$INSERT INTO public."MaintenanceLineItems" (maintenance_event_uuid, bleacher_uuid, severity, labor_cents)
           VALUES (%L, %L, 'minor', 5)$$, :'repair', :'bleacher'),
  '42501', NULL, 'an accountant cannot insert a service');

SELECT is(
  public.test_rows_affected(format($$UPDATE public."MaintenanceEvents" SET notes = 'ROI intruder' WHERE id = %L$$, :'repair')),
  0, 'an accountant updates no repair');
SELECT is(
  public.test_rows_affected(format($$UPDATE public."MaintenanceLineItems" SET labor_cents = 1 WHERE id = %L$$, :'repair_line')),
  0, 'an accountant updates no service');
SELECT is(
  public.test_rows_affected(format($$DELETE FROM public."MaintenanceEvents" WHERE id = %L$$, :'repair')),
  0, 'an accountant deletes no repair');
SELECT is(
  public.test_rows_affected(format($$DELETE FROM public."MaintenanceLineItems" WHERE id = %L$$, :'repair_line')),
  0, 'an accountant deletes no service');

RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public."MaintenanceEvents"
    WHERE id = :'repair' AND notes = 'ROI probe' AND deleted = false AND cost_cents = 1000),
  1, 'the repair is unchanged after the accountant''s refused writes');
SELECT is(
  (SELECT count(*)::int FROM public."MaintenanceLineItems"
    WHERE id = :'repair_line' AND labor_cents = 1000 AND deleted = false),
  1, 'the service is unchanged after the accountant''s refused writes');

-- ═══ NO ACCESS: an inactive accountant, a developer, a driver, a user with no role ═══

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_acct_off')::text, true);
SELECT is((SELECT count(*)::int FROM public."MaintenanceEvents" WHERE id = :'repair'), 0,
  'an inactive accountant reads no repair');
SELECT is((SELECT count(*)::int FROM public."MaintenanceLineItems" WHERE id = :'repair_line'), 0,
  'an inactive accountant reads no service');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_dev')::text, true);
SELECT is((SELECT count(*)::int FROM public."MaintenanceEvents" WHERE id = :'repair'), 0,
  'a developer reads no repair');
SELECT is((SELECT count(*)::int FROM public."MaintenanceLineItems" WHERE id = :'repair_line'), 0,
  'a developer reads no service');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_driver')::text, true);
SELECT is((SELECT count(*)::int FROM public."MaintenanceEvents" WHERE id = :'repair'), 0,
  'a driver reads no repair');
SELECT is((SELECT count(*)::int FROM public."MaintenanceLineItems" WHERE id = :'repair_line'), 0,
  'a driver reads no service');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_norole')::text, true);
SELECT is((SELECT count(*)::int FROM public."MaintenanceEvents" WHERE id = :'repair'), 0,
  'a user with no role reads no repair');
SELECT is((SELECT count(*)::int FROM public."MaintenanceLineItems" WHERE id = :'repair_line'), 0,
  'a user with no role reads no service');

-- ═══ NOTHING WAS TAKEN AWAY: admin, account manager, viewer, maintainer still read ═══

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_admin')::text, true);
SELECT is((SELECT count(*)::int FROM public."MaintenanceEvents" WHERE id = :'repair'), 1,
  'an admin still reads a repair');
SELECT is((SELECT count(*)::int FROM public."MaintenanceLineItems" WHERE id = :'repair_line'), 1,
  'an admin still reads a service');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_am')::text, true);
SELECT is((SELECT count(*)::int FROM public."MaintenanceEvents" WHERE id = :'repair'), 1,
  'an account manager still reads a repair');
SELECT is((SELECT count(*)::int FROM public."MaintenanceLineItems" WHERE id = :'repair_line'), 1,
  'an account manager still reads a service');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_viewer')::text, true);
SELECT is((SELECT count(*)::int FROM public."MaintenanceEvents" WHERE id = :'repair'), 1,
  'a viewer still reads a repair');
SELECT is((SELECT count(*)::int FROM public."MaintenanceLineItems" WHERE id = :'repair_line'), 1,
  'a viewer still reads a service');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_maint')::text, true);
SELECT is((SELECT count(*)::int FROM public."MaintenanceEvents" WHERE id = :'repair'), 1,
  'a maintainer still reads a repair');
SELECT is((SELECT count(*)::int FROM public."MaintenanceLineItems" WHERE id = :'repair_line'), 1,
  'a maintainer still reads a service');

-- ═══ AN ACCOUNT MANAGER STILL WRITES ═════════════════════════════════════════

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_am')::text, true);
SELECT lives_ok(
  $$INSERT INTO public."MaintenanceEvents" (event_name, event_start, event_end)
    VALUES ('ROI AM repair', '2026-11-03', '2026-11-03')$$,
  'an account manager can still insert a repair');
SELECT is(
  public.test_rows_affected(format($$UPDATE public."MaintenanceEvents" SET notes = 'AM edit' WHERE id = %L$$, :'repair')),
  1, 'an account manager can still update a repair');
SELECT is(
  public.test_rows_affected(format($$UPDATE public."MaintenanceLineItems" SET labor_cents = 1100 WHERE id = %L$$, :'repair_line')),
  1, 'an account manager can still update a service');

-- ═══ A VIEWER STILL CANNOT WRITE ═════════════════════════════════════════════

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_roi_viewer')::text, true);
SELECT throws_ok(
  $$INSERT INTO public."MaintenanceEvents" (event_name, event_start, event_end)
    VALUES ('ROI viewer repair', '2026-11-04', '2026-11-04')$$,
  '42501', NULL, 'a viewer still cannot insert a repair');
SELECT throws_ok(
  format($$INSERT INTO public."MaintenanceLineItems" (maintenance_event_uuid, bleacher_uuid, severity, labor_cents)
           VALUES (%L, %L, 'minor', 5)$$, :'repair', :'bleacher'),
  '42501', NULL, 'a viewer still cannot insert a service');
SELECT is(
  public.test_rows_affected(format($$UPDATE public."MaintenanceEvents" SET notes = 'viewer edit' WHERE id = %L$$, :'repair')),
  0, 'a viewer still updates no repair');
SELECT is(
  public.test_rows_affected(format($$UPDATE public."MaintenanceLineItems" SET labor_cents = 2 WHERE id = %L$$, :'repair_line')),
  0, 'a viewer still updates no service');
SELECT is(
  public.test_rows_affected(format($$DELETE FROM public."MaintenanceEvents" WHERE id = %L$$, :'repair')),
  0, 'a viewer still deletes no repair');
SELECT is(
  public.test_rows_affected(format($$DELETE FROM public."MaintenanceLineItems" WHERE id = %L$$, :'repair_line')),
  0, 'a viewer still deletes no service');

RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public."MaintenanceEvents"
    WHERE id = :'repair' AND notes = 'AM edit' AND deleted = false),
  1, 'the repair still has the account manager''s edit after the viewer''s refused writes');
SELECT is(
  (SELECT count(*)::int FROM public."MaintenanceLineItems"
    WHERE id = :'repair_line' AND labor_cents = 1100 AND deleted = false),
  1, 'the service still has the account manager''s edit after the viewer''s refused writes');

SELECT * FROM finish();
ROLLBACK;
