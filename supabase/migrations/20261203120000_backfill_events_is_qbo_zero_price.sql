-- Mark every finished, price-less booked event as entered in QuickBooks Online (Events.is_qbo).
--
-- is_qbo is the manual "this one is in QuickBooks" flag (see 20260901120000_events_is_qbo.sql).
-- Booked events that are already over and carry no price were never going to be ticked by hand;
-- this one-time catch-up sets the flag on them.
--
-- Which rows (all four must hold):
--   * event_status = 'booked'. unsigned_changes, quoted, draft and lost are left alone;
--   * deleted = false. Soft-deleted events are not touched;
--   * event_end <= today. event_end is a plain calendar date; "today" is the America/Toronto day
--     (the day the app uses), so an event that ends today counts as finished;
--   * contract_revenue_cents IS NULL or 0, i.e. no price.
--
-- Only `is_qbo` changes, and only from false to true: an event that is already ticked is not
-- rewritten. No EventChangeLog row is written (the rows were not changed by a person), and
-- qbo_invoice_id is not touched. The quote hashes do not read is_qbo, so the AFTER UPDATE hash
-- trigger recomputes the same values and neither voids a signature nor moves a booked event to
-- unsigned_changes.
--
-- "Today" is the day the migration runs, so the exact set depends on the deploy date: an event
-- that ends between the day this is written and the day it is applied is included.
--
-- Safe to run twice: `is_qbo = false` in the WHERE leaves marked rows alone, so the second run
-- changes nothing. It is not reversible by the migration: once applied, the rows ticked here
-- cannot be told apart from the ones ticked by hand before; if that ever matters, take the list of
-- ids from the database backup first.
--
-- The accountant-columns guard trigger only checks requests made as the signed-in `authenticated`
-- role; a migration runs as `postgres`, so it passes (same reason the earlier backfills work).
-- PowerSync picks the change up from replication and sends it down to every client; the sync rules
-- select the whole row, so nothing needs changing there.
--
-- supabase/tests/events_is_qbo_backfill_zero_price.test.sql holds a copy of this statement:
-- keep the two identical.

UPDATE public."Events"
SET is_qbo = true
WHERE event_status = 'booked'
  AND deleted = false
  AND is_qbo = false
  AND event_end <= (now() AT TIME ZONE 'America/Toronto')::date
  AND (contract_revenue_cents IS NULL OR contract_revenue_cents = 0);
