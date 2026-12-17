# Accountant ROI 03: what a bleacher costs

Status: **WRITTEN 2026-12-01, awaiting "Approved".** 0 open decisions; D6 to D12 are the user's
answers. Build order: **03 of 05**. Needs: nothing (the data an accountant's device holds comes
from spec 01). Needed by: spec 04. Plan: [accountant-roi-plan.md](accountant-roi-plan.md).
Branch: `q4-sprint-4-finance`.
Scope: pure functions and one hook that turn completed work trackers, repairs and the GPS rule
into **costs per bleacher, each with a day and a currency**, plus the list of live bleachers.
The local table `DriverPayRanges` is added to `AppSchema.ts`. Nothing is shown to a user.

Amended by [maintenance-credit-card-fee.md](maintenance-credit-card-fee.md): the cost of a service has a
fifth amount, the credit card fee.

## 0. The feature in brief (the plan's context, shortened)

**The request (user, 2026-12-01, translated).** A new last tab on the Accountant page, ROI: a list
of bleachers with their ROI and margin for a date range. Cost rules of the request: only
`WorkTrackers` with the status `completed` count; a contractor (a driver with a `vendor_uuid`)
always has an amount on the tracker; an employee has none yet because `pay_rate_cents` is empty
for them, and when a work tracker has no amount, the mileage must be calculated and the driver's
`pay_rate_cents` used; maintenance events, that is Repairs, count. Not counted: the line item
"logistic", the cost of certifications, inspections and other services, the line item "custom
service". GPS is counted at $10 a month, $120 a year, hard-coded. The whole request, the formula
and all 25 decisions are in the plan (§0).

**How we work.** Every spec runs in its own chat. Each spec exists twice: English in the
repository, and a full Ukrainian copy as an artifact that is not committed. The user takes every
decision; a question is asked, never guessed. A spec has no "readings to confirm". Code starts
only after the user writes "Approved" for this spec.

**Decisions this spec carries out.**

- **D6, the day of a work tracker.** Its `date`, the date of the trip.
- **D7, the bleacher of a work tracker.** The one the driver confirmed (`actual_bleacher_uuid`),
  else the planned one (`bleacher_uuid`).
- **D8, a work tracker with no amount.** When `pay_cents` is empty or 0, the amount is worked out
  (D9), for every driver, contractor or employee. A tracker with an amount above 0 is taken as it
  is.
- **D9, how the amount is worked out.** As the work tracker form does it (`calculateDriverPay`): the
  size of the trip in the driver's own unit (KM is `distance_meters` / 1,000, MI is
  `distance_meters` / 1,609.34, HR is `drive_minutes` / 60); the rate is the band of
  `DriverPayRanges` that holds the size (minimum inclusive, maximum exclusive, one rate for the
  whole trip), else `pay_rate_cents`. Only the loaded haul: no deadhead, no drive home, no setup,
  no teardown.
- **D10, a trip that cannot be worked out.** No distance or no minutes, or the rate is 0: the cost
  is 0, silently, with no mark on the tab.
- **D11, repairs.** Every repair that is not deleted counts, whatever its status. The cost of a
  bleacher is the sum of its non-deleted services (lines) in the repair: labor + parts + tax +
  freight, in the currency of the repair, on the repair's `event_start`.
- **D12, GPS.** $120 / 365 for each day, in USD, only for bleachers with a `linxup_device_id`. The
  days run from the later of the first day of the range and the day the bleacher was created
  (`created_at`, as a Toronto day) to the earlier of the last day of the range and today, both
  ends included; no days, no cost.
- **D13 (of the plan, used here).** Deleted bleachers are not shown and their revenue and costs
  are not counted anywhere. 163 of the 1,888 completed work trackers are on deleted bleachers
  today, so their pay counts nowhere.

**What the code and the data already have (researched 2026-12-01).**

- `calculateDriverPay` in `workTrackers/util.ts` is the form's function. It takes a
  `DriverPaymentData` (`payRateCents`, `payPerUnit`, `payRanges`, and fields this spec leaves at
  their neutral values) and a `DistanceData` (`distanceMeters`, `durationSeconds`) and returns the
  amount in dollars, or `null` when the size is unknown or the amount is not above 0.
  `toDriverPayRangeDrafts` in `manageTeam/logic/driverPayRanges.ts` turns the rows of
  `DriverPayRanges` (rate in dollars) into the drafts it needs (`rateCents`, rounded).
