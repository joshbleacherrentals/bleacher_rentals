-- Parts inventory: the list of part categories and the on-hand parts.
-- Spec: docs/specs/parts-inventory-tables.md
--
-- 1. PartCategories: the categories parts are sorted into (Jacks, Tires). Switched off with
--    is_active, never deleted. The table starts empty.
-- 2. PartsInventory: one row is a kind of part held in a zone, by a driver or by nobody.
--    Current stock only. There is no column for the total: it is quantity * unit_cost_cents.
--
-- Both tables are read and written by admin and maintainer only. Nobody deletes a row through
-- the API: a part row is hidden with deleted, a category is switched off with is_active.
-- Deploy the br_powersync streams first (spec section 12).

-- =====================
-- 1. PartCategories
-- =====================
create table public."PartCategories" (
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  is_active boolean not null default true,
  constraint "PartCategories_pkey" primary key (id),
  constraint "PartCategories_name_check" check (name <> '' and name = btrim(name))
);

-- A second category whose name differs only by case is refused with 23505.
create unique index "PartCategories_name_key_idx"
  on public."PartCategories" (lower(name));

alter table public."PartCategories" enable row level security;

create policy "rbac_select" on public."PartCategories"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,maintainer}'::text[]);

create policy "rbac_insert" on public."PartCategories"
  as permissive for insert to authenticated
  with check (public.get_user_roles() && '{admin,maintainer}'::text[]);

create policy "rbac_update" on public."PartCategories"
  as permissive for update to authenticated
  using (public.get_user_roles() && '{admin,maintainer}'::text[])
  with check (public.get_user_roles() && '{admin,maintainer}'::text[]);

-- No delete policy: a category is switched off with is_active.

-- =====================
-- 2. PartsInventory
-- =====================
create table public."PartsInventory" (
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  zone_uuid uuid not null,
  driver_uuid uuid,
  part_category_uuid uuid not null,
  part_description text,
  quantity integer not null,
  unit_cost_cents integer,
  currency public.currency not null default 'USD',
  notes text,
  deleted boolean not null default false,
  constraint "PartsInventory_pkey" primary key (id),
  constraint "PartsInventory_zone_uuid_fkey"
    foreign key (zone_uuid) references public."Zones" (id),
  constraint "PartsInventory_driver_uuid_fkey"
    foreign key (driver_uuid) references public."Drivers" (id),
  constraint "PartsInventory_part_category_uuid_fkey"
    foreign key (part_category_uuid) references public."PartCategories" (id),
  constraint "PartsInventory_quantity_check" check (quantity >= 0),
  constraint "PartsInventory_unit_cost_cents_check" check (unit_cost_cents >= 0)
);

comment on column public."PartsInventory".driver_uuid is
  'Who holds the parts (Drivers.id); null = nobody in particular.';
comment on column public."PartsInventory".unit_cost_cents is
  'Cost of one piece in cents, in the currency of the row; null = unknown, which is not zero. The total of a row is quantity * unit_cost_cents: there is no column for it.';
comment on column public."PartsInventory".deleted is
  'Soft delete: true hides the row. Only a developer sets it back in the database.';

alter table public."PartsInventory" enable row level security;

create policy "rbac_select" on public."PartsInventory"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,maintainer}'::text[]);

create policy "rbac_insert" on public."PartsInventory"
  as permissive for insert to authenticated
  with check (public.get_user_roles() && '{admin,maintainer}'::text[]);

create policy "rbac_update" on public."PartsInventory"
  as permissive for update to authenticated
  using (public.get_user_roles() && '{admin,maintainer}'::text[])
  with check (public.get_user_roles() && '{admin,maintainer}'::text[]);

-- No delete policy: a part row is hidden with deleted.
