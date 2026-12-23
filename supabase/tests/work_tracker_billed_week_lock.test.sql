-- ============================================================================
-- Tests for the lock of a week that has a QuickBooks bill
-- Migration: 20261224130000_work_tracker_billed_week_lock.sql
-- Spec:      docs/specs/work-tracker-billed-week-lock.md
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/work_tracker_billed_week_lock.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- What it pins down (every refusal is a 42501 from the guard, or an RLS filter that leaves the
-- row as it was — each is checked by looking at the row afterwards):
--   * in a week whose group has a qbo_bill_id, nobody but an administrator with an open unlock
--     changes or deletes a work tracker or its line items, and nobody adds or moves one in;
--   * the unlock is one row of WorkTrackerLockedEdits, written by an admin for himself, closed once;
--   * the database records each unlocked change and marks the week "Bill needs update" only when the
--     change touches what the bill holds;
--   * a Bill of Lading write (bol_number, updated_at) is the one exception for the office;
--   * the tracker's own driver also changes its status and links its inspections (D25,
--     20261224150000_work_tracker_billed_week_driver_status.sql);
--   * the group of a week with a bill cannot be deleted, detached from its bill, or moved to
--     another driver or week;
--   * nobody calls record_locked_edit directly: only the guards write the record;
--   * the service role and a plain session are not stopped.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(100);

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

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Lock', 'Admin', 'lock_admin@test.com', 'clerk_lock_admin', true, false)
RETURNING id AS user_admin \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Lock', 'AdminTwo', 'lock_admin2@test.com', 'clerk_lock_admin2', true, false)
RETURNING id AS user_admin2 \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Lock', 'AM', 'lock_am@test.com', 'clerk_lock_am', false, false)
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Lock', 'Acct', 'lock_acct@test.com', 'clerk_lock_acct', false, false)
RETURNING id AS user_acct \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_acct', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Lock', 'Viewer', 'lock_viewer@test.com', 'clerk_lock_viewer', false, true)
RETURNING id AS user_viewer \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Lock', 'Maint', 'lock_maint@test.com', 'clerk_lock_maint', false, false)
RETURNING id AS user_maint \gset
INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (:'user_maint', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Lock', 'Driver', 'lock_driver@test.com', 'clerk_lock_driver', false, false)
RETURNING id AS user_driver \gset

INSERT INTO public."Drivers" (user_uuid, is_active) VALUES (:'user_driver', true)
RETURNING id AS driver \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Lock', 'DriverTwo', 'lock_driver2@test.com', 'clerk_lock_driver2', false, false)
RETURNING id AS user_driver2 \gset
INSERT INTO public."Drivers" (user_uuid, is_active) VALUES (:'user_driver2', true)
RETURNING id AS driver2 \gset

INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('1 Lock Street', 'Lockville', 'ON') RETURNING id AS address \gset
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('2 Lock Street', 'Lockville', 'ON') RETURNING id AS address2 \gset

INSERT INTO public."Bleachers" (bleacher_number, bleacher_rows, bleacher_seats)
VALUES (9984, 10, 100) RETURNING id AS bleacher \gset

SELECT id AS type_trip FROM public."WorkTrackerTypes" WHERE code = 'trip' \gset
SELECT id AS type_repair FROM public."WorkTrackerTypes" WHERE code = 'repair_maintenance' \gset

-- T1: a trip, T2: a repair tracker, both in the week of 2026-09-21 (which gets a bill).
-- T3: a trip in the week of 2026-09-28 (no bill). Postgres is not `authenticated`, so none of this
-- is stopped by the guard.
INSERT INTO public."WorkTrackers"
  (driver_uuid, bleacher_uuid, pickup_address_uuid, dropoff_address_uuid, work_tracker_type_uuid, date, status, pay_cents)
VALUES (:'driver', :'bleacher', :'address', :'address2', :'type_trip', '2026-09-22', 'draft', 10000)
RETURNING id AS t1 \gset

INSERT INTO public."WorkTrackers"
  (driver_uuid, bleacher_uuid, pickup_address_uuid, work_tracker_type_uuid, date, status, pay_cents)
VALUES (:'driver', :'bleacher', :'address', :'type_repair', '2026-09-22', 'draft', 5000)
RETURNING id AS t2 \gset

INSERT INTO public."WorkTrackers"
  (driver_uuid, bleacher_uuid, pickup_address_uuid, work_tracker_type_uuid, date, status, pay_cents)
VALUES (:'driver', :'bleacher', :'address', :'type_trip', '2026-09-30', 'draft', 7000)
RETURNING id AS t3 \gset

INSERT INTO public."WorkTrackers"
  (driver_uuid, bleacher_uuid, pickup_address_uuid, work_tracker_type_uuid, date, status, pay_cents)
VALUES (:'driver', :'bleacher', :'address', :'type_trip', '2026-09-25', 'draft', 3000)
RETURNING id AS t4 \gset

INSERT INTO public."WorkTrackerLineItems" (work_tracker_uuid, type, description)
VALUES (:'t1', 'hauling', 'probe line one') RETURNING id AS li1 \gset
INSERT INTO public."WorkTrackerLineItems" (work_tracker_uuid, type, description)
VALUES (:'t2', 'hauling', 'probe line two') RETURNING id AS li2 \gset

SELECT id AS grp FROM public."WorkTrackerGroups"
 WHERE driver_uuid = :'driver' AND week_start = '2026-09-21' \gset
SELECT id AS grp_open FROM public."WorkTrackerGroups"
 WHERE driver_uuid = :'driver' AND week_start = '2026-09-28' \gset

-- The first week has its bill.
UPDATE public."WorkTrackerGroups"
   SET qbo_bill_id = 'QBO-BILL-1', status = 'qbo_bill_created'
 WHERE id = :'grp';

-- ═══ the helper ═════════════════════════════════════════════════════════════

SELECT is(public.work_tracker_week_is_billed(:'driver', '2026-09-24'), true,
  'the week of a group with a qbo_bill_id is billed, for any day of the week');
SELECT is(public.work_tracker_week_is_billed(:'driver', '2026-09-30'), false,
  'a week with no bill is not billed');
SELECT is(public.work_tracker_week_is_billed(NULL, '2026-09-24'), false,
  'a null driver is never billed');

-- ═══ THE ADMINISTRATOR, no unlock ═══════════════════════════════════════════

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);