- **`DriverPayRanges` is not in `AppSchema.ts`.** The web sync rules already send it to admin,
  viewer and account manager (spec 01 adds the accountant), but no client schema has the table, so
  the rows are dropped. The work tracker form reads the bands straight from Supabase
  (`fetchDriverPaymentData`). ROI needs every driver's bands at once, so this spec adds the table to
  the local schema (the "Adding a new table" checklist of `docs/POWERSYNC_ARCHITECTURE.md`; the
  Supabase table and `database.types.ts` already exist).
- `MaintenanceEvents.currency` is `not null default 'USD'`; `Drivers.pay_currency` and
  `pay_per_unit` are `not null`. `WorkTrackers.date` is a plain date; `distance_meters` and
  `drive_minutes` are the loaded haul.
- `torontoDay` in `accountantKpi/utils/collectionDays.ts` gives a Toronto day from a timestamp.
- Data (production, 2026-12-01, read only): 1,888 completed trackers, none without a driver, a
  bleacher or a date; 204 repairs, all with a start date and a currency; 129 live bleachers, 105
  with a non-empty `linxup_device_id`. Employees: 450 trackers without an amount (268 empty, 182 with
  0), and 446 of them cannot be worked out today because the driver's rate is 0 and there are no
  bands; 2 contractor trackers have no amount.

## 1. The calculation (R8 to R10 of the plan)

- **R8, work trackers.** `status = 'completed'`. The bleacher is `actual_bleacher_uuid`, else
  `bleacher_uuid` (D7); with neither, the tracker is skipped. The day is `date` as `YYYY-MM-DD`
  (D6); a tracker with no date is skipped. The currency is the driver's `pay_currency`. The amount
  in cents is `pay_cents` when it is above 0 (D8), otherwise the worked-out amount (below), which
  is 0 when it cannot be worked out (D10). A tracker with no driver in the list of drivers costs
  0 (its currency is unknown).
  - **Worked out.** Build the form's input from the driver: `payRateCents` is `pay_rate_cents`
    (empty counts as 0), `payPerUnit` is `pay_per_unit` (a value other than KM, MI or HR makes the
    amount 0), `payRanges` is `toDriverPayRangeDrafts` of the driver's rows. The distance data is
    `distanceMeters = distance_meters` and `durationSeconds = drive_minutes × 60`. The amount is
    `calculateDriverPay(...)` in dollars × 100, or 0 when it returns `null`. Exact, not rounded.
- **R9, repairs.** The non-deleted lines of non-deleted repairs. A line with no bleacher, or whose
  repair is not in the list (deleted), is skipped; a repair with no `event_start` is skipped. The
  cost of a line is `labor_cents + parts_cents + tax_cents + freight_cents` (an empty part is 0);
  the currency is the repair's; the day is its `event_start` (D11). A line gives one cost.
- **R10, GPS.** `gpsCents(bleacher, range, today)`: 0 unless `linxup_device_id` is not empty after
  trimming. Otherwise the number of days is worked out as in D12 and the cost is
  `12000 / 365 × days` cents, in USD. With no start (an All time range and no readable
  `created_at`) there are 0 days. `today` and the range are Toronto days.

## 2. Design

### 2.1 Contracts (locked)

```ts
// accountantRoi/utils/trackerCosts.ts
export type RoiTrackerRow = {
  id: string;
  date: string | null;
  pay_cents: number | null;
  bleacher_uuid: string | null;
  actual_bleacher_uuid: string | null;
  driver_uuid: string | null;
  distance_meters: number | null;
  drive_minutes: number | null;
};

export type RoiDriverRow = {
  id: string;
  pay_rate_cents: number | null;
  pay_currency: string | null;
  pay_per_unit: string | null;
};

/** A flat type: `expect<T>()` compares a query's result with the type exactly. */
export type RoiPayRangeRow = {
  id: string;
  driver_uuid: string | null;
  min_value: number | null;
  max_value: number | null;
  rate: number | null;
};

export type RoiCost = {
  bleacherId: string;
  day: string; // YYYY-MM-DD
  currency: Currency;
  cents: number; // fractional allowed; never negative
};

export function trackerCosts(
  trackers: readonly RoiTrackerRow[],
  drivers: readonly RoiDriverRow[],
  ranges: readonly RoiPayRangeRow[],
): RoiCost[];
```

