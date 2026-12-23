-- ============================================================================
-- Tests for the column guard on Users: nobody gives themselves a role
-- Migration: 20261224140000_guard_users_columns.sql
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/users_columns_guard.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- RLS decides which rows a user may write: their own, or every row for an admin. It cannot decide
-- which columns, and it does not try to: that is the guard's job. So every refusal below is an
-- UPDATE or INSERT that RLS lets through, and the guard's own message is asserted.
--
-- What it pins down:
--   * a user with no role, a driver, a viewer, an account manager and a deactivated admin cannot
--     make themselves an administrator, and a deactivated account cannot switch itself back on;
--   * someone who is not an admin changes only their own name, phone, avatar, push token and
--     "last read" stamps;
--   * an account manager still invites people and may still give themselves the Viewer role;
--   * an admin, the server (service_role) and Supabase Studio (postgres) are not fenced.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(31);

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

INSERT INTO public."UserStatuses" (id, status)
VALUES ('75dfeb9e-6c28-4839-a91c-a7333b0921c6', 'Invited'),
       ('5d314da7-0a1e-4294-b012-ab74f6e07cd6', 'Active'),
       ('7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5', 'Inactive')
ON CONFLICT (id) DO NOTHING;

\set invited '75dfeb9e-6c28-4839-a91c-a7333b0921c6'
\set active '5d314da7-0a1e-4294-b012-ab74f6e07cd6'
\set inactive '7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5'

INSERT INTO public."Users" (email, clerk_user_id, is_admin, status_uuid)
VALUES ('ug_admin@test.com', 'clerk_ug_admin', true, :'active')
RETURNING id AS user_admin \gset

INSERT INTO public."Users" (email, clerk_user_id, is_admin, status_uuid)
VALUES ('ug_admin_off@test.com', 'clerk_ug_admin_off', true, :'inactive')
RETURNING id AS user_admin_off \gset

INSERT INTO public."Users" (email, clerk_user_id, status_uuid)
VALUES ('ug_am@test.com', 'clerk_ug_am', :'active')
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."Users" (email, clerk_user_id, status_uuid)
VALUES ('ug_am_off@test.com', 'clerk_ug_am_off', :'inactive')
RETURNING id AS user_am_off \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am_off', true);

INSERT INTO public."Users" (email, clerk_user_id, status_uuid)
VALUES ('ug_plain@test.com', 'clerk_ug_plain', :'active')
RETURNING id AS user_plain \gset

INSERT INTO public."Users" (email, clerk_user_id, status_uuid)
VALUES ('ug_driver@test.com', 'clerk_ug_driver', :'active')
RETURNING id AS user_driver \gset
INSERT INTO public."Drivers" (user_uuid, is_active) VALUES (:'user_driver', true);

INSERT INTO public."Users" (email, clerk_user_id, is_viewer, status_uuid)
VALUES ('ug_viewer@test.com', 'clerk_ug_viewer', true, :'active')
RETURNING id AS user_viewer \gset

\set refused_update 'Only an administrator can change this field of a user'
\set refused_insert 'Only an administrator can create a user with these values'

-- psql does not substitute variables inside a quoted string, so the statements are built by format().
CREATE FUNCTION public.test_set_own(col text, val text) RETURNS text
LANGUAGE sql AS $$
  SELECT format(
    'UPDATE public."Users" SET %I = %s WHERE clerk_user_id = (auth.jwt() ->> ''sub'')', col, val
  );
$$;

-- ── A user with no role ─────────────────────────────────────────────────────

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_ug_plain')::text, true);

SELECT throws_ok(public.test_set_own('is_admin', 'true'), '42501', :'refused_update',
  'a user with no role cannot make themselves an admin');
SELECT throws_ok(public.test_set_own('is_viewer', 'true'), '42501', :'refused_update',
  'nor a viewer');
SELECT throws_ok(public.test_set_own('email', quote_literal('ug_other@test.com')), '42501',
  :'refused_update', 'nor change their email');
SELECT throws_ok(public.test_set_own('clerk_user_id', quote_literal('clerk_ug_other')), '42501',
  :'refused_update', 'nor the login the row belongs to');
SELECT throws_ok(public.test_set_own('status_uuid', 'NULL'), '42501', :'refused_update',
  'nor their status');
SELECT throws_ok(public.test_set_own('role', '2'), '42501', :'refused_update',
  'nor the legacy role number');

SELECT lives_ok(
  $q$UPDATE public."Users"
        SET first_name = 'New', last_name = 'Name', phone = '555', avatar_image_url = 'a.png',
            expo_push_token = 'token', changelog_last_read_at = now(),
            changelog_announcement_seen = '1.52.0',
            inspection_queue_last_seen_at = now()
      WHERE clerk_user_id = 'clerk_ug_plain'$q$,
  'their own name, phone, avatar, push token and read stamps still save');

-- ── A driver and a viewer ───────────────────────────────────────────────────

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_ug_driver')::text, true);
SELECT throws_ok(public.test_set_own('is_admin', 'true'), '42501', :'refused_update',
  'a driver cannot make themselves an admin');
SELECT throws_ok(public.test_set_own('is_viewer', 'true'), '42501', :'refused_update',
  'nor a viewer, who reads everything');
SELECT lives_ok(public.test_set_own('expo_push_token', quote_literal('driver-token')),
  'the driver app still saves its push token');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_ug_viewer')::text, true);