SELECT throws_ok(format('UPDATE public."WorkTrackers" SET pay_cents = 1 WHERE id = %L', :'t1'),
  '42501', NULL, 'an admin without an unlock cannot edit a tracker of a billed week');
SELECT throws_ok(format('DELETE FROM public."WorkTrackers" WHERE id = %L', :'t1'),
  '42501', NULL, 'an admin without an unlock cannot delete it');
SELECT throws_ok(format(
  'INSERT INTO public."WorkTrackers" (driver_uuid, bleacher_uuid, work_tracker_type_uuid, date, status, pay_cents)
   VALUES (%L, %L, %L, ''2026-09-23'', ''draft'', 1)', :'driver', :'bleacher', :'type_trip'),
  '42501', NULL, 'nobody, an admin included, adds a tracker to a billed week');
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET date = ''2026-09-23'' WHERE id = %L', :'t3'),
  '42501', NULL, 'nobody moves a tracker into a billed week, an admin included');
SELECT throws_ok(format('UPDATE public."WorkTrackerLineItems" SET description = ''x'' WHERE id = %L', :'li1'),
  '42501', NULL, 'an admin without an unlock cannot edit a line item of a billed week');
SELECT throws_ok(format('DELETE FROM public."WorkTrackerLineItems" WHERE id = %L', :'li1'),
  '42501', NULL, 'nor delete one');
SELECT throws_ok(format(
  'INSERT INTO public."WorkTrackerLineItems" (work_tracker_uuid, type, description) VALUES (%L, ''hauling'', ''x'')', :'t1'),
  '42501', NULL, 'nor add one');

-- A week with no bill is not touched by the rule.
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET pay_cents = 7100 WHERE id = %L', :'t3')), 1,
  'an admin edits a tracker of a week with no bill, with no unlock');

