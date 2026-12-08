# Accountant ROI 05: the ROI tab

Status: **WRITTEN 2026-12-01, awaiting "Approved".** 0 open decisions; D13 to D19, D21, D23, D24
and D25 are the user's answers. The texts of §3 (titles, hints, note, messages) are written here
for the user's review with the spec. Build order: **05 of 05**. Needs:
[spec 04](accountant-roi-04-numbers.md); its accountant e2e needs
[spec 01](accountant-roi-01-access.md). Plan: [accountant-roi-plan.md](accountant-roi-plan.md).
Branch: `q4-sprint-4-finance`.
Scope: the tab on the Accountant page: its own range in the URL, the table, sorting, formats, the
hints, the note about the rate, Export to CSV, the states, the permissions row and the data
dictionary rule, the Playwright scenarios.

## 0. The feature in brief (the plan's context, shortened)

**The request (user, 2026-12-01, translated).** A new tab on the Accountant page, the very last
one: ROI. A list that shows the bleacher number, its ROI and its margin for the chosen period.
The period is chosen with a date select, as on KPI and Audit; any period can be chosen. The list
can be sorted by number, by ROI and by margin, each both ways: from the largest and from the
smallest. How revenue, costs, ROI and margin are worked out, with the user's example, is in the
plan (§0) and in specs 02 to 04.

**How we work.** Every spec runs in its own chat. Each spec exists twice: English in the
repository, and a full Ukrainian copy as an artifact that is not committed. The user takes every
decision; a question is asked, never guessed. A spec has no "readings to confirm". Code starts
only after the user writes "Approved" for this spec.

**Decisions this spec carries out.**

- **D13, which bleachers.** Every live bleacher, in every period, even with zeros. Deleted
  bleachers are not shown.
- **D14, the columns.** Bleacher number, Revenue, Costs, Profit, ROI, Margin. All six sort in both
  directions. The list opens sorted by number, ascending. All rows are on one page: no pager.
- **D15, a number that cannot be worked out.** A dash; a dash counts as the smallest value when
  sorting (first when ascending, last when descending).
- **D16, how numbers look.** Money in whole dollars (`$3,895`), ROI and margin with two decimals
  (`380.86%`, `79.20%`).
- **D17, hints.** An (i) next to the headings of Revenue, Costs, Profit, ROI and Margin explains
  how each is worked out.
- **D18, Export to CSV.** The header button exports the table: every row for the chosen period, in
  the current sort.
- **D19, the range.** The tab has a range of its own, not tied to KPI or Audit, with the same
  controls and presets; it opens on All time.
- **D20 and D22, the note.** When any amount was converted with the fixed rate 1 USD = 1.37 CAD, a
  short line on the tab says so.
- **D21, who sees it.** Administrators and accountants, through the Accountant page's own gate.
- **D23, the values in the CSV.** As on the screen: whole dollars and two-decimal percents, with
  no `$`, no thousands separator and no `%`; a dash on the screen is an empty cell in the file.
- **D24, the first click on a header.** Bleacher number starts from the smallest; Revenue, Costs,
  Profit, ROI and Margin start from the largest. A second click always reverses.
- **D25, the sort is not in the URL.** After a reload the tab opens sorted by number, ascending.

**What the code already has (researched 2026-12-01).**

- **The page.** `src/app/accountant/page.tsx` has five tabs from `ACCOUNTANT_TABS`
  (`quotesAndBookings/utils/listTabs.ts`); Collections, Audit and KPI hide the receivables chrome
  (filter sidebar, Filter button, Show Deleted, search, chips). The KPI tab is the pattern for a
  tab with a range of its own: `useKpiRange` and `kpiRange.ts` (parameters `kfrom` and `kto`, an
  opening range written once), `AuditRangeControls` for the controls. The page's own URL code
  keeps `kfrom` and `kto` while the user changes tabs; `filterUrlSync.test.ts` checks it.
- **The table.** `AuditDriversTable` and `auditSort.ts` are the pattern for a sortable table:
  header buttons with `aria-sort` and an arrow, the sorted column darker, numbers right-aligned,
  a card around the table, and a first-click direction per column. The Audit CSV
  (`auditCsv.ts`) is the pattern for the file.
- **Export.** `CsvExportProvider` is already around the page; a table registers its file with
  `useRegisterCsvExport(prefix, getCsv, disabled)` and the header's `ExportCsvButton` downloads it;
  `buildCsv` and `escapeCsvField` are in `@/lib/csv`. A tab that registers nothing leaves the
  button disabled.
