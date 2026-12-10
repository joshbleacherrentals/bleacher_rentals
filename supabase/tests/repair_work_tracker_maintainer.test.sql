-- ============================================================================
-- Maintainer: create and manage Repair / Maintenance work trackers
-- Migration: 20261211120000_repair_work_tracker_maintainer.sql
-- Spec:      docs/specs/repair-work-tracker.md (§4.2, §7)
-- ============================================================================
--   npx supabase test db
-- Everything runs in a transaction that is ROLLED BACK at the end.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(80);

-- ── Fixtures ────────────────────────────────────────────────────────────────
INSERT INTO public."UserStatuses" (id, status)
VALUES ('7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5', 'Inactive')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Maint', 'One', 'maint_one_rw@test.com', 'clerk_maint_one_rw', false, false)
RETURNING id AS user_m1 \gset
INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (:'user_m1', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Maint', 'Off', 'maint_off_rw@test.com', 'clerk_maint_off_rw', false, false)
RETURNING id AS user_off \gset
INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (:'user_off', false);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Ad', 'Min', 'admin_rw@test.com', 'clerk_admin_rw', true, false)
RETURNING id AS user_admin \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Ac', 'Manager', 'am_rw@test.com', 'clerk_am_rw', false, false)
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('View', 'Er', 'viewer_rw@test.com', 'clerk_viewer_rw', false, true)
RETURNING id AS user_viewer \gset

-- The two canonical types, found by their stable code (the seed and the migrations create them).
SELECT id AS repair_type FROM public."WorkTrackerTypes" WHERE code = 'repair_maintenance' \gset
SELECT id AS trip_type FROM public."WorkTrackerTypes" WHERE code = 'trip' \gset

INSERT INTO public."Bleachers" (bleacher_number, bleacher_rows, bleacher_seats)
VALUES (9972, 10, 100) RETURNING id AS bleacher \gset
INSERT INTO public."Drivers" DEFAULT VALUES RETURNING id AS driver \gset
INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Dri', 'Ver', 'driver_rw@test.com', 'clerk_driver_rw', false, false)
RETURNING id AS user_driver \gset
INSERT INTO public."Drivers" (user_uuid) VALUES (:'user_driver');
INSERT INTO public."Notifications" (user_id, title, body) VALUES (:'user_admin', 'to admin', 'x')
RETURNING id AS n_admin \gset
INSERT INTO public."Notifications" (user_id, title, body) VALUES (:'user_driver', 'old to driver', 'x')
RETURNING id AS n_driver_old \gset
INSERT INTO public."DriverPayRanges" (driver_uuid) VALUES (:'driver');

-- Addresses: one used by a Repair / Maintenance tracker, one by a Trip, one by an event.
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('1 Repair St', 'Toronto', 'ON') RETURNING id AS addr_repair \gset
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('2 Trip St', 'Toronto', 'ON') RETURNING id AS addr_trip \gset
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('3 Event St', 'Toronto', 'ON') RETURNING id AS addr_event \gset
INSERT INTO public."Events" (event_name, event_start, event_end, lenient, address_uuid)
VALUES ('Some Event', '2026-12-05', '2026-12-06', false, :'addr_event');
-- The two addresses a maintainer could already change before this migration: a repair's (20260923140000)
-- and a vendor's (20261127120000). The migration rewrites that policy, so both must survive it.
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('4 Repair Shop St', 'Toronto', 'ON') RETURNING id AS addr_maint_event \gset
INSERT INTO public."MaintenanceEvents" (event_start, event_end, address_uuid)
VALUES (current_date, current_date, :'addr_maint_event');
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('5 Vendor St', 'Toronto', 'ON') RETURNING id AS addr_vendor \gset
INSERT INTO public."Vendors" (display_name, address_uuid) VALUES ('RW vendor', :'addr_vendor');
-- Every other owner of an address. A maintainer cannot read Venues, Companies or SalesOffices, so a
-- check written as a plain subquery inside the policy sees nothing there and lets the edit through.
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('6 Venue St', 'Toronto', 'ON') RETURNING id AS addr_venue \gset
INSERT INTO public."Venues" (name, address_uuid) VALUES ('RW venue', :'addr_venue');
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('7 Billing St', 'Toronto', 'ON') RETURNING id AS addr_co_bill \gset
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('8 Shipping St', 'Toronto', 'ON') RETURNING id AS addr_co_ship \gset
INSERT INTO public."Companies" (company_name, billing_address_uuid, shipping_address_uuid)
VALUES ('RW company', :'addr_co_bill', :'addr_co_ship');
INSERT INTO public."QboConnections" (display_name, encrypted_token_value)
VALUES ('RW connection', 'x') RETURNING id AS qbo_conn \gset
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('9 Office St', 'Toronto', 'ON') RETURNING id AS addr_office \gset
INSERT INTO public."SalesOffices" (name, quickbook_uuid, address_uuid)
VALUES ('RW office', :'qbo_conn', :'addr_office');
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('10 Home St', 'Toronto', 'ON') RETURNING id AS addr_driver_home \gset
INSERT INTO public."Drivers" (address_uuid) VALUES (:'addr_driver_home');
INSERT INTO public."Addresses" (street, city, state_province)
VALUES ('11 Yard St', 'Toronto', 'ON') RETURNING id AS addr_storage \gset
INSERT INTO public."StorageLocations" (name, address_uuid) VALUES ('RW yard', :'addr_storage');

-- Two trackers, one per type, for the same driver and the same week.
INSERT INTO public."WorkTrackers"
  (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status, notes, dropoff_address_uuid)
VALUES (:'repair_type', :'driver', :'bleacher', '2026-12-02', 'draft', 'repair', :'addr_repair')
RETURNING id AS tr_repair \gset
INSERT INTO public."WorkTrackers"
  (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status, notes, dropoff_address_uuid)
VALUES (:'trip_type', :'driver', :'bleacher', '2026-12-02', 'draft', 'trip', :'addr_trip')
RETURNING id AS tr_trip \gset

INSERT INTO public."WorkTrackerLineItems" (work_tracker_uuid, type, unit_amt_cents, description)
VALUES (:'tr_repair', 'custom', 10000, 'repair line') RETURNING id AS li_repair \gset
INSERT INTO public."WorkTrackerLineItems" (work_tracker_uuid, type, unit_amt_cents, description)
VALUES (:'tr_trip', 'custom', 20000, 'trip line') RETURNING id AS li_trip \gset

-- ── The two helpers and the two trigger functions ───────────────────────────
SELECT is(
  public.is_repair_work_tracker_type(:'repair_type'::uuid), true,
  'the helper knows the Repair / Maintenance type'
);
SELECT is(
  public.is_repair_work_tracker_type(:'trip_type'::uuid), false,
  'the helper does not take Trip for it'
);
SELECT is(
  public.is_repair_work_tracker_type(NULL), false,
  'a tracker with no type is not Repair / Maintenance'
);
SELECT is(
  public.is_repair_work_tracker(:'tr_repair'::uuid), true,
  'the helper knows a tracker of the type'
);
SELECT is(
  public.is_repair_work_tracker(:'tr_trip'::uuid), false,
  'the helper does not take a Trip tracker for it'
);
SELECT is(
  (SELECT bool_and(prosecdef) FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN ('is_repair_work_tracker_type', 'is_repair_work_tracker',
                      'is_address_shared_with_other_records',
                      'assign_worktracker_to_group', 'validate_worktracker_group')),
  true,
  'the three helpers and the two week-group trigger functions are SECURITY DEFINER'
);
SELECT is(
  has_function_privilege('anon', 'public.is_repair_work_tracker_type(uuid)', 'execute')
    OR has_function_privilege('anon', 'public.is_repair_work_tracker(uuid)', 'execute')
    OR has_function_privilege('anon', 'public.is_address_shared_with_other_records(uuid)', 'execute'),
  false,
  'no helper is callable by anon'
);

SET LOCAL ROLE authenticated;

-- ═══ Maintainer ═════════════════════════════════════════════════════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_maint_one_rw')::text, true);

-- Create: into the week that already has a group (the validate trigger reads it) ...
SELECT lives_ok(
  format($$INSERT INTO public."WorkTrackers" (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (%L, %L, %L, '2026-12-03', 'draft')$$, :'repair_type', :'driver', :'bleacher'),
  'a maintainer can create a Repair / Maintenance tracker in a week that already has a group'
);
-- ... and into a week with none (the assign trigger has to create it).
SELECT lives_ok(
  format($$INSERT INTO public."WorkTrackers" (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (%L, %L, %L, '2026-12-16', 'released')$$, :'repair_type', :'driver', :'bleacher'),
  'a maintainer can create one straight as released, in a week with no group yet'
);
SELECT id AS new_repair FROM public."WorkTrackers"
 WHERE date = '2026-12-16' AND work_tracker_type_uuid = :'repair_type' \gset
SELECT is(
  (SELECT status::text FROM public."WorkTrackers" WHERE id = :'new_repair'), 'released',
  'the maintainer''s tracker is released (D4)'
);
SELECT is(
  (SELECT created_by_user_uuid::text FROM public."WorkTrackers" WHERE id = :'new_repair'), :'user_m1',
  'the database filled in the author as the caller'
);

-- Create: no other type.
SELECT throws_ok(
  format($$INSERT INTO public."WorkTrackers" (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (%L, %L, %L, '2026-12-04', 'draft')$$, :'trip_type', :'driver', :'bleacher'),
  '42501', NULL,
  'a maintainer cannot create a Trip'
);
SELECT throws_ok(
  format($$INSERT INTO public."WorkTrackers" (driver_uuid, bleacher_uuid, date, status)
           VALUES (%L, %L, '2026-12-04', 'draft')$$, :'driver', :'bleacher'),
  '42501', NULL,
  'a maintainer cannot create a tracker with no type'
);

-- Read
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackers" WHERE id IN (:'tr_repair', :'tr_trip')), 2,
  'a maintainer still reads every work tracker, of any type (unchanged)'
);

-- Update: a tracker of the type, whoever made it, in any status.
UPDATE public."WorkTrackers" SET notes = 'm1 edited' WHERE id = :'tr_repair';
SELECT is((SELECT notes FROM public."WorkTrackers" WHERE id = :'tr_repair'), 'm1 edited',
  'a maintainer can edit a Repair / Maintenance tracker made by someone else');
UPDATE public."WorkTrackers" SET status = 'released' WHERE id = :'tr_repair';
SELECT is((SELECT status::text FROM public."WorkTrackers" WHERE id = :'tr_repair'), 'released',
  'a maintainer can release it (D4)');
UPDATE public."WorkTrackers" SET status = 'completed' WHERE id = :'tr_repair';
SELECT is((SELECT status::text FROM public."WorkTrackers" WHERE id = :'tr_repair'), 'completed',
  'a maintainer can change a completed one too (D16)');
UPDATE public."WorkTrackers" SET status = 'cancelled' WHERE id = :'tr_repair';
SELECT is((SELECT status::text FROM public."WorkTrackers" WHERE id = :'tr_repair'), 'cancelled',
  'a maintainer can cancel it (D8)');

-- Update: not another type, and not into another type.
UPDATE public."WorkTrackers" SET notes = 'hijacked' WHERE id = :'tr_trip';
SELECT is((SELECT notes FROM public."WorkTrackers" WHERE id = :'tr_trip'), 'trip',
  'a maintainer cannot edit a Trip');
SELECT throws_ok(
  format($$UPDATE public."WorkTrackers" SET work_tracker_type_uuid = %L WHERE id = %L$$,
         :'trip_type', :'tr_repair'),
  '42501', NULL,
  'a maintainer cannot turn a Repair / Maintenance tracker into a Trip'
);
UPDATE public."WorkTrackers" SET work_tracker_type_uuid = :'repair_type' WHERE id = :'tr_trip';
SELECT is((SELECT work_tracker_type_uuid::text FROM public."WorkTrackers" WHERE id = :'tr_trip'), :'trip_type',
  'a maintainer cannot turn a Trip into a Repair / Maintenance tracker');

-- Delete
DELETE FROM public."WorkTrackers" WHERE id = :'tr_trip';
SELECT is((SELECT count(*)::int FROM public."WorkTrackers" WHERE id = :'tr_trip'), 1,
  'a maintainer cannot delete a Trip');
DELETE FROM public."WorkTrackers" WHERE id = :'new_repair';
SELECT is((SELECT count(*)::int FROM public."WorkTrackers" WHERE id = :'new_repair'), 0,
  'a maintainer can delete a Repair / Maintenance tracker');

-- Line items: the lines of a tracker of the type, and no other.
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackerLineItems" WHERE id = :'li_repair'), 1,
  'a maintainer reads the lines of a Repair / Maintenance tracker'
);
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackerLineItems" WHERE id = :'li_trip'), 0,
  'a maintainer does not read the lines of a Trip'
);
SELECT lives_ok(
  format($$INSERT INTO public."WorkTrackerLineItems" (work_tracker_uuid, type, unit_amt_cents)
           VALUES (%L, 'maintenance', 5000)$$, :'tr_repair'),
  'a maintainer can add a line to a Repair / Maintenance tracker'
);
SELECT throws_ok(
  format($$INSERT INTO public."WorkTrackerLineItems" (work_tracker_uuid, type, unit_amt_cents)
           VALUES (%L, 'custom', 5000)$$, :'tr_trip'),
  '42501', NULL,
  'a maintainer cannot add a line to a Trip'
);
UPDATE public."WorkTrackerLineItems" SET unit_amt_cents = 12345 WHERE id = :'li_repair';
SELECT is((SELECT unit_amt_cents FROM public."WorkTrackerLineItems" WHERE id = :'li_repair'), 12345,
  'a maintainer can change a line of a Repair / Maintenance tracker');
UPDATE public."WorkTrackerLineItems" SET unit_amt_cents = 1 WHERE id = :'li_trip';
DELETE FROM public."WorkTrackerLineItems" WHERE id = :'li_trip';
RESET ROLE;
SELECT is((SELECT unit_amt_cents FROM public."WorkTrackerLineItems" WHERE id = :'li_trip'), 20000,
  'a maintainer cannot change or delete a line of a Trip');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_maint_one_rw')::text, true);
SELECT throws_ok(
  format($$UPDATE public."WorkTrackerLineItems" SET work_tracker_uuid = %L WHERE id = %L$$,
         :'tr_trip', :'li_repair'),
  '42501', NULL,
  'a maintainer cannot move a line onto a Trip'
);
DELETE FROM public."WorkTrackerLineItems" WHERE id = :'li_repair';
SELECT is((SELECT count(*)::int FROM public."WorkTrackerLineItems" WHERE id = :'li_repair'), 0,
  'a maintainer can delete a line of a Repair / Maintenance tracker');

-- Driver pay tiers: read, never write.
SELECT is(
  (SELECT count(*)::int FROM public."DriverPayRanges" WHERE driver_uuid = :'driver'), 1,
  'a maintainer reads the pay tiers of a driver'
);
SELECT throws_ok(
  format($$INSERT INTO public."DriverPayRanges" (driver_uuid) VALUES (%L)$$, :'driver'),
  '42501', NULL,
  'a maintainer cannot add a pay tier'
);
UPDATE public."DriverPayRanges" SET min_value = 99 WHERE driver_uuid = :'driver';
DELETE FROM public."DriverPayRanges" WHERE driver_uuid = :'driver';
SELECT is((SELECT count(*)::int FROM public."DriverPayRanges" WHERE driver_uuid = :'driver'
            AND min_value IS DISTINCT FROM 99), 1,
  'a maintainer cannot change or delete a pay tier');

-- Addresses: the address of a Repair / Maintenance tracker, never a Trip's or an event's.
UPDATE public."Addresses" SET street = '1 Repair St EDITED' WHERE id = :'addr_repair';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_repair'), '1 Repair St EDITED',
  'a maintainer can change the address of a Repair / Maintenance tracker');
