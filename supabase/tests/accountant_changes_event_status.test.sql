-- ============================================================================
-- Tests for the Accountant changing the status of an Event
-- Migration: 20261202130000_accountant_changes_event_status.sql
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/accountant_changes_event_status.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- What it pins down:
--   * an accountant-only user changes the status the way the app writes it (event_status together
--     with booked_at, lost_reason and lost_reason_note) through every move the status button offers,
--     and the row really changes;
--   * the hide_lead_alert flip of a website request ("Responded") works on its own;
--   * booked_at and the lost reason are NOT changeable on their own — only in an update that changes
--     event_status — and a status change that smuggles another column in is refused as a whole;
--   * every other column is still refused with 42501 and the row read back unchanged;
--   * the BEFORE and AFTER triggers a status change fires (quote_sent_at, booked_at, the SECURITY
--     DEFINER ones) run without the guard refusing them;
--   * an accountant still cannot insert or delete an Events row;
--   * admin and account manager change the status as before, a viewer and a deactivated accountant
--     still cannot update.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(40);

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
VALUES ('7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5', 'Inactive')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Acct', 'Only', 'st_acct@test.com', 'clerk_st_acct', false, false)
RETURNING id AS user_acct \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_acct', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Acct', 'Inactive', 'st_acct_off@test.com', 'clerk_st_acct_off', false, false)
RETURNING id AS user_acct_off \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_acct_off', false);

-- Both roles at once: roles are additive, so this user is not fenced.
INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Acct', 'AndAM', 'st_both@test.com', 'clerk_st_both', false, false)
RETURNING id AS user_both \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_both', true);
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_both', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Plain', 'Admin', 'st_admin@test.com', 'clerk_st_admin', true, false)
RETURNING id AS user_admin \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Plain', 'AM', 'st_am@test.com', 'clerk_st_am', false, false)
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Plain', 'Viewer', 'st_viewer@test.com', 'clerk_st_viewer', false, true)
RETURNING id AS user_viewer \gset

-- The quote the accountant works on, and a draft (so quote_sent_at is empty before the first send).
INSERT INTO public."Events"
  (event_name, event_start, event_end, lenient, must_be_clean, event_status, contract_revenue_cents, notes)
VALUES
  ('Status probe event', '2026-07-01', '2026-07-02', false, false, 'quoted', 100000, 'original notes')
RETURNING id AS event \gset

INSERT INTO public."Events"
  (event_name, event_start, event_end, lenient, must_be_clean, event_status, contract_revenue_cents)
VALUES
  ('Status probe draft', '2026-07-01', '2026-07-02', false, false, 'draft', 100000)
RETURNING id AS draft \gset

-- A quote whose first installment is "On signing" (no date until it is booked).
INSERT INTO public."Events"
  (event_name, event_start, event_end, lenient, must_be_clean, event_status, contract_revenue_cents)
VALUES
  ('Status probe on signing', '2026-07-01', '2026-07-02', false, false, 'quoted', 100000)
RETURNING id AS signing \gset
INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency, due_on_signing)
VALUES (gen_random_uuid(), :'signing', NULL, 10000, 'USD', true);

-- ═══ THE ACCOUNTANT: the status, the way the app writes it ═══════════════════

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_st_acct')::text, true);

-- Quote Sent → Quote Signed: event_status and booked_at, lost fields cleared (as changeQuoteStatus).
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''booked'', lost_reason = NULL, lost_reason_note = NULL, booked_at = now() WHERE id = %L', :'event')),
  1, 'an accountant can set a quote to booked, as the app writes it');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event'), 'booked',
  '...and the status really changed');
SELECT isnt((SELECT booked_at FROM public."Events" WHERE id = :'event'), NULL::timestamptz,
  '...and the booked date is set');

-- Quote Signed → Quote Sent: the booked date goes.
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''quoted'', lost_reason = NULL, lost_reason_note = NULL, booked_at = NULL WHERE id = %L', :'event')),
  1, 'an accountant can move a booked quote back to quoted');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event'), 'quoted',
  '...and the status really changed back');
