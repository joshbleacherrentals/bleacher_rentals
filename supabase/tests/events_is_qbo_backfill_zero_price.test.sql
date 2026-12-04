-- ============================================================================
-- Tests for the one-time backfill of Events.is_qbo on finished, price-less booked events
-- Migration: 20261203120000_backfill_events_is_qbo_zero_price.sql
-- ============================================================================
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--     -v ON_ERROR_STOP=1 -f supabase/tests/events_is_qbo_backfill_zero_price.test.sql
--
-- Everything runs in a transaction that is ROLLED BACK at the end.
--
-- What it pins down, on rows made to look like the old data:
--   * a live 'booked' event that ended yesterday, today (the Toronto day) or long ago, with a price
--     of 0 or null, is marked is_qbo = true;
--   * nothing else is: a price above zero (even one cent), an event that has not ended yet, any
--     other status (quoted, unsigned_changes, lost), a soft-deleted event;
--   * an event that is already is_qbo = true stays true and is not counted as changed;
--   * only is_qbo changes: the rest of the row, including the status and both quote hashes, is
--     identical afterwards, so a booked event is not pushed to unsigned_changes and its signature
--     is not voided;
--   * a second run changes nothing.
--
-- The UPDATE below is a copy of the statement in the migration, wrapped to count what it changed:
-- keep the two identical.
-- ============================================================================

\set ON_ERROR_STOP on
\timing off

BEGIN;
SET search_path TO extensions, public, "$user";
SELECT plan(16);

-- is_qbo of the fixture event with this name.
CREATE FUNCTION public.test_event_is_qbo(p_name text) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT is_qbo FROM public."Events" WHERE event_name = p_name;
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- The Toronto day is the app's "today" (src/lib/useTimezoneStore.ts).

INSERT INTO public."Events"
  (event_name, event_start, event_end, lenient, must_be_clean, event_status,
   contract_revenue_cents, deleted, is_qbo)
SELECT v.name, v.ends, v.ends, false, false, v.status::event_status, v.price, v.deleted, v.qbo
FROM (
  SELECT (now() AT TIME ZONE 'America/Toronto')::date AS today
) d,
LATERAL (VALUES
  -- Marked: booked, live, ended, price 0 or null.
  ('QBO backfill 01 zero, ended yesterday', d.today - 1,   'booked',           0,      false, false),
  ('QBO backfill 02 null, ends today',      d.today,       'booked',           NULL,   false, false),
  ('QBO backfill 03 zero, ended long ago',  d.today - 400, 'booked',           0,      false, false),
  -- Not marked.
  ('QBO backfill 04 one cent',              d.today - 5,   'booked',           1,      false, false),
  ('QBO backfill 05 priced',                d.today - 5,   'booked',           100000, false, false),
  ('QBO backfill 06 ends tomorrow',         d.today + 1,   'booked',           0,      false, false),
  ('QBO backfill 07 quoted',                d.today - 5,   'quoted',           0,      false, false),
  ('QBO backfill 08 unsigned changes',      d.today - 5,   'unsigned_changes', 0,      false, false),
  ('QBO backfill 09 lost',                  d.today - 5,   'lost',             NULL,   false, false),
  ('QBO backfill 10 deleted',               d.today - 5,   'booked',           NULL,   true,  false),
  -- Already marked: stays marked, not counted.
  ('QBO backfill 11 already marked',        d.today - 5,   'booked',           0,      false, true)
) AS v(name, ends, status, price, deleted, qbo);

-- The row as it is before the backfill, without the flag, to prove only the flag changes.
SELECT to_jsonb(e) - 'is_qbo' AS before_row
FROM public."Events" e WHERE event_name = 'QBO backfill 01 zero, ended yesterday' \gset
SELECT to_jsonb(e) - 'is_qbo' AS before_unsigned
FROM public."Events" e WHERE event_name = 'QBO backfill 08 unsigned changes' \gset

