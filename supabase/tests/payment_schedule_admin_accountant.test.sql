-- ============================================================================
-- Tests for "admin and accountant change the payment schedule and the first installment's date"
-- Migration: 20261202120000_payment_schedule_admin_accountant.sql
-- Spec:      docs/specs/payment-schedule-admin-accountant-edit.md (§3.2, §5)
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/payment_schedule_admin_accountant.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- Two kinds of refusal, and the test tells them apart:
--   * the guard and RLS WITH CHECK RAISE (42501): asserted with throws_ok;
--   * a policy USING that does not name the caller merely FILTERS the row out: the statement
--     matches no row and raises nothing, asserted as "0 rows affected".
-- Either way the row is read back afterwards.
--
-- What it pins down:
--   * an accountant-only user inserts, updates and deletes installments of any event, and changes
--     the date of the marked (first) row; an account manager still writes only on their own events;
--     a viewer and a maintainer write nothing;
--   * the guard: an account manager is refused (42501) a new date on the marked row, an insert of a
--     marked row with a date and the removal of the mark, and still changes the marked row's
--     percentage, another row's date, and inserts a marked row with no date; an admin, an
--     accountant and a user who is both account manager and accountant pass;
--   * the fill of the first date (SECURITY DEFINER, run by a booking an account manager makes)
--     is not refused, and never overwrites a date set by hand;
--   * a first-date change moves neither hash, but it voids the active signature and moves the booked
--     event to unsigned_changes, like a percentage or another date does, when a signed-in user
--     makes it; the first booking's own fill, and a correction made straight in the database, void
--     nothing;
--   * the accountant's EventChangeLog row is accepted.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(52);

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

-- A booked event with an active signature and two installments (the first is the marked one):
-- what the sign route leaves behind. Returns the ids and the contract hash the signature holds.
CREATE FUNCTION public.test_signed_event(p_terms uuid, p_creator uuid, p_name text)
RETURNS TABLE (ev uuid, first_id uuid, second_id uuid, sig uuid, hash text)
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public."Events" (id, event_name, event_start, event_end, lenient, must_be_clean,
                               event_status, tax_percent, tax_amount_cents,
                               terms_and_conditions_uuid, created_by_user_uuid)
  VALUES (gen_random_uuid(), p_name, '2027-03-01', '2027-03-02', false, false, 'quoted', 0, 0,
          p_terms, p_creator)
  RETURNING id INTO ev;
  INSERT INTO public."EventLineItems" (id, event_uuid, header, quantity, value_cents, currency,
                                       is_template, deleted)
  VALUES (gen_random_uuid(), ev, 'Item', 1, 100000, 'USD', false, false);
  INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency,
                                            due_on_signing)
  VALUES (gen_random_uuid(), ev, '2026-11-26', 5000, 'USD', true) RETURNING id INTO first_id;
  INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency,
                                            due_on_signing)
  VALUES (gen_random_uuid(), ev, '2027-02-22', 5000, 'USD', false) RETURNING id INTO second_id;
  SELECT contract_hash INTO hash FROM public."Events" WHERE id = ev;
  INSERT INTO public."ContractSignatures" (id, event_uuid, terms_and_conditions_uuid, signer_name,
                                           signed_at, status, signed_contract_hash)
  VALUES (gen_random_uuid(), ev, p_terms, 'Jordan Ellis', '2026-11-26 15:00:00+00', 'active', hash)
  RETURNING id INTO sig;
  UPDATE public."Events" SET event_status = 'booked' WHERE id = ev;
  RETURN NEXT;
END;
$$;

-- Run the deferred Collections triggers per statement, so that the accountant's writes go through
-- the whole chain (hashes, signature invalidation, receivables) inside this transaction.
SET CONSTRAINTS ALL IMMEDIATE;

-- ── Fixtures ────────────────────────────────────────────────────────────────