- **Hints.** `InfoTooltip` (`@/components/InfoTooltip`) draws the (i).
- **Numbers.** `useRoiData(range)` (spec 04) gives `{ numbers, isLoading, error }`; `numbers.rows`
  is one `RoiRowNumbers` per live bleacher and `numbers.fallbackCount` is the count for the note.

## 1. The tab

### 1.1 URL and range

`?tab=roi&roifrom=YYYY-MM-DD&roito=YYYY-MM-DD`. A URL with neither `roifrom` nor `roito` opens on
All time and writes `roifrom=&roito=` once by `router.replace` (D19). A present but empty parameter
is "no limit". A value that is not a real date is read as empty. The names are the tab's own, so
`kfrom`, `kto`, `from` and `to` of the other tabs are neither read nor written. The sort is not
in the URL (D25). The controls are `AuditRangeControls`, given today as a Toronto day
(`DateTime.now().setZone(KPI_TIMEZONE)`) so that the presets agree with the days of the numbers.
A range whose start is after its end shows a message and no numbers (the Audit and KPI rule).

### 1.2 Layout

The tab hides the receivables chrome. First the range row: the controls on the left and, on the
right of the row, a small grey caption "All amounts are in USD." Below it, when the note applies, one
line of text (§3). Below that a card with the table, scrolling sideways inside itself on a narrow
window. The table has a header row of six columns and one row for each live bleacher (D13):

- **Bleacher:** the bleacher number as a plain number, left-aligned.
- **Revenue, Costs, Profit:** whole dollars, right-aligned, tabular figures, a minus sign for a
  negative value (`-$1,234`), `$0` for zero (never `-$0`).
- **ROI, Margin:** two decimals and `%` (`380.86%`, `-100.00%`), right-aligned; a dash (`—`) when
  there is no number (D15).

The sorted column reads darker than the others. Every header is a button with `aria-sort` and an
arrow (up, down, or the neutral arrow while it is not the sorted column); the (i) sits next to the
button, outside it, so a click on it does not sort. There is no row link, no search box, no totals
row and no pager.

### 1.3 Sorting

`sortRoiRows` returns a new array. Numbers compare as numbers. A `null` (the dash) is smaller than
every number, so ascending puts the dashes first and descending puts them last (D15). Equal rows
go by bleacher number ascending, whatever the direction, then by id, so two equal rows never swap
places between renders. A click on the sorted column reverses it; a click on another column
selects it with its first direction (D24). The sort is component state (D25).

### 1.4 States

- **Loading:** the card shows `Loading...` where the table would be; no numbers, no zeros.
- **Error:** `Could not load the ROI.` (red).
- **Inverted range:** `The start date is after the end date.` and no numbers.
- **No live bleachers:** `No bleachers.`
- **Data:** the table. The note when `fallbackCount > 0`.

### 1.5 Export to CSV

The tab registers its file: prefix `roi`, `disabled` while loading, on an error, with an inverted
range or with no rows. The file has the headers `Bleacher`, `Revenue`, `Costs`, `Profit`, `ROI`,
`Margin` and one row per bleacher in the sort on the screen (D18). Values as on the screen without
symbols (D23): `3895`, `810`, `3085`, `380.86`, `79.20`; a dash is an empty cell; a negative value
keeps its minus sign.

## 2. Design

### 2.1 Contracts (locked)

```ts
// accountantRoi/utils/roiRange.ts
export const ROI_FROM_PARAM = "roifrom";
export const ROI_TO_PARAM = "roito";
export const ROI_OPENING_RANGE: AuditRange = { from: null, to: null }; // All time (D19)

export function parseRoiRange(searchParams: { get(key: string): string | null }): {
  range: AuditRange;
  hasRangeParams: boolean;
};
export function withRoiRange(current: URLSearchParams, range: AuditRange): string;
```

```ts
// accountantRoi/hooks/useRoiRange.ts
export function useRoiRange(): {
  range: AuditRange;
  setRange: (next: AuditRange) => void;
  isInverted: boolean;
};
```

