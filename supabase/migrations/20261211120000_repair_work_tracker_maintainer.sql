-- =============================================================
-- Maintainer: create and manage Repair / Maintenance work trackers
-- Spec: docs/specs/repair-work-tracker.md (section 4.2)
--
-- A maintainer creates and manages work trackers of the type Repair / Maintenance, their lines,
-- the address of such a tracker, and the notification that tells the driver about it. Every other
-- type stays out of reach.
--
-- Permissive policies are OR-ed, so the maintainer rules sit beside the existing ones and the
-- administrator, account manager, driver and select rules do not change. worktrackers_select
-- already lists the maintainer (20261001120000_maintainer_dashboard_cells.sql).
--
-- Deploy order: sync rules (br_powersync) first, then this migration, then the app. A refused
-- write is dropped silently by PowerSync.
-- =============================================================

-- ── 1. Three helpers ────────────────────────────────────────────────────────
-- A policy cannot read WorkTrackerTypes itself: a maintainer has no SELECT on it. SECURITY DEFINER
-- helpers answer "is this the Repair / Maintenance type?" without giving that read away. The third
-- answers "does anything else use this address?" for the same reason: a maintainer cannot read
-- Venues, Companies or SalesOffices, and a subquery inside a policy runs with his rights.

create or replace function public.is_repair_work_tracker_type(p_type uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public."WorkTrackerTypes" t
    where t.id = p_type
      and t.code = 'repair_maintenance'
  );
$$;

create or replace function public.is_repair_work_tracker(p_tracker uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public."WorkTrackers" w
    join public."WorkTrackerTypes" t on t.id = w.work_tracker_type_uuid
    where w.id = p_tracker
      and t.code = 'repair_maintenance'
  );
$$;

-- True when a record that is not a repair tracker, a repair (MaintenanceEvents) or a vendor uses the
-- address: an event, a venue, a company, a driver, a sales office, a storage location, or a work
-- tracker of another type. A repair and a vendor are left out on purpose: the policy admits them on
-- their own branches.
create or replace function public.is_address_shared_with_other_records(p_address uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public."Events" x where x.address_uuid = p_address)
      or exists (select 1 from public."Venues" x where x.address_uuid = p_address)
      or exists (
        select 1 from public."Companies" x
        where x.billing_address_uuid = p_address or x.shipping_address_uuid = p_address
      )
      or exists (select 1 from public."Drivers" x where x.address_uuid = p_address)
      or exists (select 1 from public."SalesOffices" x where x.address_uuid = p_address)
      or exists (select 1 from public."StorageLocations" x where x.address_uuid = p_address)
      or exists (
        select 1
        from public."WorkTrackers" w
        where (w.pickup_address_uuid = p_address or w.dropoff_address_uuid = p_address)
          and not public.is_repair_work_tracker_type(w.work_tracker_type_uuid)
      );
$$;

revoke all on function public.is_repair_work_tracker_type(uuid) from public, anon;
revoke all on function public.is_repair_work_tracker(uuid) from public, anon;
revoke all on function public.is_address_shared_with_other_records(uuid) from public, anon;
grant execute on function public.is_repair_work_tracker_type(uuid) to authenticated;
grant execute on function public.is_repair_work_tracker(uuid) to authenticated;
grant execute on function public.is_address_shared_with_other_records(uuid) to authenticated;

-- ── 2. WorkTrackers ─────────────────────────────────────────────────────────
-- USING on update and delete: a maintainer cannot touch a Trip or a Site Visit.
-- WITH CHECK on insert and update: a maintainer cannot make a tracker of another type, nor turn
-- one into another type. No rule on the status, the creator, the bleacher or the driver.

create policy worktrackers_maintainer_insert on public."WorkTrackers"
  as permissive for insert to authenticated
  with check (
    public.get_user_roles() && '{maintainer}'::text[]
    and public.is_repair_work_tracker_type(work_tracker_type_uuid)
  );

create policy worktrackers_maintainer_update on public."WorkTrackers"
  as permissive for update to authenticated
  using (
    public.get_user_roles() && '{maintainer}'::text[]
    and public.is_repair_work_tracker_type(work_tracker_type_uuid)
  )
  with check (
    public.get_user_roles() && '{maintainer}'::text[]
    and public.is_repair_work_tracker_type(work_tracker_type_uuid)
  );

