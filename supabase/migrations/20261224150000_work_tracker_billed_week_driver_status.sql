-- A driver still does their job in a week that has a QuickBooks bill.
--
-- Spec: docs/specs/work-tracker-billed-week-lock.md (D25, amends D3)
--
-- 20261224130000 refused every write of the driver on a tracker of a billed week. The mobile app
-- (br_driver) uploads up to 500 queued writes as one batch and, on a refusal (42501), drops the
-- whole batch, so accepting one old trip could silently lose inspections, photo rows and damage
-- reports queued after it. The guard now lets the tracker's own driver write what the app writes.
--
-- The function is that of 20261224130000 with one branch added after the Bill of Lading exception.
-- The office is judged as before, and so is a delete or an insert. The trigger is unchanged.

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
  v_driver_columns constant text[] := ARRAY[
    'status', 'status_changed_at', 'accepted_at', 'started_at', 'completed_at', 'declined_at',
    'abandoned_at', 'pre_inspection_uuid', 'post_inspection_uuid', 'actual_bleacher_uuid',
    'bleacher_change_reason', 'bol_number', 'updated_at'
  ];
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

  -- The driver of the tracker does the job in a billed week too (D25): the status, its moments, the
  -- inspections, the bleacher actually taken and the Bill of Lading number, none of which is on the
  -- bill. The mobile app sends its queue in batches and one refused write throws the whole batch
  -- away, photos and damage reports with it. Anything else in the same write is refused below.
  IF OLD.driver_uuid = public.get_current_driver_id()
     AND (to_jsonb(NEW) - v_driver_columns) = (to_jsonb(OLD) - v_driver_columns) THEN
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