```ts
// accountantRoi/utils/roiSort.ts
export const ROI_SORT_KEYS = ["number", "revenue", "costs", "profit", "roi", "margin"] as const;
export type RoiSortKey = (typeof ROI_SORT_KEYS)[number];
export type RoiSortDirection = "asc" | "desc";
export type RoiSort = { key: RoiSortKey; direction: RoiSortDirection };

export const DEFAULT_ROI_SORT: RoiSort = { key: "number", direction: "asc" }; // D14
export const FIRST_DIRECTION: Record<RoiSortKey, RoiSortDirection> = {
  number: "asc",
  revenue: "desc",
  costs: "desc",
  profit: "desc",
  roi: "desc",
  margin: "desc",
}; // D24

export function nextRoiSort(current: RoiSort, clicked: RoiSortKey): RoiSort;
export function sortRoiRows(rows: readonly RoiRowNumbers[], sort: RoiSort): RoiRowNumbers[];
```

```ts
// accountantRoi/utils/roiFormat.ts
export const DASH = "—";
export function formatDollars(cents: number): string; // "$3,895", "-$1,234", "$0"
export function formatPercent(value: number | null): string; // "380.86%", "-100.00%", DASH
export function csvDollars(cents: number): string; // "3895", "-1234", "0"
export function csvPercent(value: number | null): string; // "380.86", "-100.00", ""
```

```ts
// accountantRoi/utils/roiCsv.ts
export const ROI_CSV_HEADERS = ["Bleacher", "Revenue", "Costs", "Profit", "ROI", "Margin"] as const;
export function buildRoiCsv(rows: readonly RoiRowNumbers[]): string;
```

```tsx
// accountantRoi/components/RoiTable.tsx
export type RoiTableProps = {
  rows: RoiRowNumbers[]; // already sorted
  sort: RoiSort;
  onSort: (key: RoiSortKey) => void;
};
export function RoiTable(props: RoiTableProps): React.JSX.Element;

// accountantRoi/components/RoiTab.tsx: no props. It reads the range from the URL (useRoiRange),
// the numbers from useRoiData, keeps the sort in state and registers the CSV.
export const REVENUE_HINT: string; // texts of §3, exported for the tests
export const COSTS_HINT: string;
export const PROFIT_HINT: string;
export const ROI_HINT: string;
export const MARGIN_HINT: string;
export function rateNote(count: number): string;
export function RoiTab(): React.JSX.Element;
```

Rounding: `formatDollars` rounds the exact dollars to a whole number, half away from zero
(`Intl.NumberFormat("en-US")` with no fraction digits), and writes `$0` when the rounded value is 0. `formatPercent` rounds to two decimals the same way. `csvDollars` and `csvPercent` round the
same way and write the number without symbols or separators.

### 2.2 Files

New (7 counted), all in `src/features/accountantRoi/`:

- `utils/roiRange.ts`: the URL pair (a copy of `kpiRange.ts` for `roifrom` and `roito`).
- `hooks/useRoiRange.ts`: reads the range, writes the opening range once, writes changes (a copy of
  `useKpiRange` for the new parameters).
- `utils/roiSort.ts`: keys, default, first directions, `nextRoiSort`, `sortRoiRows`.
- `utils/roiFormat.ts`: the four formatters.
- `utils/roiCsv.ts`: `buildRoiCsv`.
- `components/RoiTable.tsx`: the table of §1.2 and §1.3, test ids of §4.
- `components/RoiTab.tsx`: range row, caption, note, states, the table, the CSV registration, and
  the texts of §3 as constants.

Changed (2 counted): `src/app/accountant/page.tsx` (the trigger `<TabsTrigger value="roi">ROI`
after KPI, the content `<TabsContent value="roi"><RoiTab /></TabsContent>`, `onRoi` in
`hideReceivablesChrome`, the header comment) and `quotesAndBookings/utils/listTabs.ts`
(`{ id: "roi", startingSort: DEFAULT_SORT, offersStatus: false }` last in `ACCOUNTANT_TABS`, the
comment). Nine counted files in all.

Not counted: tests, the e2e files, `permissionPageData.ts`, `dataDictionary.ts` (§6). Reused as
they are: `AuditRangeControls`, the helpers of `auditRange.ts`, `useRegisterCsvExport`,
`buildCsv`, `escapeCsvField`, `InfoTooltip`, `useRoiData`. The ROI feature imports from
`accountantAudit`, `accountantKpi`, `dashboardAnalytics` and `quotesAndBookings`; none of them
imports from it.

## 3. The texts (written here for the user's review with the spec)

- **Titles:** `Bleacher`, `Revenue`, `Costs`, `Profit`, `ROI`, `Margin`.
- **Caption:** `All amounts are in USD.`
- **Revenue (i):** "What the bookings are expected to bring, counted in full on the day each booking
  starts. Every booking that is booked or has unsigned changes counts, whether it has been paid or
  not; payments are not used. Each bleacher of a booking earns the price of its type after the
  discount, without tax. A booking with no line items has no prices: its contract amount without
  tax is shared equally over all the bleachers attached to it, deleted ones included." (Replaced
  on 2026-12-08 by [spec 08](accountant-roi-08-revenue-by-event-start.md) §2.4; the text of
  [spec 06](accountant-roi-06-events-without-lines.md) §2.4 is the older one.)
