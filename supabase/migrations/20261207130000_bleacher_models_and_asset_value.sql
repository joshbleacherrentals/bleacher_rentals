-- Bleacher models and the asset value on the Assets page.
-- Spec: docs/specs/bleacher-models-and-asset-value.md
--
-- 1. BleacherModels: the list of manufacturer model codes (TSP15-450, BR7-108), shared by all
--    bleachers. Two names are the same model when they differ only by case, spaces and hyphens.
-- 2. Bleachers: model_uuid points to a model; model_number (empty in production) is dropped.
--    asset_value_cents stays as maintenance-01 made it (integer, at least 0, US dollars).
-- 3. A one-time import of the models and values from Sam's sheet, tab Bleacher Inventory.
--
-- Deploy the br_powersync rule first: the mobile Bleachers rule must be a column list without
-- asset_value_cents before this migration stores the first values (step 3).

-- =====================
-- 1. BleacherModels
-- =====================
create table public."BleacherModels" (
  id uuid not null default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  constraint "BleacherModels_pkey" primary key (id),
  constraint "BleacherModels_name_check" check (name <> '' and name = btrim(name))
);

-- The key of a name: lower case, no space (U+0020) and no hyphen-minus (U+002D). A second model
-- with the same key is refused with 23505.
create unique index "BleacherModels_name_key_idx"
  on public."BleacherModels" (lower(replace(replace(name, ' ', ''), '-', '')));

alter table public."BleacherModels" enable row level security;

-- Read like the bleachers themselves; added by admin and maintainer; nobody renames or removes
-- a model from the app, so there is no update and no delete policy.
create policy "rbac_select" on public."BleacherModels"
  as permissive for select to authenticated
  using (public.get_user_roles() && '{admin,account_manager,viewer,maintainer}'::text[]);

create policy "rbac_insert" on public."BleacherModels"
  as permissive for insert to authenticated
  with check (public.get_user_roles() && '{admin,maintainer}'::text[]);

-- =====================
-- 2. Bleachers: a link to the model instead of the free text
-- =====================
alter table public."Bleachers"
  add column model_uuid uuid references public."BleacherModels" (id),
  drop column model_number;

-- =====================
-- 3. One-time import from Sam's sheet (tab Bleacher Inventory)
--    Rows: bleacher number, model text as the sheet writes it, asset value in US dollars as
--    cents. Used only where a live bleacher (deleted = false) has that number. Fills only what
--    is empty, so running it again overwrites nothing.
-- =====================
create temp table bleacher_import_sheet (
  bleacher_number integer primary key,
  model_text text not null,
  asset_value_cents integer not null
);