-- A tracker with no date or no driver has no week to be found by, but it can name a group.
SELECT throws_ok(format(
  'INSERT INTO public."WorkTrackers" (driver_uuid, bleacher_uuid, work_tracker_type_uuid, status, pay_cents, worktracker_group_uuid)
   VALUES (%L, %L, %L, ''draft'', 1, %L)', :'driver', :'bleacher', :'type_trip', :'grp'),
  '42501', NULL, 'a tracker with no date is not added to the group of a billed week');
SELECT throws_ok(format(
  'INSERT INTO public."WorkTrackers" (bleacher_uuid, work_tracker_type_uuid, date, status, pay_cents, worktracker_group_uuid)
   VALUES (%L, %L, ''2026-09-23'', ''draft'', 1, %L)', :'bleacher', :'type_trip', :'grp'),
  '42501', NULL, 'nor one with no driver');
SELECT throws_ok(format(
  'UPDATE public."WorkTrackers" SET driver_uuid = NULL, date = NULL, worktracker_group_uuid = %L WHERE id = %L',
  :'grp', :'t3'),
  '42501', NULL, 'nor is an existing tracker moved into it that way');
SELECT lives_ok(format(
  'INSERT INTO public."WorkTrackers" (driver_uuid, bleacher_uuid, work_tracker_type_uuid, status, pay_cents, worktracker_group_uuid, notes)
   VALUES (%L, %L, %L, ''draft'', 1, %L, ''probe no date'')', :'driver', :'bleacher', :'type_trip', :'grp_open'),
  'a week with no bill takes a tracker with no date as before');
RESET ROLE;
DELETE FROM public."WorkTrackers" WHERE notes = 'probe no date';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);

-- ═══ THE OTHER ROLES ════════════════════════════════════════════════════════

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_am')::text, true);

SELECT throws_ok(format('UPDATE public."WorkTrackers" SET pay_cents = 2 WHERE id = %L', :'t1'),
  '42501', NULL, 'an account manager cannot edit a tracker of a billed week');
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET status = ''released'' WHERE id = %L', :'t1'),
  '42501', NULL, 'nor release it');
SELECT throws_ok(format('DELETE FROM public."WorkTrackers" WHERE id = %L', :'t1'),
  '42501', NULL, 'nor delete it');
SELECT throws_ok(format('UPDATE public."WorkTrackerLineItems" SET description = ''x'' WHERE id = %L', :'li1'),
  '42501', NULL, 'nor edit its line items');
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET pay_cents = 7200 WHERE id = %L', :'t3')), 1,
  'an account manager still edits a tracker of a week with no bill');

-- The Bill of Lading is the one exception (D8).
SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET bol_number = ''BOL-PROBE'', updated_at = now() WHERE id = %L', :'t1')), 1,
  'a Bill of Lading write (bol_number and updated_at) passes in a billed week');
SELECT throws_ok(format(
  'UPDATE public."WorkTrackers" SET bol_number = ''BOL-PROBE-2'', pay_cents = 3 WHERE id = %L', :'t1'),
  '42501', NULL, 'but not together with any other column');

RESET ROLE;
SELECT is((SELECT pay_cents FROM public."WorkTrackers" WHERE id = :'t1')::int, 10000,
  'the refused writes left the pay as it was');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_acct')::text, true);
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET pay_cents = 4 WHERE id = %L', :'t1')), 0,
  'an accountant still changes nothing (read only)');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_viewer')::text, true);
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET pay_cents = 5 WHERE id = %L', :'t1')), 0,
  'a viewer still changes nothing (read only)');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_maint')::text, true);
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET notes = ''x'' WHERE id = %L', :'t2'),
  '42501', NULL, 'a maintainer cannot edit a Repair / Maintenance tracker of a billed week');
SELECT throws_ok(format('DELETE FROM public."WorkTrackers" WHERE id = %L', :'t2'),
  '42501', NULL, 'nor delete it');
SELECT is(public.work_tracker_week_is_billed(:'driver', '2026-09-24'), true,
  'the helper answers a role that cannot read the groups');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_driver')::text, true);
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET pay_cents = 1 WHERE id = %L', :'t1'),
  '42501', NULL, 'a driver cannot change the pay of a tracker of a billed week');

