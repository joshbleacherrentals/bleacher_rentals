# Accountant ROI 01: read access for accountants to repairs and pay bands

Status: **WRITTEN 2026-12-01, awaiting "Approved".** 0 open decisions; every point is D21 of the
plan. Build order: **01 of 05**. Needs: nothing. Needed by: the numbers of spec 03 on an
accountant's device, and the accountant e2e of spec 05. Plan: [accountant-roi-plan.md](accountant-roi-plan.md).
Branch: `q4-sprint-4-finance`, and the same branch in `../br_powersync` for the sync rules.
Scope: **one migration, three lines in `../br_powersync/config/sync_rules.yaml`, one row of the
permissions matrix, one SQL test.** No app code and no `AppSchema.ts` change (spec 03 adds the
`DriverPayRanges` table to the local schema).

## 0. The feature in brief (the plan's context, shortened)

**The request (user, 2026-12-01, translated).** A new last tab on the Accountant page, ROI: a list
of bleachers with their ROI and margin for a date range, sortable. Revenue comes from payments of
booked and `unsigned_changes` events. Costs are the driver pay of completed work trackers, repairs
and GPS. The whole request and all 25 decisions are in the plan (§0); this spec repeats only what
it builds on.

**How we work.** Every spec runs in its own chat. Each spec exists twice: English in the
repository, and a full Ukrainian copy as an artifact that is not committed. The user takes every
decision; a question is asked, never guessed. A spec has no "readings to confirm". Code starts
only after the user writes "Approved" for this spec.

**Decision this spec carries out.**

- **D21, who sees it.** The tab is on the Accountant page, so administrators and accountants open
  it. Accountants do not read repairs or driver pay bands today, and ROI needs both, so they get
  read access: a database read policy for `MaintenanceEvents` and `MaintenanceLineItems`, and sync
  rules that send `MaintenanceEvents`, `MaintenanceLineItems` and `DriverPayRanges` to the
  Accountants bucket. Read only: no Repairs page, no editing.

**What the code and the database have today (researched 2026-12-01).**

- **Repairs.** The select policy `maint_events_select` on `MaintenanceEvents` names `admin`,
  `account_manager`, `viewer` and `maintainer` (migration `20260923140000_maintainer_damage_maintenance.sql`).
  The select policy `rbac_select` on `MaintenanceLineItems` names the same four roles (migration
  `20261123120000_maintenance_schema.sql`). Neither names `accountant`.
- **Pay bands.** `driver_pay_ranges_select` on `DriverPayRanges` already names `admin`,
  `account_manager` and `accountant` (migration `20261006130000_accountant_team.sql`), so the
  database needs no change for them.
- **Sync today.** In the web stream of `sync_rules.yaml` the Accountants block (the one that opens
  with the comment "Accountant tables: accountant role") has Drivers, Vendors, Bleachers,
  WorkTrackers, Events, BleacherEvents and the rest, but not `MaintenanceEvents`,
  `MaintenanceLineItems` or `DriverPayRanges`. Admin and viewer have all three; the maintainer has
  the first two; the account manager has all three.
- **The matrix.** The row "Repairs & Maintenance" gives the accountant `none(ACCOUNTANT_NO_ACCESS_NOTE)`.

## 1. What this spec delivers

- **R1, the database.** An accountant can `select` rows of `MaintenanceEvents` and
  `MaintenanceLineItems`. Insert, update and delete stay as they are (admin, account manager and
  maintainer).
- **R2, the sync.** The Accountants block of the web stream also sends `MaintenanceEvents`,
  `MaintenanceLineItems` and `DriverPayRanges`, whole tables, in the same template as its
  neighbours. No join to the returned row, so no bucket per row is added.
- **R3, the matrix.** In "Repairs & Maintenance" the accountant moves from `none` to `custom`
  with a note that says what the role reads and what it does not.
- **R4, the test.** A SQL test pins R1: who reads, who does not, and that an accountant cannot
  write.

## 2. The change

### 2.1 Migration `supabase/migrations/20261201120000_accountant_roi_read_access.sql`

```sql
-- Accountant ROI 01: accountants read repairs and their services.
-- docs/specs/accountant-roi-01-access.md (D21 of docs/specs/accountant-roi-plan.md)
alter policy maint_events_select on public."MaintenanceEvents"
  using (public.get_user_roles() && '{admin,account_manager,viewer,maintainer,accountant}'::text[]);

alter policy rbac_select on public."MaintenanceLineItems"
  using (public.get_user_roles() && '{admin,account_manager,viewer,maintainer,accountant}'::text[]);
```

Nothing else: no new table, no column, no change to an insert, update or delete policy. Before the
file is committed the implementer runs `git fetch` and checks that no migration on `main` or
`develop` already uses the number `20261201120000`; if one does, the file takes the next free
number and the spec is updated.

### 2.2 Sync rules, `../br_powersync/config/sync_rules.yaml`

Three lines go in the "Accountant tables" block, after the `BleacherEvents` line, with this
comment above them:

```yaml
# The ROI tab of the Accountant page (docs/specs/accountant-roi-01-access.md in bleacher_rentals):
# costs per bleacher need the repairs and their services, and the pay bands of the drivers.
# Whole tables, the same template as the neighbours and no join to the returned row, so no
# bucket per row. Read only. Apply migration 20261201120000_accountant_roi_read_access.sql first.
```

and, one line each:

```yaml
- SELECT "MaintenanceEvents".* FROM "MaintenanceEvents" JOIN "Accountants" ON "Accountants"."is_active" = true JOIN "Users" ON "Accountants"."user_uuid" = "Users"."id" WHERE connection.parameter('app') = 'web' AND "Users"."clerk_user_id" = auth.user_id() AND "Users"."status_uuid" != '7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5'
- SELECT "MaintenanceLineItems".* FROM "MaintenanceLineItems" JOIN "Accountants" ON "Accountants"."is_active" = true JOIN "Users" ON "Accountants"."user_uuid" = "Users"."id" WHERE connection.parameter('app') = 'web' AND "Users"."clerk_user_id" = auth.user_id() AND "Users"."status_uuid" != '7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5'
- SELECT "DriverPayRanges".* FROM "DriverPayRanges" JOIN "Accountants" ON "Accountants"."is_active" = true JOIN "Users" ON "Accountants"."user_uuid" = "Users"."id" WHERE connection.parameter('app') = 'web' AND "Users"."clerk_user_id" = auth.user_id() AND "Users"."status_uuid" != '7b65d5a1-8ee0-4b7a-816d-d3ec1ed123c5'
```

`SELECT table.*`, never a column list: another bucket syncs the same tables with `*`, and a column
list would make the rows overwrite each other. The "Deliberately not synced" comment under the
block is unchanged.

### 2.3 The matrix, `src/features/userAccess/permissionPageData.ts`

In the row "Repairs & Maintenance", the accountant becomes:

```ts
accountant: custom(
  "Has no Repairs page and cannot add, edit, delete or restore a repair, its services or its files. The database lets this role read every repair and its services, and the ROI tab of the Accountant page uses them to work out the cost of each bleacher.",
),
```

`permissionPageData.test.ts` pins the exact texts, so it is updated with this one. The accountant's
role blurb (the long paragraph at the top of the matrix) gets its sentence about the ROI tab in
spec 05, when the tab exists, not here.

### 2.4 The SQL test, `supabase/tests/accountant_roi_read_access.test.sql`

Written first (red before the migration, green after), in the shape of
`accountant_team.test.sql`: one transaction rolled back at the end, pgTAP assertions, users made
by fixtures. Run as the other SQL tests are run here (through the Supabase database container,
not a host `psql`).

- An accountant-only user reads one fixture `MaintenanceEvents` row, one `MaintenanceLineItems`
  row and one `DriverPayRanges` row.
- The same user cannot insert a `MaintenanceEvents` row or a `MaintenanceLineItems` row (error
  42501), and an update and a delete of each affect 0 rows; the rows are read back afterwards,
  because an update that was filtered out proves nothing on its own.
- An inactive accountant, a developer, a driver and a user with no role read 0 rows of each of
  the two tables.
- An admin, an account manager, a viewer and a maintainer still read them (nothing was taken
  away).
- An account manager can still write; a viewer still cannot.

## 3. Checks

- **Policies.** The SQL test above, with its output in the final report.
- **Sync rules compile and bucket count.** The check of the memory note on bucket counts: copy
  `config/sync_rules.yaml` into the PowerSync container, load the service's own `sync-rules`
  library, and list the parameterised `web|*` bucket sources. The number must be the same before
  and after the three lines (2 on 2026-10-02: the user's own `Users` row and `DashboardFilterSettings`).
  A bucket per row would show as a new parameterised source.
- **Matrix.** `npx vitest run src/features/userAccess` passes with the new text.
- **No local data check.** Nothing in the app reads these tables for an accountant before spec 03,
  so there is nothing to see in a browser. The first real check is spec 05's accountant e2e.

## 4. Edge cases

- **What an accountant can read now.** Row level security cannot hide columns, so an accountant
  can read every column of a repair (notes, vendor, invoice number, cost) and of its services,
  also straight from the database API. This is what D21 chose; the matrix note says so.
- **Soft-deleted repairs and services.** They are synced like the live ones, and the app filters
  `deleted = 0` itself, as it does for every other role.
- **`DriverPayRanges` before spec 03.** The rows reach the device, but the local schema has no
  such table until spec 03, so the client drops them. Harmless.
- **An accountant who is also an account manager or an admin.** Roles are additive; nothing
  changes for them.
- **Mobile.** The mobile stream is not touched.
- **Rollback.** Put the two policies back to their four roles and remove the three sync lines.

## 5. Not in this spec

A Repairs page for accountants, any write on repairs, `BleacherMaintEvents` and `Vendors` for the
ROI tab (it needs neither; accountants already sync `Vendors`), the ROI tab, `AppSchema.ts`.

## 6. Files

Counted (1): `supabase/migrations/20261201120000_accountant_roi_read_access.sql`.

Not counted: `../br_powersync/config/sync_rules.yaml`, `permissionPageData.ts` and its test,
`supabase/tests/accountant_roi_read_access.test.sql`.

## 7. Definition of done

- `npm run tc` and `npx vitest run` (the `userAccess` tests and the rest) pass; Prettier is clean
  on the touched files only (the repository lint gate is red at baseline).
- The SQL test passes and its output is shown.
- The bucket count is shown before and after.
- Playwright: **SKIPPED**, none written in this spec (the rule that e2e is written and not run
  is spec 05's).
- Deploy order, for the day the series ships: the migration, then the sync rules, then the app
  (the `deploy` skill puts the sync rules first).