UPDATE public."Addresses" SET street = 'hijacked' WHERE id = :'addr_trip';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_trip'), '2 Trip St',
  'a maintainer cannot change the address of a Trip');
UPDATE public."Addresses" SET street = 'hijacked' WHERE id = :'addr_event';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_event'), '3 Event St',
  'a maintainer cannot change a customer''s event address');
-- The branches that were already there stay: a repair's address and a vendor's address.
UPDATE public."Addresses" SET street = '4 Repair Shop St EDITED' WHERE id = :'addr_maint_event';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_maint_event'), '4 Repair Shop St EDITED',
  'a maintainer can still change the address of a repair');
UPDATE public."Addresses" SET street = '5 Vendor St EDITED' WHERE id = :'addr_vendor';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_vendor'), '5 Vendor St EDITED',
  'a maintainer can still change the address of a vendor (the Vendors page)');
-- The hole: a maintainer links his own tracker to a customer's address, then edits that address.
UPDATE public."WorkTrackers" SET pickup_address_uuid = :'addr_event' WHERE id = :'tr_repair';
UPDATE public."Addresses" SET street = 'hijacked via link' WHERE id = :'addr_event';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_event'), '3 Event St',
  'linking a tracker to an event''s address does not let a maintainer change that address');
UPDATE public."WorkTrackers" SET pickup_address_uuid = NULL WHERE id = :'tr_repair';
-- The same hole for every other owner of an address: a venue, a company (billing and shipping), a
-- sales office, a driver's home, a storage location, and a Trip. The maintainer reads only some of
-- those tables, so the policy must not depend on what he can read.
UPDATE public."WorkTrackers" SET pickup_address_uuid = :'addr_venue' WHERE id = :'tr_repair';
UPDATE public."Addresses" SET street = 'hijacked via link' WHERE id = :'addr_venue';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_venue'), '6 Venue St',
  'linking a tracker to a venue''s address does not let a maintainer change that address');
