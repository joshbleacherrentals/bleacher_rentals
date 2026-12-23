-- A driver's week that has a QuickBooks bill is locked: its work trackers cannot be edited, deleted,
-- released or have their status changed, and none can be added to the week or moved into it.
--
-- Spec: docs/specs/work-tracker-billed-week-lock.md
--
-- "Billed" means the group of that driver and week has a qbo_bill_id (not its status: after a failed
-- Update Bill the status is qbo_bill_error but the bill exists in QuickBooks). A week with no bill is
-- never locked. Weeks that already have a bill lock at once: the rule is derived, nothing is copied,
-- so there is no backfill and nothing to add to seed.sql.
--
-- Only an administrator can get past the lock, one Save at a time. The page's "Unlock to edit"
-- button is front end only; the Save writes a WorkTrackerLockedEdits row (open) first, then the
-- changes, then closes the row. While the row is open the guards let that administrator's writes to
-- that tracker and its line items through, and record each one in the row. A change that touches what
-- the bill holds (pay, type, an address, the tracker leaving the week, a delete) also marks the group
-- "Bill needs update" until Update Bill clears it. The browser then asks the server to email finance,
-- and a daily job sends what the browser did not. An unlock lasts two minutes at most.
--
-- The addresses of a tracker are locked with it, told apart by what they say and not by their row. A
-- row that only a billed tracker uses changes only under an unlock. A row that an event, a venue or
-- an open week uses too changes as before, and the billed tracker first gets a copy of what it was
-- billed with. Nothing is copied ahead of time, so this needs no backfill either.
--
-- The guards follow guard_work_tracker_group_is_paid: they look only at `current_user =
-- 'authenticated'` (requests made as a signed-in app user), so migrations, the service role and the
-- backfills pass. A trigger subquery runs with the caller's rights, so what a role cannot read is
-- read through the SECURITY DEFINER helpers below.
--
-- Deploy order: this migration -> the app. PowerSync sync rules select the whole group row
-- (`SELECT "WorkTrackerGroups".*`), so the new column needs no change there, and nothing in the app
-- reads WorkTrackerLockedEdits.

-- ── 1. The group's flag ─────────────────────────────────────────────────────

ALTER TABLE public."WorkTrackerGroups"
  ADD COLUMN bill_needs_update boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public."WorkTrackerGroups".bill_needs_update IS
  'True when the week is no longer what its QuickBooks bill was made from. Set by record_locked_edit() and settle_work_tracker_bill(); cleared by settle_work_tracker_bill() when Update Bill matches.';

-- ── 2. One row per unlocked Save ────────────────────────────────────────────

CREATE TABLE public."WorkTrackerLockedEdits" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- No foreign key: the Save may delete the tracker.
  work_tracker_uuid uuid NOT NULL,
  worktracker_group_uuid uuid NOT NULL
    REFERENCES public."WorkTrackerGroups" (id) ON DELETE RESTRICT,
  edited_by_user_uuid uuid NOT NULL REFERENCES public."Users" (id),
  reason text NOT NULL,
  -- Written by the guards (record_locked_edit), never by the client.
  changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  bill_changed boolean NOT NULL DEFAULT false,
  -- Null while the Save is running; the unlock is valid only while it is null.
  closed_at timestamptz,
  -- Null until the server has emailed finance about this Save.
  emailed_at timestamptz,
  CONSTRAINT work_tracker_locked_edits_reason_not_blank CHECK (length(btrim(reason)) > 0)
);

CREATE INDEX work_tracker_locked_edits_open_idx
  ON public."WorkTrackerLockedEdits" (work_tracker_uuid)
  WHERE closed_at IS NULL;

COMMENT ON TABLE public."WorkTrackerLockedEdits" IS
  'One row per Save of a work tracker in a week that has a QuickBooks bill, made by an administrator with a reason. changes and bill_changed are written by the database; emailed_at by the server when finance was emailed.';

ALTER TABLE public."WorkTrackerLockedEdits" ENABLE ROW LEVEL SECURITY;

CREATE POLICY work_tracker_locked_edits_select ON public."WorkTrackerLockedEdits"
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (public.get_user_roles() && '{admin}'::text[]);

