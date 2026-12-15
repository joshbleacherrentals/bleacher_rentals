-- Events.signing_likelihood: the salesperson's estimate, in percent, that the client signs
-- (docs/specs/signing-likelihood.md).
--
-- A whole number from 0 to 100, or NULL for "not set" (the value of every existing and every new
-- event: no default, no backfill). NULL passes a CHECK, so the range needs no extra clause.
--
-- No RLS or trigger change: events_update already limits who may write an Events row, and
-- guard_events_accountant_columns (20261202130000) refuses an accountant every column but is_qbo,
-- hide_lead_alert and the status columns, so this one is refused to an accountant as it stands.
-- recompute_quote_hashes builds its hashes from named columns, so the new one does not touch them.
-- PowerSync: every web sync rule selects "Events".*, so the column syncs with no rule change.
--
-- Deploy order: this migration, then the app.

ALTER TABLE public."Events"
  ADD COLUMN signing_likelihood integer
  CONSTRAINT events_signing_likelihood_range
  CHECK (signing_likelihood BETWEEN 0 AND 100);