UPDATE public."WorkTrackers" SET pickup_address_uuid = :'addr_co_bill' WHERE id = :'tr_repair';
UPDATE public."Addresses" SET street = 'hijacked via link' WHERE id = :'addr_co_bill';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_co_bill'), '7 Billing St',
  'linking a tracker to a company''s billing address does not let a maintainer change that address');
UPDATE public."WorkTrackers" SET pickup_address_uuid = :'addr_co_ship' WHERE id = :'tr_repair';
UPDATE public."Addresses" SET street = 'hijacked via link' WHERE id = :'addr_co_ship';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_co_ship'), '8 Shipping St',
  'linking a tracker to a company''s shipping address does not let a maintainer change that address');
UPDATE public."WorkTrackers" SET pickup_address_uuid = :'addr_office' WHERE id = :'tr_repair';
UPDATE public."Addresses" SET street = 'hijacked via link' WHERE id = :'addr_office';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_office'), '9 Office St',
  'linking a tracker to a sales office''s address does not let a maintainer change that address');
UPDATE public."WorkTrackers" SET pickup_address_uuid = :'addr_driver_home' WHERE id = :'tr_repair';
UPDATE public."Addresses" SET street = 'hijacked via link' WHERE id = :'addr_driver_home';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_driver_home'), '10 Home St',
  'linking a tracker to a driver''s home address does not let a maintainer change that address');
