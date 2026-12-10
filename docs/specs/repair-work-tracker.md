# Repair / Maintenance work tracker for the maintainer

Status: **WRITTEN 2026-12-09, awaiting "Approved".** 0 open decisions; D1 to D22 are the user's
answers. Branch: `q4-sprint-4-finance`.
Scope: a maintainer creates and manages work trackers of the type Repair / Maintenance (from the
repair window, from the service window and from a Dashboard cell), pays the driver through them, and the ROI tab stops
counting them. No new table, no new type, no change in the driver app.

## 1. The request

User, 2026-12-08 and 2026-12-09, translated:

- A work tracker of the type Repair / Maintenance. An administrator and an account manager create
  it, and so does the maintainer. It also appears in the list of work trackers.
- It must **not count as a cost in ROI**: the tracker exists to pay a driver for a repair, and
  that amount is already inside the repair on the Repairs page.
- It looks different in the web app and in the driver app: no inspection, and the driver cannot
  pick another bleacher with a reason, because the driver came to repair this one.
- Whether it needs transport addresses was open ("maybe").

How we work: the user takes every decision; code starts only after the user writes "Approved".
This file is the English copy; the full Ukrainian copy is a private artifact, not committed.

## 2. What already exists (researched 2026-12-09)

- **The type exists.** `WorkTrackerTypes.code = 'repair_maintenance'` is one of the 3 fixed types
  (`docs/specs/work-tracker-fixed-types.md`). Production holds 6 trackers of it: 5 completed (3
  of them with an amount, 751.28 in all) and 1 declined. Read-only query, 2026-12-09.
- **The driver app already handles it** (`br_driver`, `utils/workTrackerKind.ts`): one stop and
  one address, no inspection, the buttons Accept Job, Start, Arrived on Site, Complete Job. The
  question "which bleacher did you take, and why not the assigned one" lives inside the
  inspection, so for this type it is already absent. Nothing to change there.
- **The web window** (`WorkTrackerModal.tsx`) already shows one set of fields (Time, POC,
  Address, Instructions, stored in the `dropoff_*` columns), no Pickup column and no route map,
  and the distance query is off for this type. It still shows `BleacherSwapPanel` (actual
  bleacher and reason) and the Setup / Teardown Required checkboxes. The amount is the total of
  the Line Items tab (`pay_cents`). The driver's rates are shown only for a Trip, because their
  description needs a route.
- **ROI counts every completed tracker, whatever its type.** `buildRoiTrackersQuery` in
  `accountantRoi/hooks/useRoiCostData.ts` has only `status = 'completed'` (R8 of
  `accountant-roi-03-costs.md`). A repair tracker would be counted once in the repair and once
  as a work tracker.
- **What a maintainer has today.** Reads every work tracker (`worktrackers_select`, and the sync
  sends `WorkTrackers.*`) and every driver with their pay columns (`drivers_select`). Has no
  write policy on `WorkTrackers`, and no Work Trackers page. The sync does not send
  `WorkTrackerLineItems`, `WorkTrackerTypes`, `Contacts` or `DriverPayRanges` to a maintainer;
  the RLS of `WorkTrackerLineItems` is admin, account manager and viewer, and that of
  `DriverPayRanges` is admin, account manager and accountant. `Notifications` can be written by
  an administrator and an account manager only (`20260513153019_role_accessibility_policy.sql`
  replaced the open policy of `20260226192530`; this spec first took it for open, and the first
  test of the feature showed otherwise, D21). `Alerts` can be written by an administrator and an
  account manager only.
  `Addresses`: a maintainer inserts, and changes only an address a `MaintenanceEvents` row or a
  `Vendors` row points at (`20260923140000`, `20261127120000`).
- **The week of a driver.** Inserting a tracker with a driver and a date fires two triggers on
  `WorkTrackers` (`20260226223420_paying_drivers.sql`): `assign_worktracker_to_group` finds or
  creates the `WorkTrackerGroups` row of that driver's week, and `validate_worktracker_group`
  reads it. Both run with the rights of the caller. `WorkTrackerGroups` is readable by admin,
  account manager, viewer and accountant, and insertable by admin, account manager and
  accountant. So for a maintainer both are expected to fail (no row found, then a refused
  insert); the SQL test of this spec proves it red before the fix.