create policy worktrackers_maintainer_delete on public."WorkTrackers"
  as permissive for delete to authenticated
  using (
    public.get_user_roles() && '{maintainer}'::text[]
    and public.is_repair_work_tracker_type(work_tracker_type_uuid)
  );

-- ── 3. WorkTrackerLineItems: the lines of a tracker of the type, and no other ──────────
-- The window saves its lines by deleting all of a tracker's rows and inserting them again, so all
-- four operations are needed.

create policy work_tracker_line_items_maintainer_select on public."WorkTrackerLineItems"
  as permissive for select to authenticated
  using (
    public.get_user_roles() && '{maintainer}'::text[]
    and public.is_repair_work_tracker(work_tracker_uuid)
  );

create policy work_tracker_line_items_maintainer_insert on public."WorkTrackerLineItems"
  as permissive for insert to authenticated
  with check (
    public.get_user_roles() && '{maintainer}'::text[]
    and public.is_repair_work_tracker(work_tracker_uuid)
  );

create policy work_tracker_line_items_maintainer_update on public."WorkTrackerLineItems"
  as permissive for update to authenticated
  using (
    public.get_user_roles() && '{maintainer}'::text[]
    and public.is_repair_work_tracker(work_tracker_uuid)
  )
  with check (
    public.get_user_roles() && '{maintainer}'::text[]
    and public.is_repair_work_tracker(work_tracker_uuid)
  );

create policy work_tracker_line_items_maintainer_delete on public."WorkTrackerLineItems"
  as permissive for delete to authenticated
  using (
    public.get_user_roles() && '{maintainer}'::text[]
    and public.is_repair_work_tracker(work_tracker_uuid)
  );

-- ── 4. DriverPayRanges: a maintainer reads the pay tiers (the rates block of the window) ──
-- Read only. The window reads the tiers with the Supabase client (fetchDriverPaymentData).

alter policy driver_pay_ranges_select on public."DriverPayRanges"
  using (public.get_user_roles() && '{admin,account_manager,accountant,maintainer}'::text[]);

-- ── 5. Addresses: the address of a tracker of the type ──────────────────────
-- Without this, changing the address of a saved tracker is refused and PowerSync drops the change
-- silently. The window copies an address it shares with an event, a venue or another tracker
-- instead of editing it (fetchSharedAddressUuids). Delete is not touched.
--
-- ALTER POLICY replaces the whole USING, so it has to carry every branch already there: a repair's
-- address (20260923140000) and a vendor's address (20261127120000, the Vendors page). Leaving the
-- vendor branch out would silently stop a maintainer saving a vendor's address.

alter policy maintainer_addresses_update on public."Addresses"
  using (
    public.get_user_roles() && '{maintainer}'::text[]
    and (
      exists (select 1 from public."MaintenanceEvents" me where me.address_uuid = "Addresses".id)
      or exists (select 1 from public."Vendors" v where v.address_uuid = "Addresses".id)
      or (
        exists (
          select 1
          from public."WorkTrackers" w
          where (w.pickup_address_uuid = "Addresses".id or w.dropoff_address_uuid = "Addresses".id)
            and public.is_repair_work_tracker_type(w.work_tracker_type_uuid)
        )
        -- RLS must hold what the client only does by copying (fetchSharedAddressUuids): a
        -- maintainer can point a tracker of the type at any address id, so a tracker's address is
        -- editable only while nothing else uses it. Without this, linking a tracker to a
        -- customer's address would let a maintainer rewrite it. The helper reads the owners with
        -- its own rights: inline subqueries ran as the maintainer, who cannot read Venues,
        -- Companies or SalesOffices, saw no rows there and let the edit through.
        and not public.is_address_shared_with_other_records("Addresses".id)
      )
    )
  );