-- ═══ THE UNLOCK ROW ═════════════════════════════════════════════════════════

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_am')::text, true);
SELECT throws_ok(format(
  'INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason)
   VALUES (%L, %L, %L, ''probe'')', :'t1', :'grp', :'user_am'),
  '42501', NULL, 'an account manager cannot open an unlock');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);
SELECT throws_ok(format(
  'INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason)
   VALUES (%L, %L, %L, ''probe'')', :'t1', :'grp', :'user_admin2'),
  '42501', NULL, 'an admin cannot open an unlock in another admin''s name');
SELECT throws_ok(format(
  'INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason)
   VALUES (%L, %L, %L, ''   '')', :'t1', :'grp', :'user_admin'),
  '23514', NULL, 'a blank reason is refused');
SELECT throws_ok(format(
  'INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason, closed_at)
   VALUES (%L, %L, %L, ''probe'', now())', :'t1', :'grp', :'user_admin'),
  '42501', NULL, 'an unlock cannot be born closed');
SELECT throws_ok(format(
  'INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason)
   VALUES (%L, %L, %L, ''probe'')', :'t3', :'grp_open', :'user_admin'),
  '42501', NULL, 'an unlock for a tracker of a week with no bill is refused');

INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason)
VALUES (:'t1', :'grp', :'user_admin', 'pay was wrong') RETURNING id AS u1 \gset
INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason)
VALUES (:'t2', :'grp', :'user_admin', 'note and date') RETURNING id AS u2 \gset

SELECT pass('an admin opens an unlock for himself on a tracker of a billed week');

-- ═══ THE ADMINISTRATOR, with an open unlock ═════════════════════════════════

-- A change that does not touch the bill: notes, and a date inside the same week.
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET notes = ''late fee talk'' WHERE id = %L', :'t2')), 1,
  'with an open unlock the admin edits the tracker (notes)');
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET date = ''2026-09-24'' WHERE id = %L', :'t2')), 1,
  '...and moves it to another day of the same week');
SELECT is((SELECT jsonb_array_length(changes) FROM public."WorkTrackerLockedEdits" WHERE id = :'u2'), 2,
  'the database recorded both changes');
SELECT is((SELECT bill_changed FROM public."WorkTrackerLockedEdits" WHERE id = :'u2'), false,
  'notes and a day inside the week do not change the bill');
SELECT is((SELECT changes->0->'fields'->'notes'->>'to' FROM public."WorkTrackerLockedEdits" WHERE id = :'u2'), 'late fee talk',
  'a recorded change says what the field became');
RESET ROLE;
SELECT is((SELECT bill_needs_update FROM public."WorkTrackerGroups" WHERE id = :'grp'), false,
  'so the week is not marked Bill needs update');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);

-- A change that does: the pay.
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET pay_cents = 12000 WHERE id = %L', :'t1')), 1,
  'the admin changes the pay of the unlocked tracker');
SELECT is((SELECT bill_changed FROM public."WorkTrackerLockedEdits" WHERE id = :'u1'), true,
  'a pay change changes the bill');
SELECT is((SELECT changes->0->'fields'->'pay_cents'->>'from' FROM public."WorkTrackerLockedEdits" WHERE id = :'u1'), '10000',
  'and the record says what it was');
RESET ROLE;
SELECT is((SELECT bill_needs_update FROM public."WorkTrackerGroups" WHERE id = :'grp'), true,
  'the week is marked Bill needs update');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);

-- Line items follow the tracker's unlock.
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackerLineItems" SET description = ''new text'' WHERE id = %L', :'li1')), 1,
  'with the unlock the admin edits a line item of that tracker');
SELECT is((SELECT changes->1->>'table' FROM public."WorkTrackerLockedEdits" WHERE id = :'u1'), 'WorkTrackerLineItems',
  'and the line item change is recorded');
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackerLineItems" SET description = ''two'' WHERE id = %L', :'li2')), 1,
  'the unlock of the repair tracker covers its own line items');