```ts
// accountantRoi/utils/repairCosts.ts
export type RoiRepairRow = { id: string; event_start: string | null; currency: string | null };

export type RoiRepairLineRow = {
  maintenance_event_uuid: string | null;
  bleacher_uuid: string | null;
  labor_cents: number | null;
  parts_cents: number | null;
  tax_cents: number | null;
  freight_cents: number | null;
};

export function repairCosts(
  repairs: readonly RoiRepairRow[],
  lines: readonly RoiRepairLineRow[],
): RoiCost[];
```

```ts
// accountantRoi/utils/gpsCosts.ts
export const GPS_CENTS_PER_YEAR = 12_000;
export const GPS_DAYS_PER_YEAR = 365;

export type RoiBleacher = {
  id: string;
  bleacher_number: number | null;
  linxup_device_id: string | null;
  created_at: string | null;
};

/** `from` and `to` are Toronto days or null for no limit; the same shape as `AuditRange`. */
export type RoiRange = { from: string | null; to: string | null };

export function gpsDays(bleacher: RoiBleacher, range: RoiRange, today: string): number;
export function gpsCents(bleacher: RoiBleacher, range: RoiRange, today: string): number;
```

```ts
// accountantRoi/hooks/useRoiCostData.ts
export function useRoiCostData(): {
  /** Work tracker and repair costs; GPS depends on the range and comes from `gpsCents`. */
  costs: RoiCost[] | undefined; // undefined while loading or after an error
  /** Every live bleacher (D13). */
  bleachers: RoiBleacher[] | undefined;
  isLoading: boolean;
  error: Error | undefined;
};
```

`Currency` is the type of `quotesAndBookings/types/quoteTypes`; a driver or repair currency that is
not `USD` or `CAD` makes the cost skipped. `RoiRange` is the same shape as `AuditRange`; spec 04
passes an `AuditRange` as it is.

### 2.2 `AppSchema.ts`

```ts
const DriverPayRangesCols = {
  created_at: column.text,
  driver_uuid: column.text,
  min_value: column.integer,
  max_value: column.integer,
  rate: column.real, // numeric(10,2), dollars
} satisfies PowerSyncColsFor<"DriverPayRanges">;
const DriverPayRanges = new Table(DriverPayRangesCols, {
  indexes: { driver_uuid: ["driver_uuid"] },
});
```

and `DriverPayRanges` is added to the tables of the exported schema, next to `Drivers`. No
migration, no sync rule (the server already sends the rows, spec 01 adds the accountant). There is
no table registry to update in this repository. The rows of a table the client schema did not know
sit in PowerSync's untyped store, and the typed table picks them up; the implementer still checks
that a browser that synced before the change shows the rows after one reload, and if it does not,
says so in the report. A new table without an entry in `dataDictionary.ts` breaks `npm run tc`;
`DriverPayRanges` already has one.

### 2.3 Files

New (4 counted): `src/features/accountantRoi/utils/trackerCosts.ts`, `repairCosts.ts` and
`gpsCosts.ts` in the same folder, and `src/features/accountantRoi/hooks/useRoiCostData.ts`.
Changed, not counted: `src/lib/powersync/AppSchema.ts`.
Reused as they are: `calculateDriverPay`, `toDriverPayRangeDrafts`, `torontoDay`.

### 2.4 Data (PowerSync, one reactive query each, `expect<T>()` on all)

- **Trackers:** `id`, `date`, `pay_cents`, `bleacher_uuid`, `actual_bleacher_uuid`, `driver_uuid`,
  `distance_meters`, `drive_minutes` of `WorkTrackers` where `status = 'completed'` (R8).