- **Nothing locks a paid week.** Today an administrator or an account manager can change the
  amount of, or delete, a tracker whose week is already in a QuickBooks bill or Ready for
  Payment. The only checks of the database are that the driver matches the group's driver and
  that the date lies in the group's week. The accountant updates the bill by hand (Update Bill).
- **Driver scope.** `resolveDriverScope` (`workTrackers/db/driverZoneScope.ts`) gives a user who is
  neither an administrator nor an account manager no drivers at all.
- **The cell shortcut.** ⌘/Ctrl+click on an empty Dashboard cell
  (`MainGridCellRenderer.handleCreateWorkTrackerShortcut`) is not gated by role: it only calls
  `checkWorkTrackerOpenAccess`, which lets a user who is not an account manager through.

## 3. Decisions

Each is the user's answer. Where the user gave a free-text answer the wording is translated.

- **D1, where a maintainer creates the tracker.** User: from the repair window, and also from the
  Dashboard.
- **D2, a link between the tracker and the repair record.** User: no link. Consequence accepted:
  the repair window cannot list its trackers (D10).
- **D3, who types the amount.** User: the maintainer types it (the Line Items tab, as today),
  and is shown the driver's rates.
- **D4, release.** User: the maintainer can put a Repair / Maintenance tracker straight to
  `released`.
- **D5, Setup / Teardown Required.** User: the two checkboxes stay.
- **D6, ROI.** User: ROI must not count work trackers of the type Repair / Maintenance.
- **D7, the window.** Options were the same Work Tracker window with the type fixed, or a new
  short form. User: the same window, type fixed to Repair / Maintenance for a maintainer.
- **D8, what a maintainer can do with such a tracker.** Options were any tracker of the type,
  also one made by an administrator or an account manager, or only their own. User: any one:
  change, delete, release and cancel.
- **D9, which rates, and where.** Options were inside the tracker window only, or also on the
  Team page. User: inside the tracker window only (rate per km, mile or hour, the tiers,
  deadhead, setup, teardown). The Team page stays closed to a maintainer.
- **D10, how a maintainer opens a tracker again.** Options were from its Dashboard cell, or a
  new list page. User: from the Dashboard cell. No list, no Work Trackers page.
- **D11, the bleacher swap in the web window.** User: hidden for the type Repair / Maintenance
  (the driver app already has none). Trip and Site Visit are unchanged.
- **D12, a Dashboard cell holding a Trip or a Site Visit.** User: a read-only window, as a
  viewer has it today.
- **D13, what the repair window fills in.** User: nothing; an empty form of the type Repair /
  Maintenance. A Dashboard cell fills in its bleacher and day, as today.
- **D14, which drivers a maintainer can choose.** User: any driver, of any zone.
- **D15, a driver's week already in a bill.** The user first asked how ordinary trackers behave
  (section 2: not locked). User: as today, no lock; the maintainer may change the amount and
  delete, like an administrator and an account manager.
- **D16, a completed tracker.** User: the maintainer can do everything with it, as with any
  other status.
- **D17, alerts.** Saving a tracker recalculates its alerts and writes them, which a maintainer
  has no right to do. User: no recalculation from a maintainer's save; the nightly cron
  (`/api/cron/alerts`) refreshes them.
- **D18, who sees the rates block.** User: only the maintainer. The window of an administrator and
  of an account manager stays as it is.
- **D19, the POC field.** The contact book is not synced to a maintainer. User: hide POC for a
  maintainer; instructions and notes stay.
- **D20, how the lines (Line Items) are synced to a maintainer.** Found while implementing: a
  sync query narrowed to the lines of Repair / Maintenance trackers joins the row it returns, so
  the compiler makes one bucket per such tracker (3 parameterised web buckets instead of 2, one
  more for every new tracker). Options: the whole table in one shared bucket, a bucket per
  tracker, or a flag column on the lines. User: the whole table, to avoid the buckets. The
  maintainer's device then holds the lines of every tracker (it already holds each tracker's
  `pay_cents` and every driver's rates); the database (RLS) still lets a maintainer read and
  write the lines of Repair / Maintenance trackers only.