SELECT is(public.test_event_is_qbo('QBO backfill 01 zero, ended yesterday'), false,
  'before the backfill a fixture is not marked');

-- ── The backfill (copy of the migration's UPDATE, wrapped to count) ─────────

WITH changed AS (
  UPDATE public."Events"
  SET is_qbo = true
  WHERE event_status = 'booked'
    AND deleted = false
    AND is_qbo = false
    AND event_end <= (now() AT TIME ZONE 'America/Toronto')::date
    AND (contract_revenue_cents IS NULL OR contract_revenue_cents = 0)
  RETURNING id
)
SELECT count(*)::int AS n_changed
FROM changed c
JOIN public."Events" e ON e.id = c.id
WHERE e.event_name LIKE 'QBO backfill %' \gset

-- ── Marked ──────────────────────────────────────────────────────────────────

SELECT is(public.test_event_is_qbo('QBO backfill 01 zero, ended yesterday'), true,
  'booked, ended yesterday, price 0: marked');
SELECT is(public.test_event_is_qbo('QBO backfill 02 null, ends today'), true,
  'booked, ends today, price null: marked');
SELECT is(public.test_event_is_qbo('QBO backfill 03 zero, ended long ago'), true,
  'booked, ended long ago, price 0: marked');

-- ── Not marked ──────────────────────────────────────────────────────────────

SELECT is(public.test_event_is_qbo('QBO backfill 04 one cent'), false,
  'a price of one cent is not marked');
SELECT is(public.test_event_is_qbo('QBO backfill 05 priced'), false,
  'a priced event is not marked');
SELECT is(public.test_event_is_qbo('QBO backfill 06 ends tomorrow'), false,
  'an event that ends tomorrow is not marked');
SELECT is(public.test_event_is_qbo('QBO backfill 07 quoted'), false,
  'a quoted event is not marked');
SELECT is(public.test_event_is_qbo('QBO backfill 08 unsigned changes'), false,
  'an unsigned_changes event is not marked');
SELECT is(public.test_event_is_qbo('QBO backfill 09 lost'), false,
  'a lost event is not marked');
SELECT is(public.test_event_is_qbo('QBO backfill 10 deleted'), false,
  'a soft-deleted event is not marked');

-- ── Already marked, and what was counted ────────────────────────────────────

SELECT is(public.test_event_is_qbo('QBO backfill 11 already marked'), true,
  'an event that was already marked stays marked');
SELECT is(:n_changed, 3,
  'exactly the three matching fixtures were changed (the already-marked one is not counted)');

-- ── Only the flag changed ───────────────────────────────────────────────────

SELECT is(
  (SELECT to_jsonb(e) - 'is_qbo' FROM public."Events" e
    WHERE event_name = 'QBO backfill 01 zero, ended yesterday'),
  :'before_row'::jsonb,
  'a marked event is otherwise identical: same status, same quote hashes, nothing else touched');
SELECT is(
  (SELECT to_jsonb(e) - 'is_qbo' FROM public."Events" e
    WHERE event_name = 'QBO backfill 08 unsigned changes'),
  :'before_unsigned'::jsonb,
  'an event the backfill skips is untouched');

-- ── A second run changes nothing ────────────────────────────────────────────

WITH changed AS (
  UPDATE public."Events"
  SET is_qbo = true
  WHERE event_status = 'booked'
    AND deleted = false
    AND is_qbo = false
    AND event_end <= (now() AT TIME ZONE 'America/Toronto')::date
    AND (contract_revenue_cents IS NULL OR contract_revenue_cents = 0)
  RETURNING id
)
SELECT count(*)::int AS n_changed_again
FROM changed c
JOIN public."Events" e ON e.id = c.id
WHERE e.event_name LIKE 'QBO backfill %' \gset

SELECT is(:n_changed_again, 0, 'a second run changes none of the fixtures');

SELECT * FROM finish();
ROLLBACK;