- **Drivers:** `id`, `pay_rate_cents`, `pay_currency`, `pay_per_unit` of every `Drivers` row,
  inactive ones too (a finished driver's old trackers still cost money).
- **Pay bands:** `id`, `driver_uuid`, `min_value`, `max_value`, `rate` of `DriverPayRanges`.
- **Repairs:** `id`, `event_start`, `currency` of `MaintenanceEvents` where `deleted = 0`.
- **Repair services:** `maintenance_event_uuid`, `bleacher_uuid`, `labor_cents`, `parts_cents`,
  `tax_cents`, `freight_cents` of `MaintenanceLineItems` where `deleted = 0`.
- **Bleachers:** `id`, `bleacher_number`, `linxup_device_id`, `created_at` of `Bleachers` where
  `deleted = 0`.

Reads go through `db` and `useTypedQuery`, never `supabase.from(...)`. The costs do not depend on
the range, so a new range never runs them again.

## 3. Worked examples (computed with a tool on 2026-12-01; they are the first tests)

- **E7 (D9).** KM driver, `distance_meters` 160,000, `pay_rate_cents` 530: 84,800 cents. With a band
  from 100 up at rate 3.50 dollars: 56,000. MI driver, 160,000 m = 99.4196 miles at 400 cents:
  39,767.86. HR driver, `drive_minutes` 120 at 3,000 cents: 6,000. A trip of exactly the lower
  bound of a band uses that band; a trip of exactly the upper bound uses the next.
- **E8 (D8).** `pay_cents` 30,000: the cost is 30,000 whatever the rate and distance; `pay_cents`
  0 or empty: the cost is what E7 gives; with no distance (or no minutes for HR) or a rate of 0
  and no band: 0.
- **E9 (D11).** A service with labor 10,000, parts 8,000, tax 1,300 and freight 700 costs 20,000
  cents on the repair's `event_start`. A service with no bleacher, a deleted service and the
  service of a deleted repair give nothing.
- **E10 (D12, today 2026-12-01, a bleacher created on 2026-10-30 with a GPS tracker).** All time
  (no start): 33 days, 1,084.93 cents. This year (2026-01-01 to 2026-12-31): 33 days. November: 30
  days, 986.30. December: 1 day (today), 32.88. Next year: 0. A range that ends on 2026-10-29: 0.
  A range of one day, today: 1 day. A bleacher with no `linxup_device_id`, or one that is blank:
  0 days of cost, always.
- **E11 (D7).** A tracker with a confirmed bleacher different from the planned one costs the
  confirmed one; with `actual_bleacher_uuid` empty it costs the planned one.
- **E12 (D6).** A tracker's day is its `date`, not the day it was completed.
- **E13.** A Canadian driver's tracker is in CAD and a US driver's in USD; the currency is the
  driver's `pay_currency`, never the bleacher's or an event's.

## 4. Edge cases and errors

- **Contractors with no amount** (2 today) are worked out like employees (D8).
- **A tracker on a deleted bleacher** (163 today) is returned like the others; spec 04 leaves it
  out because the bleacher is not in the list (D13).
- **A band with an empty minimum or rate** is ignored by `resolveDriverPayRateCents` (it needs
  complete bands), as in the form.
- **`pay_rate_cents` is a small integer** in the database (up to 327.67 dollars per unit); nothing
  here depends on that.
- **Employees whose rates are not filled in yet** cost 0 per trip (D10): ROI is too high until the
  rates are entered, and nothing on the tab says so. This was the user's choice.
- **`created_at` of a bleacher** is a timestamp, read as a Toronto day with `torontoDay`; an
  unreadable one gives no start day, so a bounded range is used as it is and an All time range has
  0 GPS days.
- **A repair in CAD** is returned in CAD; the conversion is spec 04.
- **Sync and offline.** The numbers come from the local database. While anything loads the hook
  returns `isLoading`, never an empty result. For an accountant the repairs and the bands arrive
  only after spec 01 is deployed; until then the repair costs of an accountant's device are 0 and
  the bands are missing. The release order in spec 01 covers this.
- **Auth.** No new server route.

## 5. Tests (first, in this order)

`gpsCosts.test.ts` (E10 and every boundary: a start after the end, today before the creation day,
a blank id, a null `created_at`); `trackerCosts.test.ts` (E7, E8, E11, E12, E13, each skip: no
driver, no date, no bleacher, unknown unit, unknown currency; the band edges); `repairCosts.test.ts`
(E9 and each skip); `useRoiCostData.test.tsx` (the six queries run on SQLite: `status = 'completed'`,
`deleted`, the columns; loading and error states); a small test that the local schema has
`DriverPayRanges` with the five columns.

## 6. Not in this spec

The range filter, the conversion to USD, revenue, ROI and margin (spec 04), the list (spec 05),
the deadhead, setup and teardown pay, the driver's tax, a mark on trips that could not be worked
out (the user chose none), the costs that nobody records (certifications, inspections).

## 7. Definition of done

`npm run tc`, `npx vitest run` (the full run), Prettier on the touched files only. Playwright:
**SKIPPED**, there is no screen. No browser check: nothing is shown.