UPDATE public."WorkTrackers" SET pickup_address_uuid = :'addr_storage' WHERE id = :'tr_repair';
UPDATE public."Addresses" SET street = 'hijacked via link' WHERE id = :'addr_storage';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_storage'), '11 Yard St',
  'linking a tracker to a storage location''s address does not let a maintainer change that address');
UPDATE public."WorkTrackers" SET pickup_address_uuid = :'addr_trip' WHERE id = :'tr_repair';
UPDATE public."Addresses" SET street = 'hijacked via link' WHERE id = :'addr_trip';
SELECT is((SELECT street FROM public."Addresses" WHERE id = :'addr_trip'), '2 Trip St',
  'linking a tracker to a Trip''s address does not let a maintainer change that address');
UPDATE public."WorkTrackers" SET pickup_address_uuid = NULL WHERE id = :'tr_repair';

-- Notifications: saving, releasing or deleting a tracker tells the driver. A maintainer writes those,
-- to a driver, and reads and changes nothing.
SELECT lives_ok(
  format($$INSERT INTO public."Notifications" (user_id, title, body) VALUES (%L, 'from maintainer', 'released')$$,
         :'user_driver'),
  'a maintainer can write a notification to a driver'
);
-- PowerSync uploads a new row with an upsert (INSERT ... ON CONFLICT DO UPDATE), and Postgres also
-- applies the SELECT policy to the row of an upsert: an insert policy alone fails it with 42501.
SELECT lives_ok(
  format($$INSERT INTO public."Notifications" (id, user_id, title, body) VALUES (gen_random_uuid(), %L, 'from maintainer upsert', 'released')
           ON CONFLICT (id) DO UPDATE SET user_id = EXCLUDED.user_id, title = EXCLUDED.title, body = EXCLUDED.body$$,
         :'user_driver'),
  'a maintainer can write a notification to a driver the way PowerSync uploads it (an upsert)'
);
SELECT throws_ok(
  format($$INSERT INTO public."Notifications" (user_id, title, body) VALUES (%L, 'to admin', 'nope')$$,
         :'user_admin'),
  '42501', NULL,
  'a maintainer cannot write a notification to a user who is not a driver'
);
SELECT throws_ok(
  format($$INSERT INTO public."Notifications" (id, user_id, title, body) VALUES (gen_random_uuid(), %L, 'to admin', 'nope')
           ON CONFLICT (id) DO UPDATE SET user_id = EXCLUDED.user_id, title = EXCLUDED.title, body = EXCLUDED.body$$,
         :'user_admin'),
  '42501', NULL,
  'nor to a user who is not a driver, as an upsert'
);
SELECT is(
  (SELECT count(*)::int FROM public."Notifications" WHERE id = :'n_driver_old'), 1,
  'a maintainer reads a notification addressed to a driver (the upsert needs to see its row)'
);
SELECT is(
  (SELECT count(*)::int FROM public."Notifications" WHERE id = :'n_admin'), 0,
  'a maintainer does not read a notification addressed to someone who is not a driver'
);