-- ═══ THE UNLOCK IS ONE ROW, FOR ONE ADMIN ═══════════════════════════════════

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin2')::text, true);
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackerLockedEdits" SET closed_at = now() WHERE id = %L', :'u1')), 0,
  'another admin cannot close it');
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET pay_cents = 13000 WHERE id = %L', :'t1'),
  '42501', NULL, 'and another admin cannot use it');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);
SELECT throws_ok(format('UPDATE public."WorkTrackerLockedEdits" SET reason = ''other'' WHERE id = %L', :'u1'),
  '42501', NULL, 'the reason of an unlock cannot be rewritten');
SELECT throws_ok(format('UPDATE public."WorkTrackerLockedEdits" SET emailed_at = now() WHERE id = %L', :'u1'),
  '42501', NULL, 'nor can the email mark be set by a user');

-- Leaving the week: an unlocked move out is allowed, and it changes the bill.
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET date = ''2026-09-29'' WHERE id = %L', :'t2')), 1,
  'the admin moves the unlocked tracker out of the billed week');

-- Close both.
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackerLockedEdits" SET closed_at = now() WHERE id = %L', :'u2')), 1,
  'the admin closes his own unlock');
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackerLockedEdits" SET closed_at = now() WHERE id = %L', :'u1')), 1,
  '...and the other one');
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET pay_cents = 14000 WHERE id = %L', :'t1'),
  '42501', NULL, 'a closed unlock opens nothing: the next change needs a new unlock');

-- The unlock lets the delete through, and the lines go with it.
INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason)
VALUES (:'t1', :'grp', :'user_admin', 'duplicate trip') RETURNING id AS u3 \gset
SELECT is(public.test_rows_affected(format('DELETE FROM public."WorkTrackers" WHERE id = %L', :'t1')), 1,
  'with an open unlock the admin deletes the tracker (its line items go by cascade)');
SELECT is((SELECT changes->-1->>'op' FROM public."WorkTrackerLockedEdits" WHERE id = :'u3'), 'delete',
  'the delete is recorded');
SELECT is((SELECT bill_changed FROM public."WorkTrackerLockedEdits" WHERE id = :'u3'), true,
  'and it changes the bill');

-- ═══ THE GROUP ══════════════════════════════════════════════════════════════

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_am')::text, true);

SELECT throws_ok(format('DELETE FROM public."WorkTrackerGroups" WHERE id = %L', :'grp'),
  '42501', NULL, 'a group with a bill cannot be deleted');
SELECT throws_ok(format('UPDATE public."WorkTrackerGroups" SET qbo_bill_id = NULL WHERE id = %L', :'grp'),
  '42501', NULL, 'a bill cannot be detached from its group');
SELECT throws_ok(format('UPDATE public."WorkTrackerGroups" SET qbo_bill_id = ''OTHER'' WHERE id = %L', :'grp'),
  '42501', NULL, 'nor replaced by another');
SELECT throws_ok(format('UPDATE public."WorkTrackerGroups" SET bill_needs_update = true WHERE id = %L', :'grp_open'),
  '42501', NULL, 'a user cannot mark a week Bill needs update by hand');
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackerGroups" SET status = ''draft'' WHERE id = %L', :'grp')), 1,
  'moving the status back to Draft is still allowed, and does not unlock the week');
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET pay_cents = 15000 WHERE id = %L', :'t4'),
  '42501', NULL, 'a tracker of that week stays locked after the status went back to Draft');

-- Updating the bill writes the same bill id back, and a first bill goes onto a week without one.
SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackerGroups" SET qbo_bill_id = ''QBO-BILL-1'', status = ''qbo_bill_created'' WHERE id = %L', :'grp')), 1,
  'Update Bill writes the same bill id back');
SELECT throws_ok(format('UPDATE public."WorkTrackerGroups" SET bill_needs_update = false WHERE id = %L', :'grp'),
  '42501', NULL, 'an account manager cannot clear Bill needs update by hand (D23)');