CREATE POLICY work_tracker_locked_edits_insert ON public."WorkTrackerLockedEdits"
  AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (
    public.get_user_roles() && '{admin}'::text[]
    AND edited_by_user_uuid = public.get_current_user_uuid()
  );

CREATE POLICY work_tracker_locked_edits_update ON public."WorkTrackerLockedEdits"
  AS PERMISSIVE FOR UPDATE TO authenticated
  USING (
    public.get_user_roles() && '{admin}'::text[]
    AND edited_by_user_uuid = public.get_current_user_uuid()
    AND closed_at IS NULL
  )
  WITH CHECK (
    public.get_user_roles() && '{admin}'::text[]
    AND edited_by_user_uuid = public.get_current_user_uuid()
  );

-- ── 3. Helpers (SECURITY DEFINER: a driver or a maintainer cannot read the groups) ──────────────

CREATE OR REPLACE FUNCTION public.work_tracker_week_is_billed(p_driver uuid, p_date date)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_driver IS NOT NULL
     AND p_date IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM public."WorkTrackerGroups" g
       WHERE g.driver_uuid = p_driver
         AND g.week_start = public.get_week_start(p_date)
         AND g.qbo_bill_id IS NOT NULL
         AND btrim(g.qbo_bill_id) <> ''
     );
$$;

-- A group by its id, for a tracker that has no driver or no date and so no week to be found by.
CREATE OR REPLACE FUNCTION public.work_tracker_group_is_billed(p_group uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."WorkTrackerGroups" g
    WHERE g.id = p_group
      AND g.qbo_bill_id IS NOT NULL
      AND btrim(g.qbo_bill_id) <> ''
  );
$$;

-- The tracker's own week, for a line item (it knows only the tracker's id). A tracker that does not
-- exist is not billed: that is the cascade of a delete the tracker's own guard already judged.
CREATE OR REPLACE FUNCTION public.work_tracker_is_in_billed_week(p_tracker uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."WorkTrackers" w
    WHERE w.id = p_tracker
      AND public.work_tracker_week_is_billed(w.driver_uuid, w.date)
  );
$$;

