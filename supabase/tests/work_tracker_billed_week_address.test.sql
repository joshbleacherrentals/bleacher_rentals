-- ============================================================================
-- Tests for the addresses of a work tracker in a week that has a QuickBooks bill
-- Migration: 20261224130000_work_tracker_billed_week_lock.sql
-- Spec:      docs/specs/work-tracker-billed-week-lock.md (D17, D18)
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/work_tracker_billed_week_address.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- What it pins down:
--   * the text of an address that only a billed tracker uses changes only with an administrator's
--     open unlock, and the change is recorded in words and marks the week "Bill needs update";
--   * an address that something else uses too (an event, a venue, an open week) changes as before,
--     and the billed tracker keeps the address it was billed with, on a row of its own;
--   * coordinates, place id and country are not part of what is locked;
--   * a repoint to another row is recorded by what the two addresses say, not by their ids, and a
--     repoint to a copy that says the same is not a change.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(29);

CREATE FUNCTION public.test_rows_affected(q text) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
  EXECUTE q;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

-- The street a tracker's pickup or drop-off says now.
CREATE FUNCTION public.test_street(p_tracker uuid, p_side text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT a.street
  FROM public."WorkTrackers" w
  JOIN public."Addresses" a
    ON a.id = CASE p_side WHEN 'pickup' THEN w.pickup_address_uuid ELSE w.dropoff_address_uuid END
  WHERE w.id = p_tracker;
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Addr', 'Admin', 'addr_admin@test.com', 'clerk_addr_admin', true, false)
RETURNING id AS user_admin \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Addr', 'AM', 'addr_am@test.com', 'clerk_addr_am', false, false)
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Addr', 'Driver', 'addr_driver@test.com', 'clerk_addr_driver', false, false)
RETURNING id AS user_driver \gset
INSERT INTO public."Drivers" (user_uuid, is_active) VALUES (:'user_driver', true)
RETURNING id AS driver \gset

INSERT INTO public."Addresses" (street, city, state_province, zip_postal)
VALUES ('1 Own Street', 'Lockville', 'ON', 'A1A 1A1') RETURNING id AS own \gset
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('2 Venue Street', 'Lockville', 'ON') RETURNING id AS shared \gset
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('3 Open Street', 'Lockville', 'ON') RETURNING id AS open_own \gset

INSERT INTO public."Venues" (name, address_uuid) VALUES ('Lock Venue', :'shared')
RETURNING id AS venue \gset

INSERT INTO public."Bleachers" (bleacher_number, bleacher_rows, bleacher_seats)
VALUES (9983, 10, 100) RETURNING id AS bleacher \gset

SELECT id AS type_trip FROM public."WorkTrackerTypes" WHERE code = 'trip' \gset

-- T1: billed week, own pickup row, drop-off shared with the venue. T3: open week.
INSERT INTO public."WorkTrackers"
  (driver_uuid, bleacher_uuid, pickup_address_uuid, dropoff_address_uuid, work_tracker_type_uuid, date, status, pay_cents)
VALUES (:'driver', :'bleacher', :'own', :'shared', :'type_trip', '2026-09-22', 'draft', 10000)
RETURNING id AS t1 \gset

INSERT INTO public."WorkTrackers"
  (driver_uuid, bleacher_uuid, pickup_address_uuid, dropoff_address_uuid, work_tracker_type_uuid, date, status, pay_cents)
VALUES (:'driver', :'bleacher', :'shared', :'open_own', :'type_trip', '2026-09-30', 'draft', 7000)
RETURNING id AS t3 \gset

SELECT id AS grp FROM public."WorkTrackerGroups"
 WHERE driver_uuid = :'driver' AND week_start = '2026-09-21' \gset

UPDATE public."WorkTrackerGroups"
   SET qbo_bill_id = 'QBO-BILL-ADDR', status = 'qbo_bill_created'
 WHERE id = :'grp';

-- ═══ no unlock ══════════════════════════════════════════════════════════════

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_addr_am')::text, true);
SELECT throws_ok(format('UPDATE public."Addresses" SET street = ''AM was here'' WHERE id = %L', :'own'),
  '42501', NULL, 'an account manager cannot change the address of a billed tracker');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_addr_admin')::text, true);
SELECT throws_ok(format('UPDATE public."Addresses" SET city = ''Elsewhere'' WHERE id = %L', :'own'),
  '42501', NULL, 'nor an administrator who has not unlocked it');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_addr_driver')::text, true);
SELECT throws_ok(format('UPDATE public."Addresses" SET zip_postal = ''Z9Z 9Z9'' WHERE id = %L', :'own'),
  '42501', NULL, 'nor the driver');

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_addr_am')::text, true);
SELECT is(public.test_rows_affected(format(
  'UPDATE public."Addresses" SET latitude = 45.5, longitude = -73.5, place_id = ''p1'', country = ''Canada'' WHERE id = %L', :'own')), 1,
  'coordinates, place and country are not locked');
SELECT is(public.test_rows_affected(format(
  'UPDATE public."Addresses" SET street = ''1 Own Street '', city = ''Lockville'' WHERE id = %L', :'own')), 1,
  'writing back what the address already says is not a change');
SELECT throws_ok(format('SELECT public.keep_billed_address((SELECT a FROM public."Addresses" a WHERE a.id = %L), ARRAY[%L]::uuid[])', :'own', :'t1'),
  '42501', NULL, 'nobody copies a billed address by hand');

-- ═══ an address something else uses too ═════════════════════════════════════

SELECT is(public.test_rows_affected(format(
  'UPDATE public."Addresses" SET street = ''22 Venue Street'' WHERE id = %L', :'shared')), 1,
  'the venue''s address changes as before');
SELECT is(public.test_street(:'t1', 'dropoff'), '2 Venue Street',
  'and the billed tracker keeps the address it was billed with');
SELECT isnt((SELECT dropoff_address_uuid FROM public."WorkTrackers" WHERE id = :'t1'), :'shared'::uuid,
  'on a row of its own');
SELECT is(public.test_street(:'t3', 'pickup'), '22 Venue Street',
  'the tracker of an open week follows the change');
SELECT is((SELECT address_uuid FROM public."Venues" WHERE id = :'venue'), :'shared'::uuid,
  'and the venue keeps its row');
RESET ROLE;
SELECT is((SELECT bill_needs_update FROM public."WorkTrackerGroups" WHERE id = :'grp'), false,
  'the billed week did not change, so it is not marked');

-- ═══ the server ═════════════════════════════════════════════════════════════

UPDATE public."Venues" SET address_uuid = (SELECT dropoff_address_uuid FROM public."WorkTrackers" WHERE id = :'t1')
 WHERE id = :'venue';
UPDATE public."Addresses" SET street = '222 Venue Street'
 WHERE id = (SELECT address_uuid FROM public."Venues" WHERE id = :'venue');
SELECT is(public.test_street(:'t1', 'dropoff'), '2 Venue Street',
  'a server write to a shared address leaves the billed tracker as it was too');

-- ═══ with an unlock: the text of the tracker's own address ══════════════════

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_addr_admin')::text, true);
INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason)
VALUES (:'t1', :'grp', :'user_admin', 'wrong street') RETURNING id AS u1 \gset