-- The lock is found by the group's driver and week, so neither may move off a billed week.
SELECT throws_ok(format(
  'UPDATE public."WorkTrackerGroups" SET week_start = ''2020-01-06'', week_end = ''2020-01-12'' WHERE id = %L', :'grp'),
  '42501', NULL, 'a group with a bill cannot be moved to another week');
SELECT throws_ok(format('UPDATE public."WorkTrackerGroups" SET driver_uuid = %L WHERE id = %L', :'driver2', :'grp'),
  '42501', NULL, 'nor handed to another driver');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_acct')::text, true);
SELECT throws_ok(format(
  'UPDATE public."WorkTrackerGroups" SET week_start = ''2020-01-13'', week_end = ''2020-01-19'' WHERE id = %L', :'grp'),
  '42501', NULL, 'an accountant cannot move it either');
SELECT throws_ok(format('UPDATE public."WorkTrackerGroups" SET bill_needs_update = false WHERE id = %L', :'grp'),
  '42501', NULL, 'nor can an accountant clear Bill needs update by hand');

-- ═══ THE RECORD IS WRITTEN BY THE GUARDS ONLY ═══════════════════════════════

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);
SELECT throws_ok(format('SELECT public.record_locked_edit(%L, ''{"forged": true}''::jsonb, true)', :'u3'),
  '42501', NULL, 'the administrator of an unlock cannot write its record himself');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_driver')::text, true);
SELECT throws_ok(format('SELECT public.record_locked_edit(%L, ''{"forged": true}''::jsonb, true)', :'u3'),
  '42501', NULL, 'nor can a driver');

RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{}', true);
SELECT throws_ok(format('SELECT public.record_locked_edit(%L, ''{"forged": true}''::jsonb, true)', :'u3'),
  '42501', NULL, 'nor can somebody who is not signed in');
RESET ROLE;

-- ═══ AN UNLOCK LASTS TWO MINUTES (D22) ══════════════════════════════════════

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);
INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason, created_at)
VALUES (:'t4', :'grp', :'user_admin', 'expiry', now() + interval '1 year') RETURNING id AS u4 \gset
SELECT is((SELECT created_at FROM public."WorkTrackerLockedEdits" WHERE id = :'u4'), now(),
  'the database, not the client, says when an unlock was opened');

RESET ROLE;
UPDATE public."WorkTrackerLockedEdits" SET created_at = now() - interval '119 seconds' WHERE id = :'u4';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET pay_cents = 3100 WHERE id = %L', :'t4')), 1,
  'an open unlock still works just under two minutes later');

RESET ROLE;
UPDATE public."WorkTrackerLockedEdits" SET created_at = now() - interval '121 seconds' WHERE id = :'u4';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_admin')::text, true);
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET pay_cents = 3200 WHERE id = %L', :'t4'),
  '42501', NULL, 'and opens nothing after two minutes, although it was never closed');
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackerLockedEdits" SET closed_at = now() WHERE id = %L', :'u4')), 1,
  'an expired unlock can still be closed');

-- ═══ THE BILL IS CHECKED AGAINST WHAT IT WAS MADE FROM (D20) ════════════════

SELECT throws_ok(format('SELECT public.work_tracker_bill_snapshot(%L)', :'grp'),
  '42501', NULL, 'a signed-in user cannot take the snapshot');
SELECT throws_ok(format('SELECT public.settle_work_tracker_bill(%L, ''[]''::jsonb)', :'grp'),
  '42501', NULL, 'nor settle a bill, which would clear the flag by hand');

RESET ROLE;
SET LOCAL ROLE service_role;
SELECT public.work_tracker_bill_snapshot(:'grp') AS snap \gset
SELECT is(public.settle_work_tracker_bill(:'grp', :'snap'::jsonb), false,
  'a bill made from the trackers as they are now matches them');
SELECT is((SELECT bill_needs_update FROM public."WorkTrackerGroups" WHERE id = :'grp'), false,
  '...so Bill needs update is cleared');

RESET ROLE;
UPDATE public."WorkTrackers" SET pay_cents = 9900 WHERE id = :'t4';
SET LOCAL ROLE service_role;
SELECT is(public.settle_work_tracker_bill(:'grp', :'snap'::jsonb), true,
  'a tracker changed while the bill was being made is noticed');
