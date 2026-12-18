-- MaintenanceLineItems.credit_card_fee_cents: the fifth amount of a repair service.
-- Spec: docs/specs/maintenance-credit-card-fee.md
--
-- Set by the "Credit Card Fee" field of the Add service / Edit service window. Existing rows get 0,
-- so no existing sum changes and nothing is recomputed. Like the other four amounts it cannot be
-- negative.

alter table public."MaintenanceLineItems"
  add column if not exists credit_card_fee_cents integer not null default 0;

alter table public."MaintenanceLineItems"
  drop constraint if exists "MaintenanceLineItems_credit_card_fee_check";

alter table public."MaintenanceLineItems"
  add constraint "MaintenanceLineItems_credit_card_fee_check" check (credit_card_fee_cents >= 0);

-- cost_cents stays the full invoice total: the sum of the five amounts of the live lines. Same
-- function as before (20261123120000_maintenance_schema.sql) with the fifth term; the trigger that
-- calls it is not recreated.
create or replace function public.maintenance_line_items_sync_cost()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event uuid;
  v_total bigint;
begin
  for v_event in
    select distinct e
    from unnest(array[
      case when tg_op <> 'INSERT' then old.maintenance_event_uuid end,
      case when tg_op <> 'DELETE' then new.maintenance_event_uuid end
    ]) as e
    where e is not null
  loop
    select coalesce(
             sum(li.labor_cents + li.parts_cents + li.tax_cents + li.freight_cents
                 + li.credit_card_fee_cents),
             0)
      into v_total
    from public."MaintenanceLineItems" li
    where li.maintenance_event_uuid = v_event
      and li.deleted = false;

    update public."MaintenanceEvents" me
       set cost_cents = v_total::integer
     where me.id = v_event
       and me.cost_cents is distinct from v_total::integer;
  end loop;

  return null;
end;
$$;
