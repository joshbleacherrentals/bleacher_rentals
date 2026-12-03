-- Mark every driver's pay group (WorkTrackerGroups) up to and including the week that ends on
-- 22 November 2026 as paid.
--
-- Until now "paid" was ticked by hand (see 20261003120000_work_tracker_group_is_paid.sql), so
-- only the weeks since 5 October were ever marked. Everything older, back to the first group
-- (week of 4 August 2025), was paid outside the app and still shows as unpaid. This is a
-- one-time catch-up so the Audit tab and the driver pages stop reporting those weeks as owed.
--
-- Which rows: a group is one driver's pay for one Monday-Sunday week, and week_end is that
-- Sunday. 22 November 2026 is a Sunday, so `week_end <= 2026-11-22` takes the week of
-- 16-22 November as its last one and cuts exactly between weeks; no group is split by the
-- date. Every driver is included, none is singled out. The week of 23 November onwards is
-- left as it is, including the few groups someone has already ticked by hand.
--
-- Only `is_paid` changes. `status` (draft, Ready for Payment, Bill Created, ...) is a separate
-- thing — the QuickBooks bill — and keeps whatever it holds, as the column's own migration
-- says. `qbo_bill_id` is not touched either.
--
-- Safe to run twice: `is_paid = false` in the WHERE leaves already-paid rows alone, so the
-- second run changes nothing. It is not reversible by the migration — once applied, the rows
-- that were ticked here cannot be told apart from the ones ticked by hand before; if that ever
-- matters, take the list of ids from the database backup first.
--
-- The guard trigger on is_paid only checks requests made as the signed-in `authenticated`
-- role; a migration runs as `postgres`, so it passes (same reason the earlier backfills work).
-- PowerSync picks the change up from replication and sends it down to every client; the sync
-- rules select the whole row, so nothing needs changing there.

UPDATE public."WorkTrackerGroups"
SET is_paid = true
WHERE week_end <= DATE '2026-11-22'
  AND is_paid = false;