INSERT INTO public."TermsAndConditions" (id, name, html_content)
VALUES (gen_random_uuid(), 'Schedule edit T&C', '<p>terms</p>')
RETURNING id AS terms \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Sched', 'Admin', 'se_admin@test.com', 'clerk_se_admin', true, false)
RETURNING id AS user_admin \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Sched', 'Acct', 'se_acct@test.com', 'clerk_se_acct', false, false)
RETURNING id AS user_acct \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_acct', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Sched', 'Both', 'se_both@test.com', 'clerk_se_both', false, false)
RETURNING id AS user_both \gset
INSERT INTO public."Accountants" (user_uuid, is_active) VALUES (:'user_both', true);
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_both', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Sched', 'Manager', 'se_am@test.com', 'clerk_se_am', false, false)
RETURNING id AS user_am \gset
INSERT INTO public."AccountManagers" (user_uuid, is_active) VALUES (:'user_am', true);

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Sched', 'Viewer', 'se_viewer@test.com', 'clerk_se_viewer', false, true)
RETURNING id AS user_viewer \gset

INSERT INTO public."Users" (first_name, last_name, email, clerk_user_id, is_admin, is_viewer)
VALUES ('Sched', 'Maintainer', 'se_maint@test.com', 'clerk_se_maint', false, false)
RETURNING id AS user_maint \gset
INSERT INTO public."Maintainers" (user_uuid, is_active) VALUES (:'user_maint', true);

-- Event A: booked and signed. Its first date is changed. Event D: its second date. Event P: a
-- percentage. Event X: the first date, by an admin. Event S: the first date, straight in the database.
SELECT ev AS event_a, first_id AS a_first, second_id AS a_second, sig AS a_sig, hash AS a_hash0
FROM public.test_signed_event(:'terms', :'user_admin', 'ScheduleEdit A signed') \gset
SELECT ev AS event_d, second_id AS d_second, sig AS d_sig
FROM public.test_signed_event(:'terms', :'user_admin', 'ScheduleEdit D signed') \gset
SELECT ev AS event_p, first_id AS p_first, second_id AS p_second, sig AS p_sig
FROM public.test_signed_event(:'terms', :'user_admin', 'ScheduleEdit P signed') \gset
SELECT ev AS event_x, first_id AS x_first, sig AS x_sig
FROM public.test_signed_event(:'terms', :'user_admin', 'ScheduleEdit X signed') \gset
SELECT ev AS event_s, first_id AS s_first, sig AS s_sig
FROM public.test_signed_event(:'terms', :'user_admin', 'ScheduleEdit S signed') \gset

-- Event M: created by the account manager, booked, two installments.
INSERT INTO public."Events" (id, event_name, event_start, event_end, lenient, must_be_clean,
                             event_status, tax_percent, tax_amount_cents, created_by_user_uuid)
VALUES (gen_random_uuid(), 'ScheduleEdit M own', '2027-03-01', '2027-03-02', false, false,
        'booked', 0, 0, :'user_am')
RETURNING id AS event_m \gset
INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency,
                                          due_on_signing)
VALUES (gen_random_uuid(), :'event_m', '2026-11-26', 5000, 'USD', true) RETURNING id AS m_first \gset
INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency,
                                          due_on_signing)
VALUES (gen_random_uuid(), :'event_m', '2027-02-22', 5000, 'USD', false) RETURNING id AS m_second \gset

-- Event Q: created by the account manager, a quote never booked: the marked row has no date.
INSERT INTO public."Events" (id, event_name, event_start, event_end, lenient, must_be_clean,
                             event_status, tax_percent, tax_amount_cents, created_by_user_uuid)
VALUES (gen_random_uuid(), 'ScheduleEdit Q quote', '2027-03-01', '2027-03-02', false, false,
        'quoted', 0, 0, :'user_am')
RETURNING id AS event_q \gset
INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency,
                                          due_on_signing)
