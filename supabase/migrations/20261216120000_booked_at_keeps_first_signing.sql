-- booked_at is the day a quote was first signed, and it now survives the quote leaving booked.
--
-- Before: sync_events_booked_at_once (20260212175842_scorecard) stamped booked_at = now() every
-- time event_status became 'booked', so a quote that went to unsigned_changes or quoted and was
-- signed again got today's date instead of the original one, whatever the app wrote.
--
-- Now: the trigger stamps now() only when the row has no booked_at yet. The app never clears
-- booked_at on a status change (changeQuoteStatus), so a quote sent again, or marked lost by
-- mistake and put back, keeps its original day. Readers count the date only while the quote is
-- booked (the scorecard's Quotes Signed: event_status = 'booked').

CREATE OR REPLACE FUNCTION public.sync_events_booked_at_once()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.event_status = 'booked'::public.event_status
     AND (
       TG_OP = 'INSERT'
       OR OLD.event_status IS DISTINCT FROM 'booked'::public.event_status
     )
     AND NEW.booked_at IS NULL
  THEN
    NEW.booked_at := now();
  END IF;

  RETURN NEW;
END;
$$;