- **Costs (i):** "Completed work trackers of the bleacher by the day of the trip (the driver's pay,
  or worked out from the driver's rate and the distance or drive time when the tracker has none),
  repairs by their start date, and GPS: $120 a year for each bleacher with a GPS tracker, for the
  days of the range up to today."
- **Profit (i):** "Revenue minus Costs."
- **ROI (i):** "Profit divided by Costs, in percent. A dash when Costs are 0."
- **Margin (i):** "Profit divided by Revenue, in percent. A dash when Revenue is 0."
- **The note,** for one amount: "1 amount in CAD was converted at the fixed rate 1 USD = 1.37 CAD
  because the exchange rates are not available." For N amounts: "N amounts in CAD were converted at
  the fixed rate 1 USD = 1.37 CAD because the exchange rates are not available."
- **Messages:** `Loading...`, `Could not load the ROI.`, `The start date is after the end date.`,
  `No bleachers.`

## 4. User scenarios (Playwright, written, not run locally: project rule)

Files `src/features/accountantRoi/e2e/roi.accountant.spec.ts` and `roi.admin.spec.ts` (both call
one shared set of tests in `helpers/roiTests.ts`, as the KPI specs do), plus `roiAccess.am.spec.ts`
and `roiAccess.viewer.spec.ts` (copies of the KPI access specs). Test bookings, payments, work
trackers and repairs are made with helpers in `helpers/roiFixtures.ts`.

Test ids: `roi-tab`, `roi-table`, `roi-row` (with `data-bleacher-number`), `roi-sort-number`,
`roi-sort-revenue`, `roi-sort-costs`, `roi-sort-profit`, `roi-sort-roi`, `roi-sort-margin`,
`roi-note`, `roi-message`, `roi-loading`, `roi-empty`, `roi-currency-caption`.

- **S1.** `/accountant` shows the tabs with ROI last, after KPI. `?tab=roi` opens the tab and
  writes `roifrom=` and `roito=` (All time).
- **S2.** The table lists every live bleacher, also one with no payment, no tracker and no repair
  (a row of `$0` and dashes, or only the GPS cost if it has a GPS tracker), and not a deleted
  bleacher.
- **S3.** The default order is by bleacher number, ascending; a click on the Bleacher header turns
  it descending.
- **S4.** A first click on Revenue sorts from the largest; a second click from the smallest. The
  same for Costs, Profit, ROI and Margin. A dash is first when ascending and last when
  descending.
- **S5 (revenue).** A booked event with 15-row bleachers at 4,100 and a 5% discount, one bleacher
  assigned, paid in two halves on two days: Revenue is `$3,895` for the range of both days, half of
  it for the range of the first day only (E1 and E5 of the plan).
- **S6 (costs).** The same bleacher with two completed work trackers of 300 and a repair of 200:
  Costs rise by `$800`; with no GPS tracker the row shows Profit, ROI and Margin worked out from
  them (E11).
- **S7.** A bleacher with Revenue 0 and Costs above 0 shows ROI `-100.00%` and a dash in Margin; one
  with Costs 0 shows a dash in ROI.
- **S8.** Choosing a preset or editing a date changes the numbers; the Audit and KPI ranges are
  not changed and do not change this one. All time is `?roifrom=&roito=`.
- **S9.** A start date after the end date shows the message and no table.
- **S10.** Export to CSV is enabled on ROI, downloads one row per bleacher in the sort on the screen,
  with values as shown without symbols and a dash as an empty cell, and is disabled again on
  Collections.
- **S11.** With the exchange-rate service blocked in the browser and a booking in CAD, the note
  appears with the count and the numbers are worked out at 1.37; with the service reachable the
  note is absent.
- **S12.** The (i) of each of the five numeric headings shows its text on hover.
- **S13.** Opening the tab as an accountant shows repair costs (this needs spec 01 deployed);
  opening it as an admin too.
- **S14.** An account manager and a viewer cannot reach `/accountant?tab=roi`; an admin and an
  accountant can.

## 5. Edge cases and errors

- **Offline / PowerSync.** The numbers come from the local database, so the tab works offline with
  the last synced data. While anything loads it shows `Loading...`, never zeros.