SELECT is((SELECT booked_at FROM public."Events" WHERE id = :'event'), NULL::timestamptz,
  '...and the booked date is cleared');

-- → Lost, with a reason.
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''lost'', lost_reason = ''sold_out'', lost_reason_note = NULL, booked_at = NULL WHERE id = %L', :'event')),
  1, 'an accountant can mark a quote lost, with the reason');
SELECT is((SELECT lost_reason::text FROM public."Events" WHERE id = :'event'), 'sold_out',
  '...and the lost reason is saved');

-- Lost → Quote Sent: the reason goes.
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''quoted'', lost_reason = NULL, lost_reason_note = NULL, booked_at = NULL WHERE id = %L', :'event')),
  1, 'an accountant can bring a lost quote back');
SELECT is((SELECT lost_reason::text FROM public."Events" WHERE id = :'event'), NULL,
  '...and the lost reason is cleared');

-- Quote Signed → Unsigned Changes comes from the database only, but → Booked from Unsigned Changes
-- is the accountant's to do (the app keeps booked_at there: it sends no booked_at).
UPDATE public."Events" SET event_status = 'unsigned_changes' WHERE id = :'event';
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event'), 'unsigned_changes',
  'setup: the event is in unsigned_changes (set as the accountant: only event_status changed)');
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''booked'', lost_reason = NULL, lost_reason_note = NULL WHERE id = %L', :'event')),
  1, 'an accountant can move unsigned changes back to booked without sending a booked date');

-- The triggers a status change fires still run: set_quote_sent_at (BEFORE, after the guard in name
-- order), and the SECURITY DEFINER AFTER triggers (installment fill, AR tasks, work tracker links).
SELECT is((SELECT quote_sent_at IS NULL FROM public."Events" WHERE id = :'draft'), true,
  'setup: a draft has no quote_sent_at');
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''quoted'', lost_reason = NULL, lost_reason_note = NULL, booked_at = NULL WHERE id = %L', :'draft')),
  1, 'an accountant can set a draft to quoted');
SELECT is((SELECT quote_sent_at IS NOT NULL FROM public."Events" WHERE id = :'draft'), true,
  '...and the BEFORE trigger set quote_sent_at after the guard had looked');

-- A status change and the QuickBooks flag in one update: both are the accountant's.
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''lost'', lost_reason = ''other'', lost_reason_note = ''no budget'', booked_at = NULL, is_qbo = true WHERE id = %L', :'draft')),
  1, 'a status change together with is_qbo is allowed');

-- Booking fires the SECURITY DEFINER installment fill (fill_on_signing_installment_on_event): the
-- accountant has no right to write that date by hand through anyone else's path, yet booking must
-- still stamp the marked installment with today's Toronto day.
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''booked'', lost_reason = NULL, lost_reason_note = NULL, booked_at = now() WHERE id = %L', :'signing')),
  1, 'an accountant can book a quote whose first installment is On signing');
SELECT is(
  (SELECT due_date FROM public."PaymentInstallments" WHERE event_uuid = :'signing'),
  (now() AT TIME ZONE 'America/Toronto')::date,
  '...and the AFTER trigger gave that installment the day it was booked');

-- ═══ THE ACCOUNTANT: the lead flip, on its own ═════════════════════════════

SELECT is(
  public.test_rows_affected(format('UPDATE public."Events" SET hide_lead_alert = true WHERE id = %L', :'event')),
  1, 'an accountant can mark a website request as responded');
SELECT is((SELECT hide_lead_alert FROM public."Events" WHERE id = :'event'), true,
  '...and the row really changed');
SELECT is(
  public.test_rows_affected(format('UPDATE public."Events" SET hide_lead_alert = false WHERE id = %L', :'event')),
  1, 'an accountant can put it back to waiting for a response');