VALUES (gen_random_uuid(), :'event_q', NULL, 10000, 'USD', true) RETURNING id AS q_first \gset

-- Event F: created by the account manager, a quote signed before it was booked: the marked row has no
-- date yet, and the first booking is what writes it.
INSERT INTO public."Events" (id, event_name, event_start, event_end, lenient, must_be_clean,
                             event_status, tax_percent, tax_amount_cents, terms_and_conditions_uuid,
                             created_by_user_uuid)
VALUES (gen_random_uuid(), 'ScheduleEdit F signed first', '2027-03-01', '2027-03-02', false, false,
        'quoted', 0, 0, :'terms', :'user_am')
RETURNING id AS event_f \gset
INSERT INTO public."EventLineItems" (id, event_uuid, header, quantity, value_cents, currency,
                                     is_template, deleted)
VALUES (gen_random_uuid(), :'event_f', 'Item', 1, 100000, 'USD', false, false);
INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency,
                                          due_on_signing)
VALUES (gen_random_uuid(), :'event_f', NULL, 10000, 'USD', true) RETURNING id AS f_first \gset
SELECT contract_hash AS f_hash FROM public."Events" WHERE id = :'event_f' \gset
INSERT INTO public."ContractSignatures" (id, event_uuid, terms_and_conditions_uuid, signer_name,
                                         signed_at, status, signed_contract_hash)
VALUES (gen_random_uuid(), :'event_f', :'terms', 'Jordan Ellis', '2026-11-26 15:00:00+00',
        'active', :'f_hash')
RETURNING id AS f_sig \gset

-- ═══ A CORRECTION MADE STRAIGHT IN THE DATABASE (the owner, not a signed-in user) ══════════════

UPDATE public."PaymentInstallments" SET due_date = '2026-12-01' WHERE id = :'s_first';
SELECT is((SELECT status::text FROM public."ContractSignatures" WHERE id = :'s_sig'), 'active',
  'a correction of the first date made straight in the database voids no signature');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event_s'), 'booked',
  '...and the event stays booked');

-- ═══ ACCOUNTANT ONLY ════════════════════════════════════════════════════════

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_se_acct')::text, true);

-- The first date moves: no hash moves, but the signature is voided and the booking is unsigned.
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2026-12-15', :'a_first')),
  1, 'an accountant changes the date of the marked row on any event');
SELECT is((SELECT due_date FROM public."PaymentInstallments" WHERE id = :'a_first'), '2026-12-15'::date,
  '...and the date really changed');
SELECT is((SELECT contract_hash FROM public."Events" WHERE id = :'event_a'), :'a_hash0',
  '...and the contract hash did not move: the date is not contract material');
SELECT is((SELECT status::text FROM public."ContractSignatures" WHERE id = :'a_sig'), 'invalidated',
  '...but the active signature is voided');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event_a'), 'unsigned_changes',
  '...and the booked event is now unsigned_changes');
SELECT is((SELECT invalidated_at IS NOT NULL FROM public."ContractSignatures" WHERE id = :'a_sig'), true,
  '...with the time it was voided');

-- Another row's date is contract material: the signature is voided, the booking is unsigned.
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2027-02-01', :'d_second')),
  1, 'an accountant changes the date of the second row');
SELECT is((SELECT due_date FROM public."PaymentInstallments" WHERE id = :'d_second'), '2027-02-01'::date,
  '...and the date really changed');
SELECT is((SELECT status::text FROM public."ContractSignatures" WHERE id = :'d_sig'), 'invalidated',
  '...and the active signature is voided');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event_d'), 'unsigned_changes',
  '...and the booked event is now unsigned_changes');

-- A percentage change is contract material: the signature is voided, the booking is unsigned.
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET percentage_bps = 3000 WHERE id = %L', :'p_first')),
  1, 'an accountant changes the percentage of the marked row');
SELECT is((SELECT percentage_bps FROM public."PaymentInstallments" WHERE id = :'p_first'), 3000,
  '...and the percentage really changed');