-- The caller's open unlock for that tracker, if the caller is an administrator; else null. It lasts
-- two minutes from the moment it reached the server: one Save uploads within seconds, and a row left
-- open on purpose (a direct request) then opens nothing.
CREATE OR REPLACE FUNCTION public.work_tracker_open_unlock(p_tracker uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT e.id
  FROM public."WorkTrackerLockedEdits" e
  WHERE e.work_tracker_uuid = p_tracker
    AND e.closed_at IS NULL
    AND e.created_at > now() - interval '2 minutes'
    AND e.edited_by_user_uuid = public.get_current_user_uuid()
    AND 'admin' = ANY (public.get_user_roles())
  ORDER BY e.created_at DESC
  LIMIT 1;
$$;

-- Appends one change to an unlock row; when it touches the bill, also marks the row and the group.
-- It writes as its owner, so the guards below (which look only at `authenticated`) let it through.
-- Only those guards call it: anyone may EXECUTE a function (the guards run with the caller's rights,
-- so the grant cannot be revoked), and a direct call would forge the record.
CREATE OR REPLACE FUNCTION public.record_locked_edit(
  p_unlock uuid,
  p_change jsonb,
  p_bill_changed boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group uuid;
BEGIN
  IF pg_trigger_depth() = 0 THEN
    RAISE EXCEPTION 'A locked edit is recorded only by the database itself.' USING ERRCODE = '42501';
  END IF;

  UPDATE public."WorkTrackerLockedEdits"
     SET changes = changes || jsonb_build_array(p_change),
         bill_changed = bill_changed OR p_bill_changed
   WHERE id = p_unlock
   RETURNING worktracker_group_uuid INTO v_group;

  IF p_bill_changed AND v_group IS NOT NULL THEN
    UPDATE public."WorkTrackerGroups" SET bill_needs_update = true WHERE id = v_group;
  END IF;
END;
$$;

-- ── 4. The addresses of a tracker ───────────────────────────────────────────
-- A tracker's addresses are rows of Addresses, printed on the bill. The record and the email to
-- finance say them in words, and a change is told by the words: a Save copies an address it shares
-- with an event, and the copy is not a change.

-- It takes the parts, not the row: a function of a table's row is a computed column of that table.
CREATE OR REPLACE FUNCTION public.work_tracker_address_line(
  p_street text,
  p_city text,
  p_state text,
  p_zip text
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT concat_ws(', ',
    nullif(btrim(p_street), ''),
    nullif(btrim(p_city), ''),
    nullif(btrim(p_state), ''),
    nullif(btrim(p_zip), ''));
$$;

-- The same by id; '' when the tracker has no address.
CREATE OR REPLACE FUNCTION public.work_tracker_address_text(p_address uuid)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    (SELECT public.work_tracker_address_line(a.street, a.city, a.state_province, a.zip_postal)
     FROM public."Addresses" a WHERE a.id = p_address),
    '');
$$;

-- The work trackers of billed weeks that use an address; null when there is none.
CREATE OR REPLACE FUNCTION public.billed_work_trackers_using_address(p_address uuid)
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT array_agg(w.id)
  FROM public."WorkTrackers" w
  WHERE (w.pickup_address_uuid = p_address OR w.dropoff_address_uuid = p_address)
    AND public.work_tracker_week_is_billed(w.driver_uuid, w.date);
$$;

-- Whether something other than a billed week's tracker uses the row too: then it is not the
-- tracker's own, and writing it is not writing the tracker.
CREATE OR REPLACE FUNCTION public.address_has_other_users(p_address uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public."Events" x WHERE x.address_uuid = p_address)
      OR EXISTS (SELECT 1 FROM public."Venues" x WHERE x.address_uuid = p_address)
      OR EXISTS (
        SELECT 1 FROM public."Companies" x
        WHERE x.billing_address_uuid = p_address OR x.shipping_address_uuid = p_address
      )
      OR EXISTS (SELECT 1 FROM public."Drivers" x WHERE x.address_uuid = p_address)
      OR EXISTS (SELECT 1 FROM public."MaintenanceEvents" x WHERE x.address_uuid = p_address)
      OR EXISTS (SELECT 1 FROM public."SalesOffices" x WHERE x.address_uuid = p_address)
      OR EXISTS (SELECT 1 FROM public."StorageLocations" x WHERE x.address_uuid = p_address)
      OR EXISTS (SELECT 1 FROM public."Vendors" x WHERE x.address_uuid = p_address)
      OR EXISTS (
        SELECT 1 FROM public."WorkTrackers" w
        WHERE (w.pickup_address_uuid = p_address OR w.dropoff_address_uuid = p_address)
          AND NOT public.work_tracker_week_is_billed(w.driver_uuid, w.date)
      );
$$;

-- Gives those trackers a copy of the address as it was, so the write that follows does not reach
-- them. It writes as its owner; only the guard below calls it.
CREATE OR REPLACE FUNCTION public.keep_billed_address(p_old public."Addresses", p_trackers uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_copy uuid;
BEGIN
  IF pg_trigger_depth() = 0 THEN
    RAISE EXCEPTION 'A billed address is kept only by the database itself.' USING ERRCODE = '42501';
  END IF;
  IF p_trackers IS NULL OR cardinality(p_trackers) = 0 THEN
    RETURN;
  END IF;

  INSERT INTO public."Addresses"
    (created_at, street, city, state_province, zip_postal, latitude, longitude, country, place_id)
  VALUES
    (p_old.created_at, p_old.street, p_old.city, p_old.state_province, p_old.zip_postal,
     p_old.latitude, p_old.longitude, p_old.country, p_old.place_id)
  RETURNING id INTO v_copy;

  UPDATE public."WorkTrackers" SET pickup_address_uuid = v_copy
   WHERE id = ANY (p_trackers) AND pickup_address_uuid = p_old.id;
  UPDATE public."WorkTrackers" SET dropoff_address_uuid = v_copy
   WHERE id = ANY (p_trackers) AND dropoff_address_uuid = p_old.id;
END;
$$;

REVOKE ALL ON FUNCTION public.billed_work_trackers_using_address(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.address_has_other_users(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.keep_billed_address(public."Addresses", uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.billed_work_trackers_using_address(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.address_has_other_users(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.keep_billed_address(public."Addresses", uuid[])
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.guard_address_of_billed_work_tracker()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_was text := public.work_tracker_address_line(
    OLD.street, OLD.city, OLD.state_province, OLD.zip_postal);
  v_now text := public.work_tracker_address_line(
    NEW.street, NEW.city, NEW.state_province, NEW.zip_postal);
  v_billed uuid[];
  v_tracker uuid;
  v_unlocked uuid;
  v_unlock uuid;
  v_fields jsonb;
BEGIN
  -- Coordinates, place and country are not what the bill or the record say.
  IF v_was = v_now THEN
    RETURN NEW;
  END IF;

  v_billed := public.billed_work_trackers_using_address(OLD.id);
  IF v_billed IS NULL THEN
    RETURN NEW;
  END IF;

  IF current_user = 'authenticated' THEN
    FOREACH v_tracker IN ARRAY v_billed LOOP
      v_unlock := public.work_tracker_open_unlock(v_tracker);
      IF v_unlock IS NOT NULL THEN
        v_unlocked := v_tracker;
        EXIT;
      END IF;
    END LOOP;
  END IF;

  -- The tracker's own address. The server and migrations may correct it; a user needs an unlock.
  IF v_unlocked IS NULL AND NOT public.address_has_other_users(OLD.id) THEN
    IF current_user = 'authenticated' THEN
      RAISE EXCEPTION
        'This work tracker is locked: its week already has a QuickBooks bill. An administrator can unlock it.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Every billed tracker on the row, but the unlocked one, keeps what it was billed with.
  PERFORM public.keep_billed_address(OLD, array_remove(v_billed, v_unlocked));

  IF v_unlocked IS NOT NULL THEN
    SELECT jsonb_object_agg(side.field, jsonb_build_object('from', v_was, 'to', v_now))
      INTO v_fields
      FROM public."WorkTrackers" w
      CROSS JOIN LATERAL (
        VALUES ('pickup_address', w.pickup_address_uuid), ('dropoff_address', w.dropoff_address_uuid)
      ) AS side (field, address)
     WHERE w.id = v_unlocked AND side.address = OLD.id;

    PERFORM public.record_locked_edit(
      v_unlock,
      jsonb_build_object('table', 'WorkTrackers', 'op', 'update', 'fields', v_fields),
      true
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_address_of_billed_work_tracker
  BEFORE UPDATE OF street, city, state_province, zip_postal
  ON public."Addresses"
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_address_of_billed_work_tracker();

-- ── 5. The guard on WorkTrackers ────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.guard_work_tracker_billed_week()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_billed_old boolean := false;
  v_billed_new boolean := false;
  v_same_week boolean;
  v_unlock uuid;
  v_fields jsonb;
  v_bill_changed boolean;
  v_was text;
  v_now text;
  v_msg_a constant text :=
    'A work tracker cannot be added to or moved into a week that already has a QuickBooks bill.';
  v_msg_b constant text :=
    'This work tracker is locked: its week already has a QuickBooks bill. An administrator can unlock it.';
BEGIN
  -- Only a request made as a signed-in app user is checked (the service role, migrations and a
  -- direct database session are not users with a role, and the server writes must keep working).
  IF current_user <> 'authenticated' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF public.work_tracker_week_is_billed(NEW.driver_uuid, NEW.date)
       OR ((NEW.driver_uuid IS NULL OR NEW.date IS NULL)
           AND public.work_tracker_group_is_billed(NEW.worktracker_group_uuid)) THEN
      RAISE EXCEPTION '%', v_msg_a USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- A tracker with no driver or no date has no week, yet it can name a group: it may not be put
  -- into a billed one that way. Clearing the driver of a tracker already in the group is not that.
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.driver_uuid IS NULL OR NEW.date IS NULL)
       AND NEW.worktracker_group_uuid IS DISTINCT FROM OLD.worktracker_group_uuid
       AND public.work_tracker_group_is_billed(NEW.worktracker_group_uuid) THEN
      RAISE EXCEPTION '%', v_msg_a USING ERRCODE = '42501';
    END IF;
  END IF;

  v_billed_old := public.work_tracker_week_is_billed(OLD.driver_uuid, OLD.date);

  IF TG_OP = 'DELETE' THEN
    IF NOT v_billed_old THEN
      RETURN OLD;
    END IF;
    v_unlock := public.work_tracker_open_unlock(OLD.id);
    IF v_unlock IS NULL THEN
      RAISE EXCEPTION '%', v_msg_b USING ERRCODE = '42501';
    END IF;
    PERFORM public.record_locked_edit(
      v_unlock,
      jsonb_build_object(
        'table', 'WorkTrackers',
        'op', 'delete',
        'row', jsonb_build_object(
          'date', OLD.date,
          'driver_uuid', OLD.driver_uuid,
          'pay_cents', OLD.pay_cents,
          'work_tracker_type_uuid', OLD.work_tracker_type_uuid,
          'status', OLD.status,
          'bleacher_uuid', OLD.bleacher_uuid
        )
      ),
      true
    );
    RETURN OLD;
  END IF;

  -- UPDATE
  v_billed_new := public.work_tracker_week_is_billed(NEW.driver_uuid, NEW.date);
  IF NOT v_billed_old AND NOT v_billed_new THEN
    RETURN NEW;
  END IF;

  -- The Bill of Lading button writes bol_number and updated_at, and nothing else (D8).
  IF (to_jsonb(NEW) - 'bol_number' - 'updated_at') = (to_jsonb(OLD) - 'bol_number' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  v_same_week := OLD.driver_uuid IS NOT DISTINCT FROM NEW.driver_uuid
    AND public.get_week_start(OLD.date) IS NOT DISTINCT FROM public.get_week_start(NEW.date);

  -- A move into a billed week, even by an unlocked administrator (D9).
  IF v_billed_new AND NOT (v_billed_old AND v_same_week) THEN
    RAISE EXCEPTION '%', v_msg_a USING ERRCODE = '42501';
  END IF;

  -- From here the old week is billed.
  v_unlock := public.work_tracker_open_unlock(OLD.id);
  IF v_unlock IS NULL THEN
    RAISE EXCEPTION '%', v_msg_b USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
           jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value)), '{}'::jsonb)
    INTO v_fields
    FROM jsonb_each(to_jsonb(NEW)) n
    JOIN jsonb_each(to_jsonb(OLD)) o ON o.key = n.key
   WHERE n.value IS DISTINCT FROM o.value
     AND n.key NOT IN (
       'updated_at', 'status_changed_at', 'pickup_time', 'dropoff_time', 'worktracker_group_uuid',
       'pickup_address_uuid', 'dropoff_address_uuid'
     );

  -- An address by what it says, not by its row.
  v_was := public.work_tracker_address_text(OLD.pickup_address_uuid);
  v_now := public.work_tracker_address_text(NEW.pickup_address_uuid);
  IF v_was <> v_now THEN
    v_fields := v_fields
      || jsonb_build_object('pickup_address', jsonb_build_object('from', v_was, 'to', v_now));
  END IF;
  v_was := public.work_tracker_address_text(OLD.dropoff_address_uuid);
  v_now := public.work_tracker_address_text(NEW.dropoff_address_uuid);
  IF v_was <> v_now THEN
    v_fields := v_fields
      || jsonb_build_object('dropoff_address', jsonb_build_object('from', v_was, 'to', v_now));
  END IF;

  IF v_fields = '{}'::jsonb THEN
    RETURN NEW;
  END IF;

  -- What the bill holds: the amount, the account (type), the line text and class (addresses), and
  -- which trackers are in the week (driver, week).
  v_bill_changed :=
    NEW.pay_cents IS DISTINCT FROM OLD.pay_cents
    OR NEW.work_tracker_type_uuid IS DISTINCT FROM OLD.work_tracker_type_uuid
    OR v_fields ? 'pickup_address'
    OR v_fields ? 'dropoff_address'
    OR NOT v_same_week;

  PERFORM public.record_locked_edit(
    v_unlock,
    jsonb_build_object('table', 'WorkTrackers', 'op', 'update', 'fields', v_fields),
    v_bill_changed
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_work_tracker_billed_week
  BEFORE INSERT OR UPDATE OR DELETE
  ON public."WorkTrackers"
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_work_tracker_billed_week();

-- ── 6. The guard on WorkTrackerLineItems ────────────────────────────────────

CREATE OR REPLACE FUNCTION public.guard_work_tracker_line_item_billed_week()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_tracker uuid;
  v_unlock uuid;
  v_trackers uuid[] := '{}';
  v_row jsonb;
  v_msg_b constant text :=
    'This work tracker is locked: its week already has a QuickBooks bill. An administrator can unlock it.';
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP <> 'INSERT' THEN
    v_trackers := v_trackers || OLD.work_tracker_uuid;
  END IF;
  IF TG_OP <> 'DELETE' AND NOT (NEW.work_tracker_uuid = ANY (v_trackers)) THEN
    v_trackers := v_trackers || NEW.work_tracker_uuid;
  END IF;

  FOREACH v_tracker IN ARRAY v_trackers LOOP
    IF NOT public.work_tracker_is_in_billed_week(v_tracker) THEN
      CONTINUE;
    END IF;

    v_unlock := public.work_tracker_open_unlock(v_tracker);
    IF v_unlock IS NULL THEN
      RAISE EXCEPTION '%', v_msg_b USING ERRCODE = '42501';
    END IF;

    v_row := CASE WHEN TG_OP = 'DELETE'
      THEN jsonb_build_object(
        'type', OLD.type, 'qty_decimal', OLD.qty_decimal,
        'unit_amt_cents', OLD.unit_amt_cents, 'description', OLD.description)
      ELSE jsonb_build_object(
        'type', NEW.type, 'qty_decimal', NEW.qty_decimal,
        'unit_amt_cents', NEW.unit_amt_cents, 'description', NEW.description)
    END;

    PERFORM public.record_locked_edit(
      v_unlock,
      jsonb_build_object('table', 'WorkTrackerLineItems', 'op', lower(TG_OP), 'row', v_row)
        || CASE WHEN TG_OP = 'UPDATE'
             THEN jsonb_build_object('was', jsonb_build_object(
               'type', OLD.type, 'qty_decimal', OLD.qty_decimal,
               'unit_amt_cents', OLD.unit_amt_cents, 'description', OLD.description))
             ELSE '{}'::jsonb
           END,
      false
    );
  END LOOP;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER guard_work_tracker_line_item_billed_week
  BEFORE INSERT OR UPDATE OR DELETE
  ON public."WorkTrackerLineItems"
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_work_tracker_line_item_billed_week();

-- ── 7. The guard on WorkTrackerGroups ───────────────────────────────────────
-- The group's update policy lets an admin, an account manager and an accountant change any column.
-- Without this, the lock could be left by detaching the bill, by moving the group to another driver
-- or week (the lock is found by those two), or by deleting the group once its trackers are gone; and
-- a week could be marked Bill needs update by hand.

CREATE OR REPLACE FUNCTION public.guard_work_tracker_group_bill()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.qbo_bill_id IS NOT NULL AND btrim(OLD.qbo_bill_id) <> '' THEN
      RAISE EXCEPTION 'A week with a QuickBooks bill cannot be deleted.' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  -- Setting the bill on a week that has none, or writing the same id back (Update Bill), is fine.
  IF OLD.qbo_bill_id IS NOT NULL AND btrim(OLD.qbo_bill_id) <> '' THEN
    IF NEW.qbo_bill_id IS DISTINCT FROM OLD.qbo_bill_id THEN
      RAISE EXCEPTION 'A QuickBooks bill cannot be detached from its week or replaced by another.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.driver_uuid IS DISTINCT FROM OLD.driver_uuid
       OR NEW.week_start IS DISTINCT FROM OLD.week_start THEN
      RAISE EXCEPTION 'A week with a QuickBooks bill cannot be moved to another driver or week.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- A change to a locked work tracker marks a week (record_locked_edit) and only a bill that was
  -- checked against the trackers clears it (settle_work_tracker_bill). A user does neither.
  IF NEW.bill_needs_update IS DISTINCT FROM OLD.bill_needs_update THEN
    RAISE EXCEPTION 'Bill needs update is set and cleared only by the database and Update Bill.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_work_tracker_group_bill
  BEFORE UPDATE OF qbo_bill_id, bill_needs_update, driver_uuid, week_start OR DELETE
  ON public."WorkTrackerGroups"
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_work_tracker_group_bill();

-- ── 8. Whether the bill matches the trackers it was made from ───────────────
-- Making or updating a bill takes seconds: the trackers are read, QuickBooks answers, the group is
-- saved. A tracker changed in between is not on the bill. The server takes a snapshot of what a bill
-- holds before it reads the trackers, and afterwards settles the flag against it.

CREATE OR REPLACE FUNCTION public.work_tracker_bill_snapshot(p_group uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', w.id,
        'pay_cents', w.pay_cents,
        'type', w.work_tracker_type_uuid,
        'pickup', public.work_tracker_address_text(w.pickup_address_uuid),
        'dropoff', public.work_tracker_address_text(w.dropoff_address_uuid)
      )
      ORDER BY w.id
    ),
    '[]'::jsonb
  )
  FROM public."WorkTrackerGroups" g
  JOIN public."WorkTrackers" w
    ON w.driver_uuid = g.driver_uuid
   AND public.get_week_start(w.date) = g.week_start
  WHERE g.id = p_group;
$$;

-- Sets the flag to "the week is no longer what was billed" and returns it. It takes the group's row
-- first: an unlocked Save marking the week at the same moment waits, or is waited for.
CREATE OR REPLACE FUNCTION public.settle_work_tracker_bill(p_group uuid, p_billed jsonb)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_changed boolean;
BEGIN
  PERFORM 1 FROM public."WorkTrackerGroups" WHERE id = p_group FOR UPDATE;
  v_changed := public.work_tracker_bill_snapshot(p_group) IS DISTINCT FROM p_billed;
  UPDATE public."WorkTrackerGroups" SET bill_needs_update = v_changed WHERE id = p_group;
  RETURN v_changed;
END;
$$;

-- The server only: a signed-in user who could settle a bill could clear the flag by hand.
REVOKE ALL ON FUNCTION public.work_tracker_bill_snapshot(uuid) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_work_tracker_bill(uuid, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.work_tracker_bill_snapshot(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_work_tracker_bill(uuid, jsonb) TO service_role;

-- ── 9. The guard on WorkTrackerLockedEdits ──────────────────────────────────

CREATE OR REPLACE FUNCTION public.guard_work_tracker_locked_edit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT ('admin' = ANY (public.get_user_roles())) THEN
      RAISE EXCEPTION 'Only an administrator can unlock a work tracker.' USING ERRCODE = '42501';
    END IF;
    IF NEW.edited_by_user_uuid IS DISTINCT FROM public.get_current_user_uuid() THEN
      RAISE EXCEPTION 'An unlock is opened by the administrator himself.' USING ERRCODE = '42501';
    END IF;
    IF NEW.closed_at IS NOT NULL
       OR NEW.emailed_at IS NOT NULL
       OR NEW.bill_changed
       OR NEW.changes <> '[]'::jsonb THEN
      RAISE EXCEPTION 'A new unlock must be open and empty.' USING ERRCODE = '42501';
    END IF;
    -- The group must be the billed group of that tracker.
    IF NOT EXISTS (
      SELECT 1
      FROM public."WorkTrackers" w
      JOIN public."WorkTrackerGroups" g ON g.id = NEW.worktracker_group_uuid
      WHERE w.id = NEW.work_tracker_uuid
        AND g.driver_uuid = w.driver_uuid
        AND g.week_start = public.get_week_start(w.date)
        AND g.qbo_bill_id IS NOT NULL
        AND btrim(g.qbo_bill_id) <> ''
    ) THEN
      RAISE EXCEPTION 'Only a work tracker of a week with a QuickBooks bill can be unlocked.'
        USING ERRCODE = '42501';
    END IF;
    -- The two minutes of work_tracker_open_unlock are counted by the server's clock.
    NEW.created_at := now();
    RETURN NEW;
  END IF;

  -- UPDATE: a user can only close an open unlock.
  IF OLD.closed_at IS NOT NULL
     OR NEW.closed_at IS NULL
     OR (to_jsonb(NEW) - 'closed_at') <> (to_jsonb(OLD) - 'closed_at') THEN
    RAISE EXCEPTION 'An unlock can only be closed; nothing else of it can change.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_work_tracker_locked_edit
  BEFORE INSERT OR UPDATE
  ON public."WorkTrackerLockedEdits"
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_work_tracker_locked_edit();