-- The other writes of a save, in the form PowerSync uploads them (an upsert of a new row).
SELECT lives_ok(
  format($$INSERT INTO public."WorkTrackers" (id, work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (gen_random_uuid(), %L, %L, %L, '2026-12-23', 'draft')
           ON CONFLICT (id) DO UPDATE SET work_tracker_type_uuid = EXCLUDED.work_tracker_type_uuid, driver_uuid = EXCLUDED.driver_uuid,
             bleacher_uuid = EXCLUDED.bleacher_uuid, date = EXCLUDED.date, status = EXCLUDED.status$$,
         :'repair_type', :'driver', :'bleacher'),
  'a maintainer can upload a new Repair / Maintenance tracker as an upsert'
);
SELECT throws_ok(
  format($$INSERT INTO public."WorkTrackers" (id, work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (gen_random_uuid(), %L, %L, %L, '2026-12-24', 'draft')
           ON CONFLICT (id) DO UPDATE SET work_tracker_type_uuid = EXCLUDED.work_tracker_type_uuid, driver_uuid = EXCLUDED.driver_uuid,
             bleacher_uuid = EXCLUDED.bleacher_uuid, date = EXCLUDED.date, status = EXCLUDED.status$$,
         :'trip_type', :'driver', :'bleacher'),
  '42501', NULL,
  'a maintainer cannot upload a Trip as an upsert'
);
SELECT lives_ok(
  format($$INSERT INTO public."WorkTrackerLineItems" (id, work_tracker_uuid, type, unit_amt_cents)
           VALUES (gen_random_uuid(), %L, 'maintenance', 7000)
           ON CONFLICT (id) DO UPDATE SET work_tracker_uuid = EXCLUDED.work_tracker_uuid, type = EXCLUDED.type,
             unit_amt_cents = EXCLUDED.unit_amt_cents$$, :'tr_repair'),
  'a maintainer can upload a line of a Repair / Maintenance tracker as an upsert'
);
SELECT lives_ok(
  $$INSERT INTO public."Addresses" (id, street, city, state_province)
    VALUES (gen_random_uuid(), '9 Upsert St', 'Toronto', 'ON')
    ON CONFLICT (id) DO UPDATE SET street = EXCLUDED.street, city = EXCLUDED.city, state_province = EXCLUDED.state_province$$,
  'a maintainer can upload a new address as an upsert'
);
UPDATE public."Notifications" SET title = 'hijacked' WHERE user_id = :'user_driver';
DELETE FROM public."Notifications" WHERE user_id = :'user_driver';

-- ═══ A maintainer who is switched off ═══════════════════════════════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_maint_off_rw')::text, true);
SELECT throws_ok(
  format($$INSERT INTO public."WorkTrackers" (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (%L, %L, %L, '2026-12-04', 'draft')$$, :'repair_type', :'driver', :'bleacher'),
  '42501', NULL,
  'an inactive maintainer cannot create a tracker'
);
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackerLineItems" WHERE work_tracker_uuid = :'tr_repair'), 0,
  'an inactive maintainer reads no lines'
);
SELECT throws_ok(
  format($$INSERT INTO public."Notifications" (user_id, title, body) VALUES (%L, 'off', 'nope')$$, :'user_driver'),
  '42501', NULL,
  'an inactive maintainer cannot write a notification'
);

-- ═══ A viewer ═══════════════════════════════════════════════════════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_viewer_rw')::text, true);
SELECT throws_ok(
  format($$INSERT INTO public."WorkTrackers" (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (%L, %L, %L, '2026-12-04', 'draft')$$, :'repair_type', :'driver', :'bleacher'),
  '42501', NULL,
  'a viewer still cannot create a tracker, of any type'
);
UPDATE public."WorkTrackers" SET notes = 'viewer' WHERE id = :'tr_repair';
SELECT is((SELECT notes FROM public."WorkTrackers" WHERE id = :'tr_repair'), 'm1 edited',
  'a viewer still cannot edit a tracker');
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackerLineItems" WHERE id = :'li_trip'), 1,
  'a viewer still reads the lines of every tracker'
);
SELECT is(
  (SELECT count(*)::int FROM public."DriverPayRanges" WHERE driver_uuid = :'driver'), 0,
  'a viewer still does not read pay tiers'
);
SELECT throws_ok(
  format($$INSERT INTO public."Notifications" (user_id, title, body) VALUES (%L, 'viewer', 'nope')$$, :'user_driver'),
  '42501', NULL,
  'a viewer still cannot write a notification'
);

-- ═══ An account manager ═════════════════════════════════════════════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_am_rw')::text, true);
SELECT lives_ok(
  format($$INSERT INTO public."WorkTrackers" (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (%L, %L, %L, '2026-12-17', 'draft')$$, :'trip_type', :'driver', :'bleacher'),
  'an account manager still creates a Trip (and its week group)'
);
SELECT lives_ok(
  format($$INSERT INTO public."WorkTrackers" (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (%L, %L, %L, '2026-12-18', 'draft')$$, :'repair_type', :'driver', :'bleacher'),
  'an account manager still creates a Repair / Maintenance tracker'
);
UPDATE public."WorkTrackers" SET notes = 'am edit' WHERE id = :'tr_trip';
SELECT is((SELECT notes FROM public."WorkTrackers" WHERE id = :'tr_trip'), 'am edit',
  'an account manager still edits a Trip');
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackerLineItems" WHERE id = :'li_trip'), 1,
  'an account manager still reads and sees the lines of a Trip'
);
SELECT is(
  (SELECT count(*)::int FROM public."DriverPayRanges" WHERE driver_uuid = :'driver'), 1,
  'an account manager still reads pay tiers'
);
SELECT lives_ok(
  format($$INSERT INTO public."Notifications" (user_id, title, body) VALUES (%L, 'from am', 'ok')$$, :'user_driver'),
  'an account manager still writes a notification'
);

-- ═══ An administrator ═══════════════════════════════════════════════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_admin_rw')::text, true);
SELECT lives_ok(
  format($$INSERT INTO public."WorkTrackers" (work_tracker_type_uuid, driver_uuid, bleacher_uuid, date, status)
           VALUES (%L, %L, %L, '2026-12-19', 'draft')$$, :'trip_type', :'driver', :'bleacher'),
  'an administrator still creates any tracker'
);
SELECT lives_ok(
  format($$UPDATE public."WorkTrackers" SET notes = 'admin edit' WHERE id = %L$$, :'tr_trip'),
  'an administrator still edits any tracker'
);

-- ═══ What the database holds, read as the owner ═════════════════════════════
RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackerGroups"
    WHERE driver_uuid = :'driver' AND week_start = '2026-12-14'),
  1,
  'the maintainer''s insert created the week group of 14 December, once'
);
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackers"
    WHERE date = '2026-12-03' AND work_tracker_type_uuid = :'repair_type'
      AND worktracker_group_uuid IS NOT NULL),
  1,
  'the tracker the maintainer created sits in a week group, so the driver can be paid'
);
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackers" WHERE id = :'tr_trip' AND notes = 'admin edit'), 1,
  'the trip kept only the edits of the roles that may make them'
);

SELECT is(
  (SELECT count(*)::int FROM public."Notifications" WHERE user_id = :'user_driver' AND title = 'from maintainer'), 1,
  'the notification the maintainer wrote was neither changed nor deleted by them'
);
SELECT is(
  (SELECT count(*)::int FROM public."Notifications" WHERE id = :'n_driver_old' AND title = 'old to driver'), 1,
  'a maintainer, who can read a notification to a driver, still cannot change or delete it'
);

-- The maintainer was not given the week groups themselves.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_maint_one_rw')::text, true);
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackerGroups"), 0,
  'a maintainer still cannot read the week groups (payments) themselves'
);
SELECT is(
  (SELECT count(*)::int FROM public."WorkTrackerTypes"), 0,
  'a maintainer still has no read on the types table through RLS (the helpers see it for them)'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