SELECT throws_ok(public.test_set_own('is_admin', 'true'), '42501', :'refused_update',
  'a viewer cannot make themselves an admin');

-- ── A deactivated admin ─────────────────────────────────────────────────────

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_ug_admin_off')::text, true);
SELECT throws_ok(public.test_set_own('status_uuid', 'NULL'), '42501', :'refused_update',
  'a deactivated admin cannot clear their status');
SELECT throws_ok(public.test_set_own('status_uuid', quote_literal(:'active')), '42501',
  :'refused_update', 'nor set themselves active');

-- ── An account manager ──────────────────────────────────────────────────────

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_ug_am')::text, true);

SELECT throws_ok(public.test_set_own('is_admin', 'true'), '42501', :'refused_update',
  'an account manager cannot make themselves an admin');
SELECT throws_ok(
  $q$INSERT INTO public."Users" (email, is_admin, status_uuid)
     VALUES ('ug_new_admin@test.com', true, '75dfeb9e-6c28-4839-a91c-a7333b0921c6')$q$,
  '42501', :'refused_insert', 'nor create an admin');
SELECT throws_ok(
  $q$INSERT INTO public."Users" (email, clerk_user_id, status_uuid)
     VALUES ('ug_linked@test.com', 'clerk_ug_linked', '75dfeb9e-6c28-4839-a91c-a7333b0921c6')$q$,
  '42501', :'refused_insert', 'nor create a user already tied to a login');
SELECT throws_ok(
  $q$INSERT INTO public."Users" (email, status_uuid)
     VALUES ('ug_live@test.com', '5d314da7-0a1e-4294-b012-ab74f6e07cd6')$q$,
  '42501', :'refused_insert', 'nor create a user who is active without an invite');
SELECT throws_ok(
  $q$INSERT INTO public."Users" (email, status_uuid)
     VALUES ('ug_am@test.com', '75dfeb9e-6c28-4839-a91c-a7333b0921c6')
     ON CONFLICT (email) DO UPDATE SET is_admin = true$q$,
  '42501', :'refused_update', 'nor become an admin through an upsert on their own row');

SELECT lives_ok(
  $q$INSERT INTO public."Users" (first_name, last_name, email, is_admin, is_viewer, status_uuid)
     VALUES ('In', 'Vited', 'ug_invited@test.com', false, true,
             '75dfeb9e-6c28-4839-a91c-a7333b0921c6')$q$,
  'an account manager still invites a viewer');
SELECT lives_ok(
  $q$UPDATE public."Users"
        SET first_name = 'Am', last_name = 'Self', email = 'ug_am@test.com', is_admin = false,
            is_viewer = false
      WHERE clerk_user_id = 'clerk_ug_am'$q$,
  'their own Team form save, which repeats the unchanged email and flags, still works');
SELECT lives_ok(public.test_set_own('is_viewer', 'true'),
  'and they may still give themselves the Viewer role');
SELECT is(
  public.test_rows_affected(
    $q$UPDATE public."Users" SET is_admin = true WHERE email = 'ug_plain@test.com'$q$),
  0, 'someone else''s row is still out of reach (RLS)');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_ug_am_off')::text, true);
SELECT throws_ok(public.test_set_own('is_viewer', 'true'), '42501', :'refused_update',
  'a deactivated account manager cannot give themselves the Viewer role');

-- ── An admin ────────────────────────────────────────────────────────────────

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_ug_admin')::text, true);
SELECT is(
  public.test_rows_affected(
    $q$UPDATE public."Users" SET is_admin = true WHERE email = 'ug_viewer@test.com'$q$),
  1, 'an admin makes someone else an admin');
SELECT is(
  public.test_rows_affected(
    $q$UPDATE public."Users" SET status_uuid = '7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5'
        WHERE email = 'ug_viewer@test.com'$q$),
  1, 'and deactivates them');
SELECT lives_ok(
  $q$INSERT INTO public."Users" (email, is_admin, status_uuid)
     VALUES ('ug_by_admin@test.com', true, '75dfeb9e-6c28-4839-a91c-a7333b0921c6')$q$,
  'and invites another admin');

-- ── The server and Supabase Studio ──────────────────────────────────────────

RESET ROLE;
SET LOCAL ROLE service_role;
SELECT lives_ok(
  $q$UPDATE public."Users"
        SET is_viewer = true, status_uuid = '5d314da7-0a1e-4294-b012-ab74f6e07cd6',
            clerk_user_id = 'clerk_ug_webhook'
      WHERE email = 'ug_invited@test.com'$q$,
  'the server still links a login and activates the account');

RESET ROLE;
SELECT lives_ok(
  $q$UPDATE public."Users" SET is_admin = true WHERE email = 'ug_invited@test.com'$q$,
  'a change made in Supabase Studio still applies');

-- ── What the attacks left behind ────────────────────────────────────────────

SELECT is(
  (SELECT count(*)::int FROM public."Users"
    WHERE id IN (:'user_plain', :'user_driver', :'user_am', :'user_am_off') AND is_admin),
  0, 'no attacker became an admin');
SELECT is(
  (SELECT status_uuid FROM public."Users" WHERE id = :'user_admin_off'),
  :'inactive'::uuid, 'the deactivated admin stayed deactivated');
SELECT is(
  (SELECT count(*)::int FROM public."Users"
    WHERE email IN ('ug_new_admin@test.com', 'ug_linked@test.com', 'ug_live@test.com')),
  0, 'no refused insert left a row');

SELECT * FROM finish();
ROLLBACK;