- **D21, the notification a maintainer's save sends to the driver.** Found when the feature was
  first tried as a maintainer: saving or releasing a tracker writes a `Notifications` row for
  the driver in the same transaction, the table is writable by an administrator and an account
  manager only, so the tracker was saved and the notification was refused and dropped (42501):
  the driver was never told. User: give the maintainer the right to write it, in the migration
  that already exists, no new file. Insert, and only to a user who is a driver. The first
  version had the insert policy alone and failed again on the user's second try: PowerSync
  uploads a new row as an upsert (`INSERT ... ON CONFLICT DO UPDATE`), and Postgres applies
  the SELECT policy to the row of an upsert. So the maintainer also reads the notifications
  addressed to drivers (the precedent of `DashboardFilterSettings` in
  `maintainer-dashboard-cells.md`); a maintainer changes and deletes none.

Consequences of the decisions that need no question (listed in the closing message): section 4.9.

- **D22, a Work Tracker button in the service window.** User, after the first version: the window
  of a service gets a Work Tracker button too, and since the service knows its bleacher, that
  bleacher is put into the new tracker automatically. The button follows the repair window's
  (D1, D13): the users who manage repairs, a live service of a live repair, view mode, the type
  fixed to Repair / Maintenance, the date and the rest left empty, no link to the service (D2).

## 4. Changes

Build order: 4.1 ROI, 4.2 database, 4.3 PowerSync, 4.4 and 4.5 the window and its entries, 4.6
the Dashboard and the repair window, 4.7 alerts, 4.8 permissions page and data dictionary.

### 4.1 ROI does not count the type (D6)

Amends R8 of `accountant-roi-03-costs.md`: a completed tracker counts unless its type code is
`repair_maintenance`. `buildRoiTrackersQuery` joins `WorkTrackerTypes` on
`WorkTrackers.work_tracker_type_uuid` (left join, soft-deleted type rows included) and keeps the
rows whose code is null or not `repair_maintenance`. A tracker with no type, and a Site Visit,
still count. The selected columns and `RoiTrackerRow` do not change, so `trackerCosts`, the
breakdown and the labels follow with no edit. The five completed trackers of the type that exist
today leave the ROI. `WorkTrackerTypes` is already synced to the roles that open the ROI tab.

### 4.2 Database

One migration, `supabase/migrations/20261211120000_repair_work_tracker_maintainer.sql`.

**Three helpers**, `SECURITY DEFINER`, `STABLE`, `set search_path = public`, executable by
`authenticated` only. A policy cannot read `WorkTrackerTypes` itself: a maintainer has no
`SELECT` on it. The same goes for the owners of an address: a subquery inside a policy runs with the
maintainer's rights, and he cannot read `Venues`, `Companies` or `SalesOffices`, so a check written
inline saw no rows there and let the edit through.

```sql
public.is_repair_work_tracker_type(p_type uuid) returns boolean
  -- true when WorkTrackerTypes.id = p_type and code = 'repair_maintenance'
public.is_repair_work_tracker(p_tracker uuid) returns boolean
  -- true when the tracker exists and its type is that type
public.is_address_shared_with_other_records(p_address uuid) returns boolean
  -- true when an event, a venue, a company (billing or shipping), a driver, a sales office, a
  -- storage location or a work tracker of another type uses the address
```

**`WorkTrackers`**, three new permissive policies beside the existing ones (they are OR-ed, so the
admin, account manager, driver and select rules do not change). `worktrackers_select` already
lists the maintainer.

```sql
worktrackers_maintainer_insert  -- WITH CHECK: maintainer and is_repair_work_tracker_type(work_tracker_type_uuid)
worktrackers_maintainer_update  -- USING and WITH CHECK: the same
worktrackers_maintainer_delete  -- USING: the same
```

`USING` on update and delete means a maintainer cannot touch a Trip or a Site Visit; `WITH CHECK`
on update means a maintainer cannot turn a tracker into another type, or another type into this
one. No rule on the status, the creator, the bleacher or the driver (D4, D8, D14, D16).

