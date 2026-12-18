# Accountant Audit 06: weeks under each driver, Trips Subtotal and Paid

Status: **IMPLEMENTED 2026-12-18, uncommitted** (APPROVED 2026-12-18; 0 open decisions: D1-D14
below were taken by the user, D3 with the accountant's own answer; e2e written, not run;
what differs from the text below is in §10). One spec, one logic, one commit.
Branch: `q4-sprint6-backlog`.
Builds on: [03](accountant-audit-03-tracker-data.md) (tracker queries),
[04](accountant-audit-04-table.md) (the trackers table),
[05](accountant-audit-05-drivers-table.md) (the drivers table, range, search, sort).
Those files are not edited. §0 lists what this spec replaces in them.
Design (mock-up, private artifact, Ukrainian chat only):
https://claude.ai/artifact/JFcKuSFQv8uzHbC7qwMYWd

## 0. The feature in brief

**The request.** Feedback from the accountant, who used the Audit tab for the first time:

> I was using the audit feature for the first time and I am struggling. Is there any way to
> have it so that under each driver it lists the work tracker date, subtotal and total,
> then you can click on it to open the work tracker details? When comparing to QBO, this
> audit tool doesn't have any amounts and I don't know how to cross reference this to my
> books?

**What the user asked for (2026-12-18).**

- Under each driver, a list of that driver's work trackers: the date, the subtotal and the
  total. A click opens the work tracker. The user's answer to the window question: no
  window, a redirect to `/work-trackers/{date}/{id}` (D10).
- The Pay column of the drivers table is split in two: the sum of the trips and the part
  that is paid (D1, D6). Each listed work tracker shows Paid or Not paid (D9).
- Nothing is changed in code until this spec is approved.

**What "work tracker" means here.** For the accountant a work tracker is one driver's pay
for one Monday-Sunday week: one `WorkTrackerGroups` row, the thing that becomes one bill
in QuickBooks. The app's own word for a single trip is also "work tracker"; in this spec a
trip is a trip, and a work tracker (the list under the driver) is a week.

**What this spec changes in 03, 04 and 05.**

- **05:** the Pay column is gone (Trips Subtotal and Paid replace it); every figure of a
  driver row is counted over whole weeks (D3, D4); a row can be expanded (D7); the opening
  sort is Trips Subtotal (D13); the CSV follows the table (D12). Decisions D1, D2, D15 and
  D22 of 05 are replaced as §1 says.
- **03 and 04:** the driver page lists the trackers of the same whole weeks, not the
  trackers dated inside the range (D11). The nine columns, the pager and the pills stay.

## 1. Decisions taken by the user

**D1: the columns.** Driver, Distance, Drive Time, Trips, Trips Subtotal, Paid. The Pay
column is removed. The user's name for the first new column: Trips Subtotal ("Trips Total"
in the first mock-up, renamed 2026-12-18 so the two tables read the same).

**D2: a week is a pay group.** A week is one `WorkTrackerGroups` row (driver, Monday to
Sunday). Its trips are the trackers whose `worktracker_group_uuid` is that group, every
status counted (the user's answer: all statuses, as every pay screen and the QuickBooks
bill do, so draft and cancelled trackers that carry `pay_cents` are included).