SELECT is((SELECT bill_needs_update FROM public."WorkTrackerGroups" WHERE id = :'grp'), true,
  '...and the week is marked Bill needs update');
RESET ROLE;

-- ═══ THE DRIVER OF THE TRACKER (D25) ════════════════════════════════════════
-- The mobile app sends its queue in batches, and one refused write throws the whole batch away.
-- So what the app writes to a tracker of its own goes through in a billed week too; none of it is
-- on the bill.

INSERT INTO public."WorkTrackers"
  (driver_uuid, bleacher_uuid, pickup_address_uuid, work_tracker_type_uuid, date, status, pay_cents)
VALUES (:'driver', :'bleacher', :'address', :'type_trip', '2026-09-23', 'released', 4000)
RETURNING id AS t9 \gset
UPDATE public."WorkTrackerGroups" SET bill_needs_update = false WHERE id = :'grp';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_driver')::text, true);

SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET status = ''accepted'', accepted_at = now(), updated_at = now() WHERE id = %L', :'t9')), 1,
  'a driver accepts a trip of a billed week');
SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET status = ''dest_pickup'', started_at = now(), updated_at = now() WHERE id = %L', :'t9')), 1,
  '...starts it');

INSERT INTO public."WorkTrackerInspections" (walk_around_complete, issues_found, bleacher_uuid)
VALUES (true, false, :'bleacher') RETURNING id AS inspection \gset
SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET pre_inspection_uuid = %L, actual_bleacher_uuid = %L, bleacher_change_reason = NULL, updated_at = now() WHERE id = %L',
  :'inspection', :'bleacher', :'t9')), 1,
  '...links the pickup inspection and confirms the bleacher');
SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET status = ''completed'', completed_at = now(), post_inspection_uuid = %L, updated_at = now() WHERE id = %L',
  :'inspection', :'t9')), 1,
  '...and completes it');
SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET status = ''declined'', declined_at = now(), updated_at = now() WHERE id = %L', :'t9')), 1,
  'a driver declines');
SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET status = ''abandoned'', abandoned_at = now(), updated_at = now() WHERE id = %L', :'t9')), 1,
  '...abandons');
SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET status = ''cancelled'', updated_at = now() WHERE id = %L', :'t9')), 1,
  '...and skips a trip of a billed week');

SELECT throws_ok(format('UPDATE public."WorkTrackers" SET status = ''accepted'', pay_cents = 1 WHERE id = %L', :'t9'),
  '42501', NULL, 'a status change does not carry the pay with it');
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET date = ''2026-09-24'' WHERE id = %L', :'t9'),
  '42501', NULL, 'the driver cannot change the date');
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET notes = ''mine'' WHERE id = %L', :'t9'),
  '42501', NULL, 'nor the notes');
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET work_tracker_type_uuid = %L WHERE id = %L', :'type_repair', :'t9'),
  '42501', NULL, 'nor the type');
SELECT is(public.test_rows_affected(format('DELETE FROM public."WorkTrackers" WHERE id = %L', :'t9')), 0,
  'nor delete it');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_driver2')::text, true);
SELECT is(public.test_rows_affected(format('UPDATE public."WorkTrackers" SET status = ''accepted'' WHERE id = %L', :'t9')), 0,
  'another driver changes nothing');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_lock_am')::text, true);
SELECT throws_ok(format('UPDATE public."WorkTrackers" SET status = ''accepted'' WHERE id = %L', :'t9'),
  '42501', NULL, 'the office still cannot change the status (D3)');

RESET ROLE;
SELECT is((SELECT bill_needs_update FROM public."WorkTrackerGroups" WHERE id = :'grp'), false,
  'what the driver wrote does not mark the bill');
SELECT is((SELECT count(*)::int FROM public."WorkTrackerLockedEdits" WHERE work_tracker_uuid = :'t9'), 0,
  '...and is not recorded as a locked edit');

SELECT * FROM finish();
ROLLBACK;