**`WorkTrackerLineItems`**, four new permissive policies (select, insert, update, delete), each
`maintainer` and `is_repair_work_tracker(work_tracker_uuid)`. The window saves its line items by
deleting all of a tracker's rows and inserting them again (`syncWorkTrackerLineItems`), so all four
are needed.

**`DriverPayRanges`**: `driver_pay_ranges_select` gets `maintainer` (select only). The window reads
the tiers with the Supabase client (`fetchDriverPaymentData`), so this is the RLS side of D9; no
sync is needed. `Drivers` already lists the maintainer.

**`Addresses`**: `maintainer_addresses_update` also admits an address that a work tracker of the
type points at, through `pickup_address_uuid` or `dropoff_address_uuid`. Without it, changing the
address of a saved tracker is refused, and PowerSync drops the change silently. An address shared
with an event, a venue or another tracker is copied, not edited (`fetchSharedAddressUuids`), so a
customer's address is still never changed. The database holds this too, because a maintainer can
point a tracker at any address id: the new branch also requires
`not is_address_shared_with_other_records(id)`. Delete is not touched. `alter policy` replaces the whole
`using`, so the rewritten policy keeps both branches that were already there, a repair's address and
a vendor's address; dropping the vendor one would stop a maintainer saving a vendor's address on the
Vendors page.

**The two group triggers.** `assign_worktracker_to_group` and `validate_worktracker_group` are
recreated with the same bodies and `security definer` plus `set search_path = public`, the pattern
of `20260603130000_scorecard_triggers_security_definer.sql`. Their behaviour for an administrator,
an account manager and a driver does not change; they only stop depending on the caller's right to
read and insert `WorkTrackerGroups`.

**`Notifications`** (D21): two new permissive policies, `notifications_maintainer_insert` and
`notifications_maintainer_select`, each with the same condition: the caller is a maintainer and
`Notifications.user_id` is the `user_uuid` of a `Drivers` row. No update and no delete. The select
policy is needed by the upsert PowerSync uploads. The push trigger on the table is already
`SECURITY DEFINER`.

**Not touched:** `WorkTrackerTypes` (no select for a maintainer; the sync does not use RLS),
`Contacts`, `Companies`, `Alerts`, `UserAlerts`, `WorkTrackerGroups` policies, the `Drivers`
policies.

### 4.3 PowerSync

- **Client schema:** `WorkTrackerLineItems`, `WorkTrackerTypes`, `WorkTrackers`, `Drivers` and
  `DriverPayRanges` are all in `AppSchema.ts` already. No change.
- **Sync rules** (`br_powersync/config/sync_rules.yaml`, the web stream, a separate repository),
  two queries for a maintainer, with the same `Maintainers` join and `WHERE` tail as the
  neighbouring maintainer queries:
  - `WorkTrackerTypes`, the whole table (3 live rows).
  - `WorkTrackerLineItems`, the whole table, in the shared bucket (D20). Not narrowed to one type:
    a join to `WorkTrackers` correlates the query with the row it returns and makes a bucket per
    tracker (compiled and counted 2026-12-09). The RLS of section 4.2 is what keeps a maintainer to
    the lines of Repair / Maintenance trackers.
- **Not synced:** `Contacts`, `Companies` (D19), `DriverPayRanges`, `Alerts`.
- **Driver app:** its sync rules and schema do not change.

### 4.4 Who may do what (pure functions)

`userAccess/logic/canEditWorkTracker.ts` gets two functions and `canEditWorkTracker` and
`canReleaseWorkTracker` do not change:

```ts
export function canMaintainerEditWorkTracker(p: {
  isMaintainer: boolean;
  isNew: boolean;
  isRepairType: boolean; // the tracker's type code is 'repair_maintenance'
}): boolean; // isMaintainer && (isNew || isRepairType)

export function canMaintainerReleaseWorkTracker(p: {
  isMaintainer: boolean;
  isRepairType: boolean;
}): boolean; // isMaintainer && isRepairType
```