SELECT is(public.test_rows_affected(format(
  'UPDATE public."Addresses" SET street = ''9 New Street'' WHERE id = %L', :'own')), 1,
  'the unlocked administrator changes the address');
SELECT is(public.test_street(:'t1', 'pickup'), '9 New Street', 'and the tracker follows it');
SELECT is((SELECT changes->0->'fields'->'pickup_address'->>'from' FROM public."WorkTrackerLockedEdits" WHERE id = :'u1'),
  '1 Own Street, Lockville, ON, A1A 1A1', 'the record says the address it was, in words');
SELECT is((SELECT changes->0->'fields'->'pickup_address'->>'to' FROM public."WorkTrackerLockedEdits" WHERE id = :'u1'),
  '9 New Street, Lockville, ON, A1A 1A1', 'and the address it became');
SELECT is((SELECT bill_changed FROM public."WorkTrackerLockedEdits" WHERE id = :'u1'), true,
  'a new street changes the bill');
RESET ROLE;
SELECT is((SELECT bill_needs_update FROM public."WorkTrackerGroups" WHERE id = :'grp'), true,
  'and marks the week');
UPDATE public."WorkTrackerGroups" SET bill_needs_update = false WHERE id = :'grp';
UPDATE public."WorkTrackerLockedEdits" SET closed_at = now() WHERE id = :'u1';

-- ═══ with an unlock: the tracker points at another row ══════════════════════

INSERT INTO public."Addresses" (street, city, state_province, zip_postal)
VALUES ('9 New Street', 'Lockville', 'ON', 'A1A 1A1') RETURNING id AS same_text \gset
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('10 Other Road', 'Farville', 'AB') RETURNING id AS other \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_addr_admin')::text, true);
INSERT INTO public."WorkTrackerLockedEdits" (work_tracker_uuid, worktracker_group_uuid, edited_by_user_uuid, reason)
VALUES (:'t1', :'grp', :'user_admin', 'copy of the same') RETURNING id AS u2 \gset

SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET pickup_address_uuid = %L WHERE id = %L', :'same_text', :'t1')), 1,
  'the unlocked administrator repoints to a copy that says the same');
SELECT is((SELECT changes FROM public."WorkTrackerLockedEdits" WHERE id = :'u2'), '[]'::jsonb,
  'which is not a change');
SELECT is((SELECT bill_changed FROM public."WorkTrackerLockedEdits" WHERE id = :'u2'), false,
  'and does not change the bill');

SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET pickup_address_uuid = %L WHERE id = %L', :'other', :'t1')), 1,
  'then to another address');
SELECT is((SELECT changes->0->'fields'->'pickup_address' FROM public."WorkTrackerLockedEdits" WHERE id = :'u2'),
  '{"from": "9 New Street, Lockville, ON, A1A 1A1", "to": "10 Other Road, Farville, AB"}'::jsonb,
  'the record says both addresses in words');
SELECT is((SELECT changes->0->'fields' ? 'pickup_address_uuid' FROM public."WorkTrackerLockedEdits" WHERE id = :'u2'), false,
  'and no ids');
SELECT is((SELECT bill_changed FROM public."WorkTrackerLockedEdits" WHERE id = :'u2'), true,
  'another address changes the bill');

SELECT is(public.test_rows_affected(format(
  'UPDATE public."WorkTrackers" SET dropoff_address_uuid = NULL WHERE id = %L', :'t1')), 1,
  'the drop-off address can be removed');
SELECT is((SELECT changes->1->'fields'->'dropoff_address'->>'to' FROM public."WorkTrackerLockedEdits" WHERE id = :'u2'),
  '', 'and the record says it is empty now');

-- An address the open week alone uses is nobody's business.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_addr_am')::text, true);
SELECT is(public.test_rows_affected(format(
  'UPDATE public."Addresses" SET street = ''33 Open Street'' WHERE id = %L', :'open_own')), 1,
  'the address of an open week changes as before');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