-- ── 6. Notifications: the notification a save sends to the driver ───────────
-- Saving, releasing or deleting a tracker writes a Notifications row for the driver (the window does
-- it in the same transaction as the tracker). The table is writable by an administrator and an
-- account manager only (20260513153019_role_accessibility_policy.sql replaced the open policy of
-- 20260226192530), so a maintainer's save kept the tracker and lost the notification: the driver
-- was never told. Insert, and only to a user who is a driver. PowerSync uploads a new row as an
-- upsert (INSERT ... ON CONFLICT DO UPDATE), and Postgres applies the SELECT policy to the row of
-- an upsert, so an insert policy alone failed it with 42501: the maintainer may also read the
-- notifications addressed to drivers (the same precedent as DashboardFilterSettings in
-- 20261001120000). A maintainer changes and deletes none. The push trigger on the table is
-- SECURITY DEFINER.

create policy notifications_maintainer_insert on public."Notifications"
  as permissive for insert to authenticated
  with check (
    public.get_user_roles() && '{maintainer}'::text[]
    and exists (
      select 1
      from public."Drivers" d
      where d.user_uuid = "Notifications".user_id
    )
  );

create policy notifications_maintainer_select on public."Notifications"
  as permissive for select to authenticated
  using (
    public.get_user_roles() && '{maintainer}'::text[]
    and exists (
      select 1
      from public."Drivers" d
      where d.user_uuid = "Notifications".user_id
    )
  );

-- ── 7. The week-group triggers run as their owner ───────────────────────────
-- Inserting a tracker with a driver and a date finds or creates the WorkTrackerGroups row of the
-- driver's week (assign_) and reads it (validate_). With the caller's rights both fail for a
-- maintainer, who may neither read nor insert groups, so the whole insert would be refused.
-- Same bodies as 20260226223420_paying_drivers.sql; only security definer and the search_path are
-- added, the pattern of 20260603130000_scorecard_triggers_security_definer.sql. Nothing changes for
-- an administrator, an account manager or a driver, and a maintainer is still given no access to
-- the groups themselves.

create or replace function public.validate_worktracker_group()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group_driver_uuid uuid;
  v_group_week_start date;
  v_group_week_end date;
begin
  -- Only validate if worktracker_group_uuid is set
  if NEW.worktracker_group_uuid is null then
    return NEW;
  end if;

  -- Get group details
  select driver_uuid, week_start, week_end
  into v_group_driver_uuid, v_group_week_start, v_group_week_end
  from public."WorkTrackerGroups"
  where id = NEW.worktracker_group_uuid;

  -- Check if group exists
  if not found then
    raise exception 'WorkTrackerGroup with id % does not exist', NEW.worktracker_group_uuid;
  end if;

  -- Validate driver matches
  if NEW.driver_uuid is not null and NEW.driver_uuid != v_group_driver_uuid then
    raise exception 'WorkTracker driver_uuid (%) must match WorkTrackerGroup driver_uuid (%)', 
      NEW.driver_uuid, v_group_driver_uuid;
  end if;

  -- Validate date is within week range
  if NEW.date is not null and (NEW.date < v_group_week_start or NEW.date > v_group_week_end) then
    raise exception 'WorkTracker date (%) must be within group week range (% to %)', 
      NEW.date, v_group_week_start, v_group_week_end;
  end if;

  return NEW;
end;
$$;

create or replace function public.assign_worktracker_to_group()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_week_start date;
  v_week_end date;
  v_group_uuid uuid;
begin
  -- Only process if we have both a date and driver
  if NEW.date is null or NEW.driver_uuid is null then
    return NEW;
  end if;

  -- Calculate week boundaries
  v_week_start := get_week_start(NEW.date);
  v_week_end := get_week_end(NEW.date);

  -- Try to find existing group
  select id into v_group_uuid
  from public."WorkTrackerGroups"
  where driver_uuid = NEW.driver_uuid
    and week_start = v_week_start
    and week_end = v_week_end
  limit 1;

  -- Create group if it doesn't exist
  if v_group_uuid is null then
    insert into public."WorkTrackerGroups" (driver_uuid, week_start, week_end, status)
    values (NEW.driver_uuid, v_week_start, v_week_end, 'draft')
    returning id into v_group_uuid;
  end if;

  -- Assign the group to the work tracker
  NEW.worktracker_group_uuid := v_group_uuid;

  return NEW;
end;
$$;