A user holding several roles gets the union: in the window,
`canEdit = (today's expression) || canMaintainerEditWorkTracker(...)` and
`canRelease = (today's expression) || canMaintainerReleaseWorkTracker(...)`. The database is the
real gate; these decide what is shown.

`workTrackers/util/workTrackerTypeDisplay.ts`:

```ts
/** 'repair_maintenance' for a user who has the maintainer role and neither admin nor account manager; else null. */
export function lockedWorkTrackerTypeCode(p: {
  isAdmin: boolean;
  isAccountManager: boolean;
  isMaintainer: boolean;
}): WorkTrackerTypeCode | null;

/** getSelectableWorkTrackerTypes gets a third optional argument `lockedCode`: with it the list holds that type only. */

/** False only for 'repair_maintenance' (D11). */
export function showsBleacherSwap(code: string | null | undefined): boolean;
```

`resolveDriverScope` gets `isMaintainer?: boolean` (default false): a maintainer is `{ kind: "all" }`
(D14). The call in `useDrivers.db.ts` passes it from `usePermissionsStore`; `useDriversForWeek`
is unchanged.

### 4.5 The Work Tracker window (D7, D9, D11, D13, D18, D19)

`WorkTrackerModal.tsx`, behind the role and the type of the open tracker. Admin and account
manager see every change in this section that is not marked "maintainer".

- **Type fixed (maintainer).** With `lockedWorkTrackerTypeCode` set, a new tracker takes the
  Repair / Maintenance type (the default-type effect, today Trip), and the Type select lists that
  type only and is disabled. A new optional prop `initialTypeCode?: "repair_maintenance"` makes
  the same default for any role (the repair window, 4.6); an administrator or an account manager
  can still change it. Until `WorkTrackerTypes` has synced, Save is disabled with the message
  "Work tracker types are still loading."
- **Swap hidden.** `BleacherSwapPanel` is not drawn when `showsBleacherSwap(code)` is false. When
  the type of a tracker becomes Repair / Maintenance, the draft's `actual_bleacher_uuid` and
  `bleacher_change_reason` are set to null, so a hidden value cannot survive.
- **Setup / Teardown Required stay** (D5), as today.
- **Rates block (maintainer).** In the Line Items tab, above the table, when the type is Repair /
  Maintenance, a driver is chosen and the user is a maintainer: a read-only block "Driver rates"
  with the flat rate per unit (`pay_rate_cents` per `pay_per_unit`, in `pay_currency`), the tiers
  (`from` to `to` at a rate; the top tier is open-ended), the deadhead rate, the setup amount and
  the teardown amount. Not shown: the driver's tax. A value that is not set shows "Not set". Data:
  `driverPaymentData` (already read by the window) and the chosen driver's `setup_cents` and
  `teardown_cents` (already in `useDrivers`). If the read fails the block shows "Rates are not
  available." and the tab still works.
- **POC hidden (maintainer).** For a maintainer who is neither administrator nor account manager,
  on a tracker of the type Repair / Maintenance, the POC label, the contact picker and its
  "Populate from next event contact" button are not drawn; `dropoff_poc` and
  `dropoff_poc_contact_uuid` are neither read nor changed.
- **Required fields.** A save needs a bleacher and a date: with either empty the window shows
  "Choose a bleacher and a date." and does not save. Every existing way of opening the window
  already has both, so nothing changes for them.
- **Read-only for another type (D12).** A maintainer who opens a Trip or a Site Visit gets the
  window as `canEdit = false` makes it today: the "read-only access" banner, every field disabled.
  The Line Items tab is empty there, because those lines are not synced to a maintainer.

```ts
// workTrackers/util/describeDriverRates.ts
export type DriverRatesView = {
  currency: "USD" | "CAD";
  unit: "KM" | "MI" | "HR";
  flatRateCents: number;
  bands: { minValue: number; maxValue: number | null; rateCents: number }[];
  deadheadCents: number;
  setupCents: number | null;
  teardownCents: number | null;
};

export function toDriverRatesView(
  payment: DriverPaymentData,
  driver: { setup_cents: number | null; teardown_cents: number | null },
): DriverRatesView;
```

