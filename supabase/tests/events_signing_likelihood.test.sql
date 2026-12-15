-- ============================================================================
-- Tests for Events.signing_likelihood
-- Migration: 20261215120000_events_signing_likelihood.sql
-- Spec:      docs/specs/signing-likelihood.md (§3.1, §4)
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/events_signing_likelihood.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- What it pins down:
--   * the column is a nullable integer with no default, and the range constraint is there;
--   * NULL, 0 and 100 are accepted; -1 and 101 are refused with 23514 (check_violation);
--   * an admin and an account manager change it; an accountant-only user is refused with 42501 and
--     the row is read back unchanged; a viewer changes nothing;
--   * changing it does not move content_hash or contract_hash, so a quote does not look "changed".
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(17);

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
VALUES ('7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5', 'Inactive')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Acct', 'Only', 'sl_acct@test.com', 'clerk_sl_acct', false, false)
RETURNING id AS user_acct \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_acct', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Plain', 'Admin', 'sl_admin@test.com', 'clerk_sl_admin', true, false)
RETURNING id AS user_admin \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Plain', 'AM', 'sl_am@test.com', 'clerk_sl_am', false, false)
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Plain', 'Viewer', 'sl_viewer@test.com', 'clerk_sl_viewer', false, true)
RETURNING id AS user_viewer \gset

INSERT INTO public."Events"
  (event_name, event_start, event_end, lenient, must_be_clean, event_status, contract_revenue_cents)
VALUES
  ('Likelihood probe event', '2026-07-01', '2026-07-02', false, false, 'quoted', 100000)
RETURNING id AS event \gset

SELECT content_hash AS hash_content, contract_hash AS hash_contract
  FROM public."Events" WHERE id = :'event' \gset

-- ═══ THE COLUMN ═════════════════════════════════════════════════════════════

SELECT col_type_is('public', 'Events', 'signing_likelihood', 'integer',
  'signing_likelihood is an integer');
SELECT col_is_null('public', 'Events', 'signing_likelihood', 'signing_likelihood may be NULL');
SELECT col_hasnt_default('public', 'Events', 'signing_likelihood',
  'signing_likelihood has no default: not set until someone types it');
SELECT is((SELECT signing_likelihood FROM public."Events" WHERE id = :'event'), NULL,
  'a new event starts with signing_likelihood not set');
SELECT is(
  (SELECT count(*)::int FROM pg_constraint
    WHERE conrelid = 'public."Events"'::regclass
      AND conname = 'events_signing_likelihood_range' AND contype = 'c'),
  1, 'the range constraint events_signing_likelihood_range exists');

-- ═══ THE RANGE (as the table owner, so RLS is not in the way) ═══════════════

SELECT lives_ok(
  format('UPDATE public."Events" SET signing_likelihood = 0 WHERE id = %L', :'event'),
  '0 is accepted');
SELECT lives_ok(
  format('UPDATE public."Events" SET signing_likelihood = 100 WHERE id = %L', :'event'),
  '100 is accepted');
SELECT lives_ok(
  format('UPDATE public."Events" SET signing_likelihood = NULL WHERE id = %L', :'event'),
  'NULL (not set) is accepted');
SELECT throws_ok(
  format('UPDATE public."Events" SET signing_likelihood = -1 WHERE id = %L', :'event'),
  '23514', NULL, '-1 is refused with a check violation');
SELECT throws_ok(
  format('UPDATE public."Events" SET signing_likelihood = 101 WHERE id = %L', :'event'),
  '23514', NULL, '101 is refused with a check violation');

-- ═══ WHO MAY WRITE IT ═══════════════════════════════════════════════════════

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_sl_admin')::text, true);
SELECT is(
  public.test_rows_affected(format('UPDATE public."Events" SET signing_likelihood = 40 WHERE id = %L', :'event')),
  1, 'an admin changes signing_likelihood');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_sl_am')::text, true);
SELECT is(
  public.test_rows_affected(format('UPDATE public."Events" SET signing_likelihood = 60 WHERE id = %L', :'event')),
  1, 'an account manager changes signing_likelihood');
SELECT is((SELECT signing_likelihood FROM public."Events" WHERE id = :'event'), 60,
  '...and the row really changed');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_sl_acct')::text, true);
SELECT throws_ok(
  format('UPDATE public."Events" SET signing_likelihood = 10 WHERE id = %L', :'event'),
  '42501', NULL, 'an accountant-only user cannot change signing_likelihood');
SELECT is((SELECT signing_likelihood FROM public."Events" WHERE id = :'event'), 60,
  '...and it is unchanged');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_sl_viewer')::text, true);
SELECT is(
  public.test_rows_affected(format('UPDATE public."Events" SET signing_likelihood = 10 WHERE id = %L', :'event')),
  0, 'a viewer changes nothing');

RESET ROLE;

-- ═══ THE HASHES ═════════════════════════════════════════════════════════════

SELECT ok(
  (SELECT content_hash = :'hash_content' AND contract_hash = :'hash_contract'
     FROM public."Events" WHERE id = :'event'),
  'changing signing_likelihood leaves content_hash and contract_hash as they were');

SELECT * FROM finish();
ROLLBACK;