- **Auth.** The tab sits behind the Accountant page's gate (Clerk and the role check). No new
  server route, so no new auth error.
- **A bad URL.** An unreal date is read as empty; unknown `tab` opens Collections (the page's rule).
- **A narrow window.** The table scrolls inside its card; the range row wraps.
- **129 rows.** All are rendered; no virtualization.
- **A bleacher with no number** (none today): the Bleacher cell shows a dash, and in the sort it
  goes after every number.
- **Negative numbers.** Shown with a minus; the sort treats them as numbers.
- **A tab left open past midnight** keeps the day it opened on for GPS and presets until it is
  reloaded.
- **An accountant's device before spec 01 is deployed.** Repair costs are 0 and pay bands are
  missing, so ROI is too high; the release order of spec 01 puts the sync rules first.
- **Employees whose rates are not filled in yet** cost 0 per trip: ROI is too high until then (D10
  of the plan). Nothing on the tab says so; this was the user's choice.

## 6. Tests and the same-commit updates

Test first, in this order: `roiFormat.test.ts` (`$3,895`, `-$1,234`, `$0` for 0.4 dollars and for
-0.4, a half dollar rounding away from zero, `380.86%`, `79.20%`, `-100.00%`, the dash, the CSV
variants); `roiSort.test.ts` (each key both ways, the dash first when ascending and last when
descending, ties by bleacher number, the first direction per key, a second click reverses);
`roiCsv.test.ts` (headers, rows in the given order, dash as an empty cell, a negative value,
the E11 row as `3895,810,3085,380.86,79.20`); `roiRange.test.ts` (parse and write, empty ends,
unreal dates); `useRoiRange.test.tsx` (the opening write; the page's own write does not erase
it); `RoiTable.test.tsx` (headers, `aria-sort`, a click calls `onSort`, the (i) texts, the dash,
the empty state); `RoiTab.test.tsx` (loading, error, inverted range, no bleachers, data, the note
with 1 and with 2 amounts, the CSV registration and its disabled states); `page.test.tsx` (the sixth
tab, no receivables chrome on ROI, `?tab=roi` opens it and only then); `listTabs.test.ts` (ROI is
the sixth and last tab, no Status filter); `filterUrlSync.test.ts` (`roifrom` and `roito` survive
the page's own URL writes: this is how "the page keeps them" is checked without a browser).

In the same commit (CLAUDE.md):

- **`permissionPageData.ts`:** a new row "Bleacher ROI" in the category of the "Collection KPIs"
  row: administrator `read` and accountant `read`; account manager, developer, viewer, driver and
  maintainer `none` (the Accountant page is for accountants and administrators). The note for the
  two readers: "Can open the ROI tab of the Accountant page and read the revenue, costs, profit,
  ROI and margin of every bleacher for a date range. Nothing on the tab changes data. Export to
  CSV in the page header downloads the table." The accountant's role blurb gets one sentence: "Also
  has the ROI tab of the Accountant page, where they see the revenue, costs, profit, ROI and margin
  of every bleacher for a date range." `permissionPageData.test.ts` pins the exact texts, so it is
  updated with them.
- **`dataDictionary.ts`:** a new rule "Bleacher ROI (Accountant ROI tab)" next to the other
  accounting rules, with the rules of §1 of the plan in short (which events and payments make
  revenue and how a payment is shared; how costs are worked out, including the worked-out pay of a
  tracker with no amount and GPS at $120 a year; USD at the rate of the day with the fixed 1.37;
  ROI and margin and when they are empty), and `source` pointing at `bleacherEarnings.ts`,
  `trackerCosts.ts`, `repairCosts.ts`, `gpsCosts.ts` and `roiNumbers.ts`. No new table or column,
  so `dataDictionary.columns.test.ts` is not affected; `dataDictionary.test.ts` is updated with the
  new rule.

Final report (Definition of Done): `npm run tc`, `npm run test`, `npm run lint` on the touched
files only (the repository lint gate is red at baseline), and e2e `SKIPPED` (not run locally by the
user's rule; the admin user is absent locally). A live browser check is not possible in the
Browser pane (it cannot run PowerSync); the look of the tab is unseen until the user checks it.

## 7. Not in this spec

A row that opens a bleacher or an event, a search box, a totals row, a comparison with a previous
period, a stored history of the numbers, the sort in the URL, colours for good and bad numbers, a
mark on the numbers that miss employees' rates, a switch between USD and CAD, a view of deleted
bleachers.