`buildWorkTrackerDraft` takes `bleacherUuid: string | null` and `date: string | null` (a draft with
neither, for D13); the Dashboard callers still pass both.

### 4.6 The entry points (D1, D12, D13)

- **Dashboard cell.** In `CellEditor.tsx` the Work Tracker (truck) button shows for an
  administrator, an account manager and a maintainer. `checkWorkTrackerOpenAccess` does not
  change (it already lets a user who is not an account manager through). A cell with a tracker
  opens it (editable when 4.4 says so, read-only otherwise); an empty cell opens a new one with
  the bleacher and the day of the cell, the type fixed by 4.5.
- **Repair window.** In the footer of a live repair, in view mode, a Work Tracker button (truck
  icon) for the users who manage repairs (`canManageDamageAndMaintenance`: administrator and
  maintainer). It opens the Work Tracker window with an empty draft and
  `initialTypeCode="repair_maintenance"` (D13). `RepairWindowsHost` owns the window's state and
  mounts its own `WorkTrackerModal`; the layer of the repair window (z 1150) is below the Work
  Tracker window (z 2000). After a save the Work Tracker window closes and the repair window stays
  open. The two records are not linked (D2). A repair window is a modal Radix dialog, so the Work
  Tracker window is mounted inside `WorkTrackerLayer`, a Radix dialog of its own that makes it the
  top layer: a plain element beside the repair window lost its first click to the dialog's overlay,
  and the dialog's scroll lock cancelled the wheel over the lists the window portals to `body`
  (Bleacher, Driver, the type of a line).
- **Service window (D22).** In the footer of a live service of a live repair, in view mode, the same
  Work Tracker button, before Edit, for the same users. It opens the Work Tracker window with a
  draft that has the service's bleacher (`serviceWorkTrackerDraft`, pure, in
  `repairs/utils/serviceWorkTrackerDraft.ts`) and no date, and `initialTypeCode="repair_maintenance"`.
  The host (`RepairWindowsHost`) gives it through `ServiceEditing.onCreateWorkTracker` and opens the
  window in the same layer as for a repair. The service windows of a repair's draft in Edit mode do
  not get it: nothing is stored there yet. A service with no bleacher opens an empty draft.
- **Not changed:** dragging a tracker on the grid (`moveWorkTracker`) stays administrator and
  account manager.

### 4.7 Alerts (D17)

`saveWorkTracker`, `moveWorkTracker` and `deleteWorkTracker` (`dashboard/db/client/db.ts`) skip
`scheduleTriage` and `triage` when `canWriteAlerts` is false. New pure function in
`alerts/util/canWriteAlerts.ts`: `canWriteAlerts({ isAdmin, isAccountManager })` is
`isAdmin || isAccountManager`; it reads the roles from `usePermissionsStore`. A user who is a
maintainer and also an account manager keeps today's behaviour. The Alerts menu in the window
header shows nothing for a maintainer (`Alerts` is not synced to them).

### 4.8 Permissions page and data dictionary (same commit)

`userAccess/permissionPageData.ts`:

- **Work Trackers** row, maintainer: `read` becomes `custom`: "Creates and manages work trackers
  of the type Repair / Maintenance, from a repair's window, from a service's window and from a
  Dashboard cell, and can change, delete, release and cancel any of them, whoever made it. Types the amount in the Line
  Items tab and sees the driver's rates there. Can choose any driver. Reads the other types in
  the same window, read-only. Has no Work Trackers page and no contact (POC) field."
- **Dashboard Cells** row, maintainer: the sentence "...but not events, work trackers or
  sub-rentals" becomes "...and a Repair / Maintenance work tracker with the truck icon, but not
  events or sub-rentals".
- **Repairs & Maintenance** row, maintainer and administrator: add "The window of a repair has a
  Work Tracker button that opens a new Repair / Maintenance work tracker. The window of a service
  has the same button, with that service's bleacher already chosen."
- **ROI** row (the description and the notes of the roles that open it): "costs are the bleacher's
  completed work trackers, its repairs and GPS" becomes "costs are the bleacher's completed work
  trackers, except those of the type Repair / Maintenance (their pay is already inside the repair),
  its repairs and GPS".