-- ═══ THE ACCOUNTANT: still nothing else ═════════════════════════════════════

-- The booked date and the lost reason move only with a status change.
SELECT throws_ok(
  format('UPDATE public."Events" SET booked_at = ''2020-01-01 12:00:00+00'' WHERE id = %L', :'event'),
  '42501', NULL, 'an accountant cannot change booked_at on its own');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event'), 'booked',
  '...and the status is as it was');

SELECT throws_ok(
  format('UPDATE public."Events" SET lost_reason = ''sold_out'' WHERE id = %L', :'event'),
  '42501', NULL, 'an accountant cannot change lost_reason on its own');
SELECT is((SELECT lost_reason::text FROM public."Events" WHERE id = :'event'), NULL,
  '...and lost_reason is unchanged');

SELECT throws_ok(
  format('UPDATE public."Events" SET lost_reason_note = ''x'' WHERE id = %L', :'event'),
  '42501', NULL, 'an accountant cannot change lost_reason_note on its own');

-- A status change that carries another column is refused as a whole.
SELECT throws_ok(
  format('UPDATE public."Events" SET event_status = ''quoted'', booked_at = NULL, notes = ''smuggled'' WHERE id = %L', :'event'),
  '42501', NULL, 'a status change together with notes is refused');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event'), 'booked',
  '...and the status stays as it was');
SELECT is((SELECT notes FROM public."Events" WHERE id = :'event'), 'original notes',
  '...and notes is unchanged');

SELECT throws_ok(
  format('UPDATE public."Events" SET event_status = ''quoted'', booked_at = NULL, deleted = true WHERE id = %L', :'event'),
  '42501', NULL, 'a status change together with deleted is refused');
SELECT is((SELECT deleted FROM public."Events" WHERE id = :'event'), false,
  '...and deleted is unchanged');

SELECT throws_ok(
  format('UPDATE public."Events" SET event_name = ''AR edited'' WHERE id = %L', :'event'),
  '42501', NULL, 'an accountant still cannot change event_name');

-- No insert, no delete.
SELECT throws_ok(
  'INSERT INTO public."Events" (event_name, event_start, event_end, lenient, must_be_clean) VALUES (''Status intruder'', ''2026-07-01'', ''2026-07-02'', false, false)',
  '42501', NULL, 'an accountant cannot create an Event');
SELECT is(
  public.test_rows_affected(format('DELETE FROM public."Events" WHERE id = %L', :'event')),
  0, 'an accountant cannot delete an Event');

-- The change-log row the app writes next to a status change: its insert policy is open.
SELECT lives_ok(
  format('INSERT INTO public."EventChangeLog" (event_uuid, changed_by_user_uuid, field_name, prev_value, next_value, action_type) VALUES (%L, %L, ''event_status'', ''quoted'', ''booked'', ''status_change'')', :'event', :'user_acct'),
  'the EventChangeLog row an accountant writes for a status change is accepted');

-- ═══ Other people ═════════════════════════════════════════════════════════════

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_st_both')::text, true);
SELECT is(
  public.test_rows_affected(format('UPDATE public."Events" SET notes = ''both roles'' WHERE id = %L', :'event')),
  1, 'an accountant who is also an account manager can still change other columns');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_st_admin')::text, true);
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''quoted'', booked_at = NULL WHERE id = %L', :'event')),
  1, 'an admin can still change the status');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_st_am')::text, true);
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''booked'', booked_at = now() WHERE id = %L', :'event')),
  1, 'an account manager can still change the status');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_st_viewer')::text, true);
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''quoted'', booked_at = NULL WHERE id = %L', :'event')),
  0, 'a viewer still cannot change the status');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_st_acct_off')::text, true);
SELECT is(
  public.test_rows_affected(format(
    'UPDATE public."Events" SET event_status = ''quoted'', booked_at = NULL WHERE id = %L', :'event')),
  0, 'a deactivated accountant cannot change the status');

RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