SELECT is((SELECT status::text FROM public."ContractSignatures" WHERE id = :'p_sig'), 'invalidated',
  '...and the active signature is voided');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event_p'), 'unsigned_changes',
  '...and the booked event is now unsigned_changes');

SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET percentage_bps = 7000 WHERE id = %L', :'p_second')),
  1, 'an accountant changes the percentage of the second row');

SELECT is(
  public.test_rows_affected(format('INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency, due_on_signing) VALUES (%L, %L, %L, 0, ''USD'', false)', gen_random_uuid(), :'event_a', '2027-02-25')),
  1, 'an accountant inserts an installment');
SELECT is((SELECT count(*)::int FROM public."PaymentInstallments" WHERE event_uuid = :'event_a'), 3,
  '...and the row exists');
SELECT is(
  public.test_rows_affected(format('DELETE FROM public."PaymentInstallments" WHERE event_uuid = %L AND due_date = %L', :'event_a', '2027-02-25')),
  1, 'an accountant deletes an installment');
SELECT is((SELECT count(*)::int FROM public."PaymentInstallments" WHERE event_uuid = :'event_a'), 2,
  '...and the row is gone');

-- An event that was never booked, owned by an account manager: still any event.
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2026-12-20', :'q_first')),
  1, 'an accountant sets a date on a marked row that has none (a quote never booked)');
SELECT is((SELECT due_date FROM public."PaymentInstallments" WHERE id = :'q_first'), '2026-12-20'::date,
  '...and the date really changed');

-- The Log row of the change is accepted.
SELECT is(
  public.test_rows_affected(format('INSERT INTO public."EventChangeLog" (event_uuid, changed_by_user_uuid, field_name, prev_value, next_value, action_type) VALUES (%L, %L, ''first_installment_date'', ''Nov 26, 2026'', ''Dec 15, 2026'', ''update'')', :'event_a', :'user_acct')),
  1, 'an accountant writes the Log row of a first-date change');

-- ═══ ACCOUNT MANAGER ALONE, ON THEIR OWN EVENT ══════════════════════════════

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_se_am')::text, true);

SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET percentage_bps = 4000 WHERE id = %L', :'m_first')),
  1, 'an account manager still changes the percentage of the marked row on their own event');
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = due_date, percentage_bps = 4500 WHERE id = %L', :'m_first')),
  1, '...also when the write names the date but does not change it (a stale editor)');
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2027-02-10', :'m_second')),
  1, 'an account manager still changes the date of another row');

SELECT throws_ok(
  format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2026-12-31', :'m_first'),
  '42501', NULL, 'an account manager is refused a new date on the marked row');
SELECT is((SELECT due_date FROM public."PaymentInstallments" WHERE id = :'m_first'), '2026-11-26'::date,
  '...and the date is unchanged');
SELECT throws_ok(
  format('UPDATE public."PaymentInstallments" SET due_date = NULL WHERE id = %L', :'m_first'),
  '42501', NULL, 'an account manager cannot empty the date of the marked row either');
SELECT throws_ok(
  format('UPDATE public."PaymentInstallments" SET due_on_signing = false WHERE id = %L', :'m_first'),
  '42501', NULL, 'an account manager cannot remove the mark from the marked row');
SELECT is((SELECT due_on_signing FROM public."PaymentInstallments" WHERE id = :'m_first'), true,
  '...and the row is still marked');
SELECT throws_ok(
  format('UPDATE public."PaymentInstallments" SET due_on_signing = true, due_date = %L WHERE id = %L', '2026-12-01', :'m_second'),
  '42501', NULL, 'an account manager cannot mark another row and date it in one write');
SELECT throws_ok(
  format('INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency, due_on_signing) VALUES (%L, %L, %L, 0, ''USD'', true)', gen_random_uuid(), :'event_m', '2026-12-01'),
  '42501', NULL, 'an account manager cannot insert a marked row that has a date');