- `ROLE_DESCRIPTIONS.maintainer`: "Can read the events and work trackers the Dashboard shows but
  cannot change them" becomes "Reads the events the Dashboard shows, and creates and manages
  Repair / Maintenance work trackers".
- **Edit Team Members** row, maintainer: stays `none`; the note adds that a maintainer sees a
  driver's rates inside a Repair / Maintenance work tracker only, and the Team page stays closed.

`analyticsMcp/dataDictionary.ts`: in the topic "Bleacher ROI (Accountant ROI tab)", cost (1) says
that WorkTrackers of the type code `repair_maintenance` are not counted, because their pay is
already inside the repair; the `source` list keeps `trackerCosts.ts` and adds
`useRoiCostData.ts`. The note of `WorkTrackers.work_tracker_type_uuid` says the same in one
sentence. Update `dataDictionary.columns.test.ts` only if a column changed (none does).

### 4.9 Consequences of the decisions (no question was needed)

- ⌘/Ctrl+click on an empty cell opens the same new-tracker window for a maintainer (the shortcut
  is not gated by role), with the type fixed and the address and POC locators run as for
  everyone. The POC part is hidden for the maintainer.
- A maintainer who is also an administrator has the administrator's rules; one who is also an
  account manager gets the union (4.4).
- The five completed Repair / Maintenance trackers that exist today leave the ROI (4.1).
- Clearing `actual_bleacher_uuid` and `bleacher_change_reason` when the type becomes Repair /
  Maintenance, and the required bleacher and date, are there so that the hidden swap and the empty
  repair-window form cannot leave a half-filled row (4.5).
- The Bill of Lading button stays as it is; it reads local tables a maintainer has.
- Nothing in the driver app changes; a maintainer-made tracker reaches the driver the way any
  released tracker does, including the notification written by the save.

## 5. Scenarios (Playwright)

Written as `*.maintainer.spec.ts` (runs only with `E2E_MAINTAINER_EMAIL`) and `*.admin.spec.ts`;
not run locally unless the user says so.

1. A maintainer opens a repair and presses Work Tracker: the window opens empty, the type shows
   Repair / Maintenance and cannot be changed, there are no Pickup column, no swap panel and no POC
   field; Setup Required and Teardown Required are there.
2. The maintainer picks a bleacher, a date and a driver (a driver of another zone is in the list),
   opens Line Items: the Driver rates block shows; adds a line; chooses Released and saves: the
   tracker appears in the Work Trackers pages of an administrator, in the driver's week.
3. A maintainer clicks an empty Dashboard cell and the truck button: the same window, with the
   bleacher and the day of the cell. ⌘/Ctrl+click does the same.
4. A maintainer clicks a cell holding a Repair / Maintenance tracker made by an administrator:
   the window is editable; they change the amount and save; they delete it.
5. A maintainer opens a Trip in a cell: the read-only banner, every field disabled, no Save.
6. An administrator opens a Repair / Maintenance tracker: no swap panel, the POC field is there,
   no Driver rates block; switching the type to Trip brings the Pickup column back.
7. A maintainer opens a service of a repair and presses Work Tracker: the window opens with the
   service's bleacher already chosen in the Bleacher field and no date; they pick a date and a
   driver, add a line and save.
8. After a Repair / Maintenance tracker is completed, the ROI tab of its bleacher does not list it
   among the work trackers of the Costs breakdown, and the bleacher's costs are unchanged.

## 6. Edge cases and errors

- **Offline.** The window is local-first: a save while offline queues. The Driver rates block
  needs the Supabase read of the tiers; offline it shows "Rates are not available." and the Line
  Items tab works without it.
- **A refused write.** PowerSync drops a refused upload (42501) and the web connector shows a
  toast. The deploy order (section 8) exists so a maintainer is never shown a button the database
  refuses.
- **Clerk errors.** A failed token on the tiers read gives the "Rates are not available" state;
  a failed save keeps its existing error toast.
- **Types not synced yet.** Save is disabled with a message (4.5).
- **A driver with no rates.** "Not set" per value; the amount is typed by hand anyway.
- **An inactive maintainer** (`Maintainers.is_active = false`) has no role, so no policy admits
  them.