**D3: whole weeks.** The accountant chose "whole weeks": a week that the dates cut in half
is shown in full, so its amount always matches the bill. A week is listed when at least
one of its seven days is inside the range (the user's answer). Both ends of the range are
included. An empty end means no limit. A week with no trips is not listed.

**D4: the driver row counts whole weeks too.** Distance, Drive Time, Trips, Trips
Subtotal and Paid are all sums over the weeks listed under the driver, so a row always
equals its list. A driver with no listed week has no row.

**D5: Subtotal, Tax, Total.** The three are not stored; they are worked out.

- **Subtotal:** the sum of `pay_cents` of the week's trips, before tax, in the driver's own
  currency (`Drivers.pay_currency`, empty counts as USD).
- **Tax:** `round(subtotal cents x Drivers.tax_dec / 100)`, per week. It is the driver's
  rate as it is now, not as it was when the bill was made. A null rate counts as 0.
- **Total:** Subtotal plus Tax. The same rule as the Work Tracker Group window.

**D6: Trips Subtotal and Paid on the driver row.** Trips Subtotal is the sum of the
Subtotals of the listed weeks. Paid is the sum of the Subtotals of the listed weeks whose
group has `is_paid` true (before tax, the user's answer 2026-12-18). Both carry the
driver's currency, as Pay did. The header caption under each column is the total of the
rows listed, one amount per currency, in whole dollars, as the Pay caption was.

**D7: expanding a driver.** A click anywhere on a driver row expands it; a second click
closes it. A chevron on the left of the name shows the state. The driver's name is plain
text, not a link (amended 2026-12-18, §10). Any number of drivers can be open at once. The open drivers are
not remembered: a reload or a return from the driver page shows them all closed.

**D8: the list of weeks.** Under an open driver, newest week first, with the columns:
Work tracker (the week, for example `Dec 07 - Dec 13, 2026`), Bill #, Trips, Subtotal,
Total, Payment status. Under the last week a total line: the number of weeks, the Trips,
the Subtotal, the Total, and `Paid` with the paid Subtotal. The currency is in the column
heads, not in every cell.

**D9: Paid or Not paid.** The Payment status of a week is the existing pill
(`AuditPaymentPill`): Paid when the group's `is_paid` is true, Not paid otherwise. A week
always has its group, so the dash never appears here.

**D10: the link.** The week is a link to `/work-trackers/{week start}/{user id}`, the page
`src/app/work-trackers/(weeks)/[startDate]/[userUuid]/page.tsx`: `{week start}` is the
Monday as `YYYY-MM-DD`, `{user id}` is `Drivers.user_uuid`. It opens in a new tab (the
user's answer: not in the same tab). A click anywhere on the week's line opens it, not only
on the date (amended 2026-12-18, the user's request); the date stays a real link, so a click
on it opens the page once. There is no window and no new page. The accountant is
allowed on that page (the user's answer).

**D11: the driver page lists whole weeks too.** The trips table of the driver page lists
every trip of the weeks that D3 lists for that driver, so its pager total equals the Trips
figure of the row. The Back link, the details block, the range controls and the pager are
unchanged.

**D12: CSV.** The drivers file has the same columns as the table (Trips Subtotal and Paid
in place of Pay), figures over whole weeks. The weeks under a driver are not in the file.
The driver page's file lists the trips of D11.

**D13: sorting.** Every column sorts both ways, as in 05. The sort keys are `driver`,
`distance`, `time`, `trips`, `subtotal`, `paid`. The table opens on Trips Subtotal,
largest first; Paid's first click is largest first. Amounts sort as plain numbers,
whatever the currency, as 05 did. In the URL `asort=pay` no longer exists: an unknown
value reads as the opening sort.

**D14: permissions.** Who can do what does not change. The text of the "Driver Audit"
row and of the Accountant blurb in `permissionPageData.ts` does (§6).

## 2. Design

### 2.1 Facts checked 2026-12-18 (production, read only)

- Trackers dated from 2026-01-01: **2120**. With a group: **2117**. Without: **3**, all
  three with no driver (`driver_uuid` is null), so none could belong to any driver's week.
- Trackers whose date is outside their group's week: **0**. A group and the date agree.
- With `pay_cents` above 0: draft **18**, cancelled, declined or abandoned **1**.
- `Drivers.tax_dec` is filled for all **99** drivers. Rate above 0: **28** (CAD active 21,
  CAD inactive 6, USD active 1, USD inactive 0). Rate 0: **71**. Of those, 24 are active
  CAD drivers, for whom Total equals Subtotal; whether 0 means "no tax" is for the
  accountant to check, not for this spec.

### 2.2 Types and contracts (locked)

One row of the weeks query is one pay group with its sums:

```ts
export type AuditWeekResultRow = {
  group_id: string;
  driver_uuid: string;
  user_uuid: string | null;
  first_name: string | null;
  last_name: string | null;
  pay_currency: string | null;
  tax_dec: number | null;
  week_start: string; // YYYY-MM-DD
  week_end: string; // YYYY-MM-DD
  is_paid: number | null; // 0 / 1 in the local table
  subtotal_cents: number | null;
  distance_meters: number | null;
  drive_minutes: number | null;
  trip_count: number;
};

export type AuditWeek = {
  groupId: string;
  weekStart: string;
  weekEnd: string;
  billNumber: string; // "12/07-12/13"
  tripCount: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  isPaid: boolean;
  workTrackersHref: string; // /work-trackers/2026-12-07/<user id>
};

export type AuditDriverRow = {
  driverUuid: string;
  firstName: string | null;
  lastName: string | null;
  payCurrency: PayCurrency;
  distanceMeters: number;
  driveMinutes: number;
  tripCount: number;
  subtotalCents: number; // Trips Subtotal
  paidCents: number; // Paid
  weeks: AuditWeek[]; // newest first
};

export type AuditSortKey = "driver" | "distance" | "time" | "trips" | "subtotal" | "paid";
```

`AuditDriverRow` replaces `payCents` with `subtotalCents` and `paidCents`, and gains
`weeks`. A pure function `auditWeekAmounts(subtotalCents, taxDec)` returns the tax and the
total by the rule of D5; a test pins that it agrees with `calculateFinancialTotals` in
`src/features/workTrackers/util.ts`.

### 2.3 The queries

- **Weeks (replaces the totals query).** One reactive local query, `WorkTrackerGroups`
  joined to `Drivers` and `Users` and, inner, to `WorkTrackers` on
  `worktracker_group_uuid`, grouped by group. The range test is on the group:
  `week_end >= from` and `week_start <= to`, each only when that end is set. The rows are
  folded in TypeScript into `AuditDriverRow` and its `weeks`; sorting and the search stay
  in TypeScript as in 05. One hook, `useAuditWeeks(range)`.
- **Driver page.** The trips query and its count take the driver's trips where
  `worktracker_group_uuid` is in the groups of that driver whose week passes the same
  range test. The "no date, never listed" rule of 05 (D15) is dropped: a trip is listed
  by its group, not by its own date. The order (newest date first) and the paging stay.
- **Export of the driver page** reads the same query without the page.
- Aggregates use the callback form (the `db` proxy strips `db.fn`).

### 2.4 The screens

- **Table:** as in the mock-up. The expanded driver's weeks sit in a panel under its row
  (D7, D8). The week is a real link (`target="_blank"`, `rel="noopener noreferrer"`).
  The chevron is a real button with `aria-expanded`.
- **Header captions:** under Trips Subtotal and under Paid, as the Pay caption was.
- **No new URL parameter.** The open drivers are not in the URL (D7). `asort` takes the
  new keys (D13).

## 3. Behaviour scenarios (Playwright, written, not run)

- **S1.** The accountant opens the Audit tab. The table has the columns Driver, Distance,
  Drive Time, Trips, Trips Subtotal, Paid. There is no Pay column.
- **S2.** A click on a driver row opens the weeks under it. A second click closes them.
- **S3.** Two drivers can be open at once.
- **S4.** A week shows its dates, Bill #, Trips, Subtotal, Total and Paid or Not paid. The
  Subtotal and Total of a CAD driver with a 13% rate differ by that tax.
- **S5.** A click on the week opens `/work-trackers/{start}/{user}` in a new tab.
- **S5b.** A click on any other cell of the week's line opens the same page in a new tab.
- **S6.** A range that cuts a week still lists the whole week, with the whole week's sums.
- **S7.** The Trips figure of the row equals the pager total of the driver page.
- **S8.** The name is plain text: a click on it opens the weeks, not the driver page.
- **S9.** A reload closes every driver.
- **S10.** The CSV has the new columns and the figures of the screen.

## 4. Tests (Vitest)

- `auditWeekAmounts`: tax rounding, null and 0 rates, agreement with
  `calculateFinancialTotals`.
- Folding the weeks query rows: sums, newest week first, Paid counts only paid weeks,
  currency, Bill # and the Work Trackers link.
- The weeks query (real SQLite harness): the range test on a week, a week cut by the range
  is listed whole with all its trips, a week outside is not, an empty end is no limit,
  every status counts, a group with no trips is not listed.
- The driver page query: the trips of the listed weeks, count equal to the row's Trips.
- Sorting: the new keys, the opening sort, `asort=pay` reads as the opening value.
- The CSV: headers, rows.
- Components: the expanded panel, the chevron, the link attributes, the captions.

## 5. Files

New, under `src/features/accountantAudit/`:

- `db/auditWeeks.ts` and `hooks/useAuditWeeks.ts` (replace `db/auditDriverTotals.ts` and
  `hooks/useAuditDriverTotals.ts`)
- `utils/auditWeeks.ts` (the folding, `auditWeekAmounts`, Bill # and the link)
- `components/AuditWeeksPanel.tsx`

Changed:

- `utils/auditDriverRows.ts`, `utils/auditSort.ts`, `utils/auditUrlState.ts`,
  `utils/auditCsv.ts`, `utils/auditFormat.ts`
- `components/AuditDriversTable.tsx`, `components/AuditDriversList.tsx`
- `db/auditTrackers.ts` (the page, the count and the export query, D11)

Deleted: `db/auditDriverTotals.ts`, `hooks/useAuditDriverTotals.ts` and their tests.

Not counted: tests, this spec, `permissionPageData.ts`. E2E: new
`e2e/auditWeeks.accountant.spec.ts` and `e2e/auditWeeks.admin.spec.ts`; the existing
Audit e2e files that read the Pay column or the row click are patched.

The counted total is **12 files (4 new, 8 changed), above the project's usual cap of 10,
and 2 more deleted.** It stays one spec because it is one logic: the weeks, the row sums
and the driver page must agree, and cutting it would leave a table whose numbers differ
from its own list. Flagged for review.

## 6. Permissions (CLAUDE.md: the matrix is updated in the same commit)

Only the text changes: the row **"Driver Audit"** in `permissionPageData.ts` (its
description, and the Admin and Accountant notes) and the Accountant blurb.

- **Row description:** must say that each driver opens into the driver's weeks (Monday to
  Sunday), each with its Subtotal, Total and Paid or Not paid, and that the drivers table
  shows Trips Subtotal and Paid over whole weeks; that a week opens on the Work Trackers
  page in a new tab.
- **Accountant and Admin:** unchanged level, read.
- The accountant's access to `/work-trackers/{start}/{user}` is stated by the user and
  is not changed here.

## 7. Edge cases and error handling

- **A tracker with a driver and no group** belongs to no week, so it is in no total and in
  no list. Production has none today (§2.1); the three without a group have no driver.
- **A group whose driver differs from a tracker's driver:** the week belongs to the group's
  driver, its trips are those of the group.
- **A week crossing a year or a month:** shown by its own dates, `Dec 28 - Jan 03, 2027`.
- **An inverted range** (From after To): the message of 05; no weeks.
- **No weeks in the range:** the message of 05, "No driver data for this range."
- **A rate change after a bill:** the Total follows the driver's current `tax_dec`, so it
  can differ from the QuickBooks bill made earlier.
- **A week with trips changed after its bill:** the Subtotal follows the trips as they are
  now.
- **Offline (PowerSync):** the table reads the local database, as in 05; the link opens
  the Work Trackers page, which has its own offline behaviour.
- **Loading and error states** are those of 05.

## 8. Out of scope

- The amount from QuickBooks next to ours (the accountant's cross-check): not decided.
- Marking a week Paid (stays on the Work Trackers pages).
- Changing the tax rates or the weeks' pay.
- A Total column on the drivers table (the user asked for Trips Subtotal and Paid).

## 9. Definition of done

- `npm run tc`, `npm run test`, `npm run lint` on the touched files, the e2e files
  written (not run, the user's rule), `permissionPageData.ts` updated.
- The final report has the three lines of CLAUDE.md, each with real output.

## 10. Implementation notes (2026-12-18)

Done as §1-§9 say. What differs from the text above, or what the text left open:

- **Types.** `AuditWeekResultRow` has `driver_uuid`, `week_start` and `week_end` as
  `string | null` (the columns are nullable and the typed query helper requires the row type
  to match); the fold drops a row with any of them null. `user_uuid` is `string`: it is read
  from `Users.id` through the inner join, so it cannot be null.
- **Where things live.** The sub-select for the driver page is `auditDriverWeekIdsQuery` in
  `db/auditWeeks.ts`. `formatWeekAmount` (`$1,860.00`) is in `utils/auditFormat.ts`.
  `toggleOpenDriver` (the open set, a pure function with its test) is in
  `utils/auditDriverRows.ts`. The open drivers are state of `AuditDriversList`; the table
  takes `openDrivers` and `onToggle` as props, so it holds no state of its own.
- **Week label.** Printed with a hyphen as the Work Tracker Group window prints it:
  `Dec 07 - Dec 13, 2026` (the mock-up had an en dash).
- **Not changed although §5 listed it.** `utils/auditUrlState.ts`: it reads the sort keys from
  `AUDIT_SORT_KEYS`, so `asort=paid` and `asort=subtotal` work and `asort=pay` reads as the
  opening sort with no code change (tests added). `hooks/useAuditTrackers.ts` also needed no
  code change.
- **Counted files: 11** (4 new: `db/auditWeeks.ts`, `hooks/useAuditWeeks.ts`,
  `utils/auditWeeks.ts`, `components/AuditWeeksPanel.tsx`; 7 changed: `utils/auditDriverRows.ts`,
  `utils/auditSort.ts`, `utils/auditCsv.ts`, `utils/auditFormat.ts`,
  `components/AuditDriversTable.tsx`, `components/AuditDriversList.tsx`, `db/auditTrackers.ts`),
  2 deleted (`db/auditDriverTotals.ts`, `hooks/useAuditDriverTotals.ts`, with the first one's
  test).
- **Driver page.** Its Paid / Not paid pill can no longer be a dash (every listed tracker has
  its group); the dash code stays in `AuditPaymentPill`, unused on this screen.
- **Tests.** New: `utils/auditWeeks.test.ts`, `db/auditWeeks.test.ts`,
  `components/AuditWeeksPanel.test.tsx`. Changed: the tests of the rows, the sort, the CSV, the
  URL state, the formatters, the table, the list, `db/auditTrackers.test.ts` (trackers now
  carry a group) and `permissionPageData.test.ts`. E2E: new `auditWeeks.accountant.spec.ts`
  and `auditWeeks.admin.spec.ts`; in `auditList.*.spec.ts` the headers, the Pay column and the
  click on a row are patched, and two scenarios that no longer hold (a range lists only
  trackers inside it; a whole year equals `/driver-scorecard`) are removed.
- **Matrix.** The "Driver Audit" description, its Admin and Accountant notes (the export
  sentence) and the Accountant blurb are updated; the level stays read.
- **Data dictionary** (`dataDictionary.ts`) is not changed: the rules "Driver pay" and
  "Weekly pay groups" already say how the tax and the weeks work.
- **Checked:** `npm run tc` clean; the Audit tests and the permission tests pass; no live
  browser check (Clerk and PowerSync need a login).
- **Amendment 2026-12-18 (D10).** The whole week line is clickable (`openWeekPage` in
  `components/AuditWeeksPanel.tsx`, with its test and e2e S5b); the line has the pointer
  cursor.
- **Amendment 2026-12-18 (D7, the name).** The driver's name is no longer a link: there is no
  way from the screen to `&driver=<id>` any more (the user's request: remove the redirect
  to those pages). Kept, by the user's answer: the driver page, its queries, the pager, the
  CSV of the trackers and the `driver` parameter stay in the code and open by URL. The table
  no longer takes `getRowHref`; each row carries `data-driver-uuid` so the e2e files open a
  driver page by URL (`openDriver` helper). The matrix text no longer says that a driver's
  name opens the driver's work trackers or that the export has a driver-page file. Spec 05's
  D9 and S6 to S9 (the click to the driver page) are no longer reachable from the UI.