SELECT is(
  public.test_rows_affected(format('INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency, due_on_signing) VALUES (%L, %L, NULL, 0, ''USD'', true)', gen_random_uuid(), :'event_q')),
  1, 'an account manager inserts a marked row with no date (a new quote)');

-- The fill of the first date is a SECURITY DEFINER path: the booking the account manager makes
-- writes the empty date, and it is not refused.
SELECT is(
  public.test_rows_affected(format('UPDATE public."Events" SET event_status = ''booked'' WHERE id = %L', :'event_q')),
  1, 'an account manager books their quote');
SELECT is((SELECT due_date FROM public."PaymentInstallments" WHERE id = :'q_first'), '2026-12-20'::date,
  '...and the first booking does not overwrite a date set by hand');

-- The first booking of a quote that was signed first: the fill writes the date, and the signature
-- stays: only a hand change of a date that is already there voids it.
SELECT is(
  public.test_rows_affected(format('UPDATE public."Events" SET event_status = ''booked'' WHERE id = %L', :'event_f')),
  1, 'an account manager books a quote that was signed before it was booked');
SELECT isnt((SELECT due_date FROM public."PaymentInstallments" WHERE id = :'f_first'), NULL::date,
  '...and the first booking wrote the date');
SELECT is((SELECT status::text FROM public."ContractSignatures" WHERE id = :'f_sig'), 'active',
  '...and the fill voided nothing: the signature is still active');
SELECT is((SELECT event_status::text FROM public."Events" WHERE id = :'event_f'), 'booked',
  '...and the event is still booked');

-- Not their event: the policy filters the row out.
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET percentage_bps = 1 WHERE id = %L', :'a_second')),
  0, 'an account manager changes nothing on another account manager''s event');

-- ═══ BOTH ROLES, ADMIN, VIEWER, MAINTAINER ══════════════════════════════════

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_se_both')::text, true);
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2027-01-05', :'m_first')),
  1, 'a user who is account manager and accountant changes the date of the marked row');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_se_admin')::text, true);
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2027-01-06', :'m_first')),
  1, 'an admin changes the date of the marked row');
SELECT is((SELECT due_date FROM public."PaymentInstallments" WHERE id = :'m_first'), '2027-01-06'::date,
  '...and the date really changed');
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2026-12-09', :'x_first')),
  1, 'an admin changes the first date of a signed booking');
SELECT is((SELECT status::text FROM public."ContractSignatures" WHERE id = :'x_sig'), 'invalidated',
  '...and the signature is voided for an admin too');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_se_viewer')::text, true);
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2027-02-02', :'m_second')),
  0, 'a viewer changes nothing');
SELECT throws_ok(
  format('INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency, due_on_signing) VALUES (%L, %L, %L, 0, ''USD'', false)', gen_random_uuid(), :'event_m', '2027-03-03'),
  '42501', NULL, 'a viewer inserts nothing');

SELECT set_config('request.jwt.claims', json_build_object('sub', 'clerk_se_maint')::text, true);
SELECT is(
  public.test_rows_affected(format('UPDATE public."PaymentInstallments" SET due_date = %L WHERE id = %L', '2027-02-02', :'m_second')),
  0, 'a maintainer changes nothing');
SELECT throws_ok(
  format('INSERT INTO public."PaymentInstallments" (id, event_uuid, due_date, percentage_bps, currency, due_on_signing) VALUES (%L, %L, %L, 0, ''USD'', false)', gen_random_uuid(), :'event_m', '2027-03-03'),
  '42501', NULL, 'a maintainer inserts nothing');
SELECT is(
  public.test_rows_affected(format('DELETE FROM public."PaymentInstallments" WHERE id = %L', :'m_second')),
  0, 'a maintainer deletes nothing');

RESET ROLE;

SELECT * FROM finish();

ROLLBACK;