- **A paid week.** Not locked (D15); the accountant updates the QuickBooks bill by hand.
- **A maintainer changes a tracker's type** from the window: impossible (the Type select is
  locked). By the API: refused by `WITH CHECK`.

## 7. Tests (TDD: red first)

**SQL** (`supabase/tests/repair_work_tracker_maintainer.test.sql`, run through docker `psql` in a
rolled-back transaction, as the other role tests):

- T1, red first: a maintainer inserts a tracker of the type with a driver and a date, before the
  trigger functions are changed: refused. After: accepted, and the week's `WorkTrackerGroups` row
  exists.
- T2 a maintainer inserts a Trip: refused. T3 updates a tracker of the type: accepted; sets its
  type to Trip: refused; updates a Trip: no row. T4 deletes a tracker of the type: accepted; a
  Trip: no row. T5 line items: all four operations on a tracker of the type are accepted, and on
  a Trip's are refused or empty. T6 `DriverPayRanges`: a maintainer reads, cannot write. T7
  `Addresses`: a maintainer updates an address of a tracker of the type, of a repair and of a
  vendor, not one of a Trip or an event; and a tracker linked to an address of an event, a venue, a
  company (billing and shipping), a sales office, a driver, a storage location or a Trip does not
  make that address editable. T8 other roles are unchanged: a viewer insert refused, an account manager and a driver
  keep what they had. T9 a maintainer with `is_active = false` is refused everywhere. T10 `Notifications` (D21): a
  maintainer writes a notification to a driver, not to a user who is not one, reads the ones
  addressed to drivers and no other, and changes and deletes none; a viewer is still refused, an
  account manager still writes. T11 the writes of a save in the form PowerSync uploads them, an
  upsert of a new row (`INSERT ... ON CONFLICT DO UPDATE`): a tracker of the type, a line, an
  address and a notification are accepted, a Trip and a notification to a non-driver are refused.
- Mutation checks: dropping `WITH CHECK` on the update policy makes T3 fail; removing the address
  guard, dropping a table from the address helper, or making it not `SECURITY DEFINER` makes T7
  fail; opening the
  `Notifications` policies to any recipient, or letting a maintainer update them, makes T10 fail.

**Vitest:** `canMaintainerEditWorkTracker`, `canMaintainerReleaseWorkTracker`,
`lockedWorkTrackerTypeCode`, `getSelectableWorkTrackerTypes` with a locked code, `showsBleacherSwap`,
`resolveDriverScope` with a maintainer, `canWriteAlerts`, `toDriverRatesView`, the compiled SQL of
`buildRoiTrackersQuery` (extend the existing test of it) and `trackerCosts` through the hook with a
repair tracker in the data. Component tests: the window for a maintainer (type locked, no POC, no
swap, rates block, Save needs bleacher and date), for an administrator on the type (no swap, POC
there, no rates block), for a maintainer on a Trip (read-only); `CellEditor` shows the truck
button to a maintainer; `RepairWindow` footer shows Work Tracker to an administrator and a
maintainer, not to an account manager or a viewer; `ServiceWindowFooter` draws Work Tracker before
Edit in view mode only, when the host gives it (D22); `serviceWorkTrackerDraft` puts the service's
bleacher in the draft, no date, an empty one for a service with no bleacher; the save of a maintainer does not call the
triage. `permissionPageData.test.ts` and `accessConfig.test.ts` stay green.

## 8. Deploy order and notes

1. `br_powersync` sync rules (4.3), then the migration (4.2), then the app. A maintainer's write
   before the migration is dropped silently.
2. One migration file for the feature: while it is only in local commits, edit it in place and
   say that a local database that already applied the old text needs `npx supabase db reset`.
3. Run `npm run gtl` only when the local database is in step with the repo's migrations (it
   overwrites `database.types.ts`); this migration adds functions and policies only, so the
   generated types should not change.
4. The Definition of Done of CLAUDE.md applies: `npm run tc`, `npm run test`, the Prettier check of
   the touched files; E2E only if the user asks.