insert into bleacher_import_sheet (bleacher_number, model_text, asset_value_cents) values
  (4, 'TSP10-260', 6400000),
  (5, 'TSP10-300C', 8900000),
  (9, 'TSP15-450 (old version)', 8900000),
  (12, 'Speedy4510', 8100000),
  (14, 'Speedy4010', 7600000),
  (15, 'Speedy4010', 7600000),
  (16, 'Speedy4510', 8400000),
  (17, 'Speedy4510', 8400000),
  (18, 'Speedy4510', 8400000),
  (19, 'Speedy4510', 8400000),
  (20, 'SPEEDY 45', 7200000),
  (24, 'Speedy9-30', 4900000),
  (25, 'TSP15-450', 11500000),
  (26, 'TSP15-450', 11500000),
  (27, 'TSP15-450', 11500000),
  (28, 'Speedy4510', 9200000),
  (29, 'SPEEDY9-30', 4900000),
  (30, 'Speedy4010', 6900000),
  (32, 'Speedy4510', 9600000),
  (33, 'Speedy4510', 9600000),
  (34, 'TSP15-450', 12400000),
  (35, 'TSP15-450', 12400000),
  (36, 'Speedy4010', 7900000),
  (37, 'Speedy4510', 9600000),
  (38, 'Speedy4010', 7900000),
  (39, 'Speedy4510', 10200000),
  (40, 'Speedy4010', 7900000),
  (41, 'Speedy4510', 9900000),
  (43, 'TSP15-450', 13200000),
  (44, 'TSP15-450', 13200000),
  (45, 'VIP8-123', 13200000),
  (46, 'TSP10-300', 7800000),
  (47, 'TSP10-300', 7800000),
  (49, 'TSP10-300', 7800000),
  (50, 'TSP15-450', 13200000),
  (51, 'TSP15-450', 13200000),
  (53, '7 row, 120 seats', 3000000),
  (54, 'TSP15-450', 14500000),
  (55, 'TSP15-450', 14500000),
  (56, 'TSP15-450', 14500000),
  (57, 'TSP15-450', 14500000),
  (58, 'TSP15-450', 14500000),
  (59, 'TSP15-450', 14500000),
  (60, 'TSP15-450', 14500000),
  (61, 'TSP15-450', 14500000),
  (63, 'BR7-200', 7200000),
  (64, 'BR7-200', 7200000),
  (65, 'TSP15-450', 15800000),
  (66, 'TSP15-450', 15800000),
  (67, 'TSP15-450', 15800000),
  (68, 'TSP15-450', 15800000),
  (69, 'TSP15-450', 15800000),
  (70, 'TSP15-450', 15800000),
  (71, 'BR7-100', 4200000),
  (72, 'BR7-100', 4200000),
  (73, 'BR7-100', 4200000),
  (74, 'BR7-100', 4200000),
  (75, 'BR7-150', 6500000),
  (76, 'BR10-140', 5600000),
  (79, 'BR7-150', 6500000),
  (80, 'BR-7-100', 4200000),
  (81, 'BR-7-100', 4200000),
  (85, 'BR10-285', 9600000),
  (86, 'BR10-285', 9600000),
  (88, 'BR10-285', 9600000),
  (89, 'BR10-285', 9600000),
  (90, 'TSP15-450', 16500000),
  (91, 'TSP15-450', 16500000),
  (92, 'BR7-108', 4200000),
  (93, 'BR7-108', 4200000),
  (94, 'BR7-108', 4200000),
  (95, 'BR7-108', 4200000),
  (96, 'BR7-108', 4200000),
  (97, 'BR7-108', 4200000),
  (99, 'BR7-108', 4200000),
  (100, 'BR7-108', 4200000),
  (101, 'BR7-108', 4200000),
  (102, 'BR10-285', 9600000),
  (103, 'BR10-285', 9600000),
  (104, 'BR10-285', 9600000),
  (105, 'BR10-285 Canopy', 20000000),
  (106, 'BR10-285 Canopy', 20000000),
  (107, 'BR10-285', 9600000),
  (108, 'BR10-285', 9600000),
  (109, 'BR10-285', 9600000),
  (110, 'BR10-285', 9600000),
  (111, 'BR10-285', 9600000),
  (112, 'BR10-285', 9600000),
  (113, 'BR10-285', 9600000),
  (114, 'BR10-285', 9600000),
  (115, 'BR10-285', 9600000),
  (116, 'BR10-285', 9600000),
  (117, 'TSP15-450', 16500000),
  (118, 'TSP15-450', 16500000),
  (119, 'BR7-108', 4200000),
  (120, 'BR7-108', 4200000),
  (121, 'BR10-214', 13000000),
  (122, 'BR10-214', 13000000),
  (123, 'BR7-108', 4200000),
  (124, 'BR7-108', 4200000),
  (125, 'BR7-108', 4200000),
  (126, 'BR7-108', 4200000),
  (127, 'BR10-285', 9600000),
  (128, 'BR10-285', 9600000),
  (129, 'BR10-285', 9600000),
  (130, 'BR10-285', 9600000),
  (131, 'BR10-285', 9600000),
  (132, 'BR10-285', 9600000);

-- The guard: 108 rows that add up to the sheet's total row, $10,233,000.00. A typing slip in the
-- list stops the migration.
do $guard$
declare
  v_rows integer;
  v_total bigint;
begin
  select count(*), coalesce(sum(asset_value_cents), 0)
    into v_rows, v_total
  from bleacher_import_sheet;

  if v_rows <> 108 or v_total <> 1023300000 then
    raise exception 'Bleacher Inventory list is wrong: % rows adding up to % cents (expected 108 rows, 1023300000 cents)',
      v_rows, v_total;
  end if;
end
$guard$;

-- The rows that match a live bleacher, with the key of their model text.
create temp table bleacher_import_used as
select s.bleacher_number,
       btrim(s.model_text) as model_text,
       lower(replace(replace(btrim(s.model_text), ' ', ''), '-', '')) as model_key,
       s.asset_value_cents,
       b.id as bleacher_id
from bleacher_import_sheet s
join public."Bleachers" b
  on b.bleacher_number = s.bleacher_number
 and b.deleted = false;

-- The name of a model: the writing most used rows have; on a tie, the writing of the row with the
-- lowest bleacher number.
create temp table bleacher_import_names as
select distinct on (w.model_key) w.model_key, w.model_text
from (
  select u.model_key,
         u.model_text,
         count(*) as writings,
         min(u.bleacher_number) as first_number
  from bleacher_import_used u
  group by u.model_key, u.model_text
) w
order by w.model_key, w.writings desc, w.first_number asc;

-- A model whose key is already in the list is reused, not added again.
insert into public."BleacherModels" (name)
select n.model_text
from bleacher_import_names n
where not exists (
  select 1
  from public."BleacherModels" m
  where lower(replace(replace(m.name, ' ', ''), '-', '')) = n.model_key
);

-- Fill the model and the value only where they are empty.
update public."Bleachers" b
set model_uuid = coalesce(b.model_uuid, m.id),
    asset_value_cents = coalesce(b.asset_value_cents, u.asset_value_cents)
from bleacher_import_used u
join public."BleacherModels" m
  on lower(replace(replace(m.name, ' ', ''), '-', '')) = u.model_key
where b.id = u.bleacher_id
  and (b.model_uuid is null or b.asset_value_cents is null);

drop table bleacher_import_names;
drop table bleacher_import_used;
drop table bleacher_import_sheet;
