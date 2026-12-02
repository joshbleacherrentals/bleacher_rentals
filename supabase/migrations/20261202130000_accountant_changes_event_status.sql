-- Accountant: changes the status of a quote or booking, besides the QuickBooks flag it already has.
--
-- The status button on the quote card (/quotes-bookings/{id}) writes Events.event_status and, with
-- it, the columns that follow from the status: booked_at (set when a quote becomes booked, cleared
-- when it leaves booked) and lost_reason / lost_reason_note (set when it becomes lost, cleared when
-- it leaves lost). For a website request that is still a draft the same button also flips
-- Events.hide_lead_alert ("Responded" / "Fresh Inbound"). Until now the accountant could change
-- none of these: guard_events_accountant_columns (20261004140000_accountant_events_is_qbo.sql)
-- refused every column but is_qbo.
--
-- The guard keeps its shape — a BEFORE UPDATE trigger that compares the whole row, so a column
-- added to Events later is still covered without touching it — and the one thing that changes is
-- which columns an accountant-only user may change:
--
--   always:                         is_qbo, hide_lead_alert
--   only in an update that changes
--   event_status as well:           event_status, booked_at, lost_reason, lost_reason_note
--
-- booked_at and the lost reason are bound to a status change on purpose: the card's Booked date
-- button (BookedAtButton) stays with whoever manages the quote, and the matrix row Booked Date says
-- an accountant cannot change the booked date, so the database must not let them move it, or a lost
-- reason, on its own.
--
-- Not changed: events_update (it already names 'accountant'), events_insert and events_delete (the
-- accountant still adds and deletes no event, by any route), what an admin or an account manager
-- may write, and the SECURITY DEFINER / service-role paths the guard has always let through. The
-- AFTER triggers a status change fires (ar_sync_tasks_on_events, fill_on_signing_installment_on_event,
-- work_tracker_event_links_event_refresh) are SECURITY DEFINER; the BEFORE triggers that follow the
-- guard in name order (set_quote_sent_at, trg_events_set_booked_at_once) change quote_sent_at and
-- booked_at after it has looked, and booked_at is allowed here anyway.
--
-- Like the earlier guard, a refusal is 42501: the PowerSync upload connector treats it as
-- unrecoverable, discards the change and tells the user.
--
-- Deploy order: this migration → the app. Without it an accountant's status change is refused and
-- discarded. No PowerSync sync-rule change: the whole Events row is already synced.

CREATE OR REPLACE FUNCTION public.guard_events_accountant_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  caller_roles text[];
  allowed_columns text[] := ARRAY['is_qbo', 'hide_lead_alert'];
BEGIN
  -- Only a request made as a signed-in app user (PostgREST runs those as `authenticated`) is
  -- checked. The service role, migrations and a direct database session are not users with a role
  -- in the permission matrix, and neither are SECURITY DEFINER functions, which run as their owner:
  -- recompute_quote_hashes_events updates content_hash and contract_hash that way after every
  -- Events update, and must not be refused.
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  caller_roles := public.get_user_roles();

  -- An admin or an account manager may change what they could before. Roles are additive, so an
  -- accountant who is also one of them is not fenced.
  IF caller_roles && '{admin,account_manager}'::text[] THEN
    RETURN NEW;
  END IF;

  -- Any other role is refused by RLS already (events_update names only the three above).
  IF NOT ('accountant' = ANY (caller_roles)) THEN
    RETURN NEW;
  END IF;

  -- A status change brings the columns that follow from it: the booked date and the lost reason.
  IF NEW.event_status IS DISTINCT FROM OLD.event_status THEN
    allowed_columns := allowed_columns
      || ARRAY['event_status', 'booked_at', 'lost_reason', 'lost_reason_note'];
  END IF;

  -- The whole row but the allowed columns: a column added to Events later is covered without
  -- touching this.
  IF (to_jsonb(NEW) - allowed_columns) IS DISTINCT FROM (to_jsonb(OLD) - allowed_columns) THEN
    -- 42501 is what an RLS refusal raises; the PowerSync upload connector treats it as
    -- unrecoverable, discards the change and tells the user, instead of retrying it forever.
    RAISE EXCEPTION 'An accountant can only change the status of a quote or booking and whether it is in QuickBooks'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;
