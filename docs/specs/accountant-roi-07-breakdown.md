# Accountant ROI 07: how the Revenue and the Costs of a bleacher were worked out

Status: **APPROVED and IMPLEMENTED 2026-12-02; the payment rows of the Revenue modal (D33, D37, R15,
R18 for Revenue) were REPLACED on 2026-12-08 by [spec 08](accountant-roi-08-revenue-by-event-start.md):
a Revenue row is an event on its start date. The Rate column (D36) and the note about the fixed
rate were REPLACED on 2026-12-08 by [spec 09](accountant-roi-09-currency-switch.md): the amounts are
in the shown currency at the fixed rate 1.37, with no Rate column.** 0 open decisions; D32 to D45 are the user's
answers. Build order: **07**, after specs 01 to 06, which are implemented and committed. It
**changes** eleven files of those specs and adds three; one logic, so it is one spec (§2.2).
Plan: [accountant-roi-plan.md](accountant-roi-plan.md). Branch: `q4-sprint-4-finance`.
Scope: on the ROI tab, the Revenue number and the Costs number of a bleacher become buttons. A
click opens a modal that lists, for the range of the tab, every item the number is made of. The
numbers of the table do not change; nothing is written anywhere; no migration, no sync rule, no
`AppSchema.ts` change.

## 0. The feature in brief (the plan's context, shortened)

**The request (user, 2026-12-02, translated).** For the chosen period the user needs to see how the
calculations were made. When the user has chosen the ROI for a quarter and clicks the Revenue of a
bleacher, a modal must open with a list of events and what they earned. When the user clicks Costs,
a modal must open with a list of all trackers, repairs and the rest: all the costs for the chosen
period.

**How we work.** Every spec runs in its own chat. Each spec exists twice: English in the
repository, and a full Ukrainian copy as an artifact that is not committed. The user takes every
decision; a question is asked, never guessed. A spec has no "readings to confirm". Code starts
only after the user writes "Approved" for this spec.

**What the tab is (specs 01 to 06, all built).** `/accountant?tab=roi` lists every live bleacher
with Revenue, Costs, Profit, ROI and Margin in USD for a range of its own (`roifrom`, `roito`,
opening on All time). Revenue is what the payments of booked and `unsigned_changes` events earned
the bleacher (D1 to D5, D26 to D31). Costs are its completed work trackers, its repairs and GPS
(D6 to D12). The whole series and its 31 decisions are in the plan (§0).

**Decisions this spec carries out (user, 2026-12-02).**

- **D32, where the click is.** In every row of the table the Revenue number and the Costs number
  are buttons. A click opens a modal for that bleacher, that number and the range of the tab. The
  other columns are not clickable.
- **D33, a Revenue row is a payment.** One row for each payment: the event, the day of the
  payment, the payment, and what the bleacher earned from it. The price of the bleacher and the
  share of the payment are not shown. (The other options were one row per event with its earning,
  and a full calculation with the price, the share and the event total.)
- **D34, Costs is one list.** Every cost in one list with a Type column (Work tracker, Repair,
  GPS) and one total at the bottom. (The other option was three sections with a subtotal each.)
- **D35, rows that gave $0 are shown.** A payment that was counted and earned the bleacher nothing
  is a row of $0 in Revenue. A work tracker whose amount could not be worked out is a row of $0 in
  Costs. Nothing is marked.
- **D36, CAD and USD in separate columns.** Revenue: Payment, Earned, Rate and Earned USD. Costs:
  Amount, Rate and Amount USD. In a USD row the columns of the original amount and of the rate
  (Earned and Rate in Revenue, Amount and Rate in Costs) are a dash, since they would repeat the USD
  column; the Payment column always shows the payment. (The other option was one cell with a small
  second line.)
- **D37, payments the numbers do not count are not shown.** A deleted payment, a payment that is
  not `succeeded` and a payment in another currency than the event's are not in the list.
- **D38, a short description.** A tracker is the name of its driver. A repair is its name and its
  vendor. GPS is the number of days. How an amount was worked out is not shown.
- **D39, dollars and cents.** The rows and the total of the modal show cents. The table keeps
  whole dollars (D16). The rows of the modal can differ from the total by a cent where the exact
  amounts have more decimals: three rows of $333.33 add up to $999.99, and the total shows
  $1,000.00.
- **D40, newest first.** Rows are in the order of the day, the latest first; the GPS row is always
  last. The headings do not sort.
- **D41, no links.** A row opens nothing.
- **D42, an empty cell is still a button.** The modal opens and says there is nothing in the
  period.
- **D43, a tracker with no driver is not shown.** The calculation skips a completed tracker that
  has no driver, or whose driver's pay currency is not USD or CAD, so the modal does too. There are
  none today.
- **D44, a repair is one row.** The services of a repair on this bleacher are added into one row.
- **D45, GPS only when it has days.** The GPS row exists only for a bleacher with a GPS device and
  with more than 0 days in the range. There is no row saying "no device".

**What follows from the answers (no new choice).**

- The modal lists exactly the items the number of the table is made of, for the same range, the
  same day rules and the same USD conversion. Its total is the number of the cell, shown with
  cents (§1, R19). The day of a payment is the Toronto day of its `paid_at` (D5), of a tracker its
  `date` (D6), of a repair its `event_start` (D11). Both ends of the range are included and an
  empty end is no limit (D19).
- A deleted bleacher is not in the table, so it has no modal (D13).
- The modal is live, like the table: it is worked out from the same local data and changes when a
  payment, a tracker or a repair changes (D1).
- The same payment appears in the modal of each bleacher of its event, with the whole payment in
  the Payment column and that bleacher's own part in Earned.
- The title, the range line, the column headings, the empty message and the note about the fixed
  rate are drafted in §2.4 and are reviewed with this spec.
- The matrix row "Bleacher ROI" says what the click shows (§6). The data dictionary does not
  change: no number changes its meaning.

**What the code already has (researched 2026-12-02; the data is production, read only).**

- `bleacherEarnings` returns `RoiEarning` rows with no id of the event or of the payment, and it
  drops every row of 0, so it cannot tell the modal which event a sum came from or that a payment
  earned nothing. `trackerCosts` and `repairCosts` return `RoiCost` rows with no id of the tracker
  or the repair. `gpsCents` gives money, not the first day, the last day and the count.
- Names are not read today: not the name of an event, of a driver, of a repair, of a vendor.
  Accountants already sync `Events`, `Drivers`, `Users`, `Vendors`, `WorkTrackers` and, since spec
  01, `MaintenanceEvents`.
- `useRoiData` returns the numbers only. The rate function of the converter and the Toronto day
  of today are inside it.
- `src/components/ui/dialog.tsx` is the Radix dialog the other windows of the app use.
- **Sizes.** A bleacher has at most 42 completed trackers, 9 repair services and 10 events with a
  payment (average 15.6, 2.9 and 3.0), so a modal is a short list: no pager, no search.
- **Data.** 1,897 completed trackers, none without a driver, a date or a bleacher, none with a
  driver's currency other than USD or CAD. 107 events with payments have 107 different names, so a
  name tells them apart. Of the trackers, 453 have no amount recorded and 32 of those have no
  distance and no drive time either.

## 1. The calculation (added to R1 to R13 of the plan)

- **R14, which items.** The modal of a bleacher and a kind lists the items of that bleacher inside
  the range of the tab. An item is in the range when its day is (R11). Each row is converted to USD
  as R11 says; nothing is stored.
- **R15, the rows of Revenue.** Take every event of R1 on which the bleacher is one of the live
  attached bleachers (R7). Each payment of that event that R5 counts (not deleted, `succeeded`, in
  the event's currency, with a readable day) is one row, on the Toronto day of the payment (D5),
  when that day is in the range. The row has the payment as it is, in the event's currency
  (negative for a refund), and what the bleacher earned from it, in the same currency. That is
  the price of the bleacher times the change of share of R6 (R3, R7, or R7b of spec 06 for an event
  with no line items); it is 0 when the bleacher earns nothing from the event (the event has no
  line of the bleacher's type, or the bleacher has no type, D4), when the event has no total to
  share (R4, R4b), or when the payment moves the share nowhere because the event is already paid
  in full (R6). The rows that earned 0 are kept (D35).
- **R16, the rows of Costs.** In the range:
  - **Work trackers.** Each completed tracker of the bleacher that R8 counts, on its `date`, with
    its amount in the driver's pay currency: `pay_cents` when above 0, else the amount worked out,
    else 0 (D8 to D10). A tracker with no driver, or with a driver whose pay currency is not USD
    or CAD, is not counted by R8 and is not a row (D43).
  - **Repairs.** Each repair that R9 counts and that has at least one service on the bleacher is
    one row on its `event_start`: the sum of the services of that repair on the bleacher, labor +
    parts + tax + freight, in the repair's currency (D44).
  - **GPS.** One row, when the bleacher has GPS days in the range (R10, D45): USD, the days
    times 12,000 / 365 cents. Its first and last day are the ones R10 counts from.
- **R17, the conversion.** A row in USD is as it is. A row in CAD is the amount times the rate of
  its day, or divided by 1.37 when there is no rate (D20, D22). The rate of a row is that rate; the
  row is marked when the fixed rate was used, whatever its amount.
- **R18, the order.** The day, the latest first. Revenue rows with the same day: the event name,
  then the payment. Cost rows with the same day: work tracker before repair, then the description,
  then the id. The GPS row is last.
- **R19, the total.** The sum of the USD of the rows. It is the number of the cell: Revenue is the
  revenue of the bleacher in `roiNumbers`, and Costs is its costs including GPS. They agree to the
  last float digit, and a test checks it for every case below.
- **R20, what is not a row.** Payments of R5's exclusions (D37), events that are not booked or
  `unsigned_changes` (R1), payments outside the range, work trackers that are not completed,
  deleted repairs and services, and anything of a deleted bleacher.
- **R21, nothing is added to the numbers.** `bleacherEarnings` still returns the same earnings as
  before, in the same order; only the new list keeps the zero rows.

## 2. Design

### 2.1 Contracts (locked)

Pure additions to specs 02, 03 and 04; nothing is removed or renamed, and the signatures of
`bleacherEarnings`, `trackerCosts`, `repairCosts`, `gpsCents` and `roiNumbers` do not change.

```ts
// accountantRoi/utils/bleacherEarnings.ts
export type RoiEventRow = {
  id: string;
  event_name: string | null; // new
  sales_office_uuid: string | null;
  tax_percent: number | null;
  tax_amount_cents: number | null;
  contract_revenue_cents: number | null;
};

// new: one row for each counted payment of an event the bleacher is attached to (R15)
export type RoiEarningRow = {
  bleacherId: string;
  eventId: string;
  eventName: string | null;
  paymentId: string;
  day: string; // YYYY-MM-DD, Toronto
  currency: Currency; // the event's
  paymentCents: number; // the payment as it is; negative for a refund
  cents: number; // earned by the bleacher; fractional; 0 allowed; negative for a refund
};

export function bleacherEarningRows(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarningRow[];

/** The rows with cents other than 0, as RoiEarning: what bleacherEarnings returns. */
export function toEarnings(rows: readonly RoiEarningRow[]): RoiEarning[];

// the signature does not change; it is toEarnings(bleacherEarningRows(...))
export function bleacherEarnings(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarning[];
```

```ts
// accountantRoi/utils/trackerCosts.ts: RoiCost grows by two fields
export type RoiCost = {
  bleacherId: string;
  day: string;
  currency: Currency;
  cents: number;
  kind: "tracker" | "repair"; // new
  sourceId: string; // new: the id of the tracker, or of the repair
};

// accountantRoi/utils/repairCosts.ts: RoiRepairRow grows by two fields
export type RoiRepairRow = {
  id: string;
  event_start: string | null;
  currency: string | null;
  event_name: string | null; // new
  vendor_uuid: string | null; // new
};

// accountantRoi/utils/gpsCosts.ts: new, and gpsDays is worked out from it
export type RoiGpsPeriod = { start: string; end: string; days: number };
export function gpsPeriod(
  bleacher: RoiBleacher,
  range: RoiRange,
  today: string,
): RoiGpsPeriod | null; // null when days is 0

// accountantRoi/utils/roiCurrency.ts: new
export function usdRate(
  day: string,
  currency: Currency,
  rates: Pick<RoiRates, "rateFor">,
): { rate: number | null; usedFallback: boolean }; // USD: { null, false }; CAD: the rate of the day, else 1 / 1.37 and true
```

```ts
// accountantRoi/utils/roiCostLabels.ts: new
export type RoiDriverNameRow = { id: string; first_name: string | null; last_name: string | null };
export type RoiVendorRow = { id: string; display_name: string | null };
/** sourceId -> description: a tracker is its driver's name, a repair is "name · vendor". */
export function roiCostLabels(input: {
  trackers: readonly RoiTrackerRow[];
  drivers: readonly RoiDriverNameRow[];
  repairs: readonly RoiRepairRow[];
  vendors: readonly RoiVendorRow[];
}): Map<string, string>;
```

```ts
// accountantRoi/utils/roiBreakdown.ts: new
export type RoiBreakdownKind = "revenue" | "costs";

export type RoiRevenueLine = {
  key: string; // the payment id; unique within one bleacher
  eventName: string;
  day: string;
  currency: Currency;
  paymentCents: number; // in `currency`
  earnedCents: number; // in `currency`
  rate: number | null; // USD per CAD; null for a USD row
  usedFallback: boolean;
  usdCents: number; // exact, not rounded
};
export type RoiCostLine = {
  key: string;
  kind: "tracker" | "repair" | "gps";
  day: string | null; // null for GPS
  period: { start: string; end: string } | null; // GPS only
  description: string;
  currency: Currency;
  amountCents: number; // in `currency`
  rate: number | null;
  usedFallback: boolean;
  usdCents: number;
};
export type RoiBreakdown<Line> = { lines: Line[]; totalUsdCents: number; hasFallback: boolean };

export function revenueBreakdown(input: {
  bleacherId: string;
  rows: readonly RoiEarningRow[];
  range: RoiRange;
  rates: Pick<RoiRates, "rateFor">;
}): RoiBreakdown<RoiRevenueLine>;

export function costBreakdown(input: {
  bleacher: RoiBleacher;
  costs: readonly RoiCost[];
  labels: ReadonlyMap<string, string>;
  range: RoiRange;
  today: string;
  rates: Pick<RoiRates, "rateFor">;
}): RoiBreakdown<RoiCostLine>;
```

```ts
// accountantRoi/utils/roiFormat.ts: new exports
export function formatMoney(cents: number, currency: Currency): string; // "$1,947.50", "-$600.00", "C$1,947.50"
export function formatRate(rate: number): string; // "0.7400"
export function formatDay(day: string): string; // "Mar 5, 2031"
export function roiRangeLabel(range: RoiRange): string; // "Oct 1, 2026 – Dec 31, 2026", "From …", "Until …", "All time"
```

```ts
// accountantRoi/hooks/useRoiData.ts
export type RoiBreakdownInputs = {
  earningRows: readonly RoiEarningRow[];
  costs: readonly RoiCost[];
  bleachers: readonly RoiBleacher[];
  labels: ReadonlyMap<string, string>;
  range: RoiRange;
  today: string;
  rates: Pick<RoiRates, "rateFor">;
};
export function useRoiData(range: RoiRange): {
  numbers: RoiNumbers | undefined;
  breakdown: RoiBreakdownInputs | undefined; // new; undefined whenever numbers is
  isLoading: boolean;
  error: Error | undefined;
};
```

```ts
// accountantRoi/components/RoiTable.tsx
export type RoiTableProps = {
  rows: RoiRowNumbers[];
  sort: RoiSort;
  onSort: (key: RoiSortKey) => void;
  onOpen: (row: RoiRowNumbers, kind: RoiBreakdownKind) => void; // new
};

// accountantRoi/components/RoiBreakdownModal.tsx: new
export type RoiBreakdownModalProps = {
  bleacher: { id: string; number: number | null };
  kind: RoiBreakdownKind;
  inputs: RoiBreakdownInputs | undefined; // undefined while the data loads again
  onClose: () => void;
};
```

`RoiEarning`, `eventPrices`, `paymentShares`, `roiNumbers` and `RoiNumbers` do not change.

### 2.2 Files

New (3 counted):

- `src/features/accountantRoi/utils/roiBreakdown.ts`
- `src/features/accountantRoi/utils/roiCostLabels.ts`
- `src/features/accountantRoi/components/RoiBreakdownModal.tsx`

Changed (11 counted):

- `utils/bleacherEarnings.ts`: `bleacherEarningRows` and `toEarnings`; `bleacherEarnings` is their
  composition; `event_name` in `RoiEventRow`.
- `utils/trackerCosts.ts`: `kind` and `sourceId` on every `RoiCost`.
- `utils/repairCosts.ts`: the same, and the two fields of `RoiRepairRow`.
- `utils/gpsCosts.ts`: `gpsPeriod`; `gpsDays` reads it.
- `utils/roiCurrency.ts`: `usdRate`.
- `utils/roiFormat.ts`: `formatMoney`, `formatRate`, `formatDay`, `roiRangeLabel`.
- `hooks/useRoiRevenueData.ts`: the `event_name` column; the hook also returns `earningRows`, and
  `earnings` is made from them once.
- `hooks/useRoiCostData.ts`: two queries (driver names, vendors), the two repair columns, the
  `labels` result.
- `hooks/useRoiData.ts`: `breakdown`.
- `components/RoiTable.tsx`: the two buttons in each row.
- `components/RoiTab.tsx`: the open modal in its state.

Counted: 14, which is over the usual 10 of the series. Every one of them is a step of the same
logic (rows with ids, their names, their USD, the modal that draws them), and a cut would leave a
breakdown that cannot show something or cannot show it truthfully, so the spec is not split.

Not counted: the tests, the e2e scenarios, `permissionPageData.ts` and its test, §3 of spec 05 if
it holds a text that changes (it does not), and the plan.

### 2.3 Data (PowerSync, `expect<T>()` on every query)

No migration, no sync rule, no `AppSchema.ts` change; every table is already in the local schema
and in the Accountants bucket.

- **Events:** the query of spec 02 also selects `event_name`.
- **Repairs:** the query of spec 03 also selects `event_name` and `vendor_uuid`.
- **Driver names (new):** `Drivers` joined to `Users` on `Users.id = Drivers.user_uuid`; the
  columns are the driver's `id` as `id`, `first_name` and `last_name`. A driver with no `Users` row
  has no name here and is described as "Unknown driver".
- **Vendors (new):** `Vendors`, the columns `id` and `display_name`, every vendor (a vendor can be
  deleted and still named on an old repair).
- **Loading and error:** the two new queries join the six of spec 03.

### 2.4 The screen

**The cells.** In each row, the Revenue number and the Costs number are `<button type="button">`
with the text the cell has today (`$3,895`), looking like a link: dotted underline, the colour of
the column, darker on hover, `cursor-pointer`. The rest of the cell, the other four columns and
the headings do not change. A button has `data-testid="roi-open-revenue"` or
`"roi-open-costs"`, and `aria-haspopup="dialog"`. A cell of $0 is a button too (D42). While the
table loads there are no rows, so there is nothing to click.

**The modal.** The Radix `Dialog` of `components/ui/dialog.tsx`, wide (`sm:max-w-5xl`), the body
scrolls from `max-h-[70vh]`. It closes with the X, Escape and a click outside. Opening it changes
no URL parameter and no sort.

- **Title:** `Bleacher 1234 · Revenue` or `Bleacher 1234 · Costs`; a bleacher with no number is
  `Bleacher —`.
- **Line under it:** the range as `roiRangeLabel` words it, a middle dot, and the words
  `Rate is USD for 1 CAD on the day of the row.`, for both kinds.
- **Revenue table.** Columns, in this order: `Event`, `Paid on`, `Payment`, `Earned`, `Rate`,
  `Earned USD`. A USD row shows its payment in `Payment` and `Earned USD`, and a dash in `Earned`
  and `Rate`. A CAD row shows the payment and the earning in CAD, the rate of its day to 4
  decimals (`0.7400`), and the earning in USD. Money has cents (D39), a refund is negative,
  `Earned USD` of a row that earned nothing is `$0.00`.
- **Costs table.** Columns: `Date`, `Type`, `Description`, `Amount`, `Rate`, `Amount USD`. The
  `Date` of GPS is its period (`Nov 1, 2026 – Nov 30, 2026`). `Type` is `Work tracker`, `Repair`
  or `GPS`. `Description` is D38: the driver's name; `name · vendor`, or the name alone when the
  repair has no vendor; `GPS · 30 days` (`1 day` for one). A USD row has a dash in `Amount` and
  `Rate`.
- **Total.** A last row, `Total`, with the USD total in the last column and nothing in the others.
  It has `data-testid="roi-breakdown-total"`.
- **The fixed rate.** A row converted with 1.37 shows its rate with an asterisk
  (`0.7299*`), and when any row has one, a line under the table says the following, in these
  words, on one line:
  `* Converted at the fixed rate 1 USD = 1.37 CAD because the exchange rates are not available.`
- **Nothing to list.** With no row: `Nothing in this period.` in place of the table and the
  total (`data-testid="roi-breakdown-empty"`).
- **Names of missing data.** An event with no name is `Untitled event`, a repair with no name is
  `Repair`, a driver with no name is `Unknown driver`.
- **Test ids.** The modal `roi-breakdown`, each row `roi-breakdown-row`, the note
  `roi-breakdown-note`.

### 2.5 States

- The modal opens only from a table that has loaded. If the data loads again while it is open
  (`inputs` is undefined), it shows `Loading...` in the body and keeps its title.
- If the bleacher leaves the table while the modal is open (it was deleted), the modal shows
  `Nothing in this period.`
- The open modal is the tab's state: `{ bleacherId, number, kind }` or nothing. Another tab of the
  page unmounts it, as it does everything else of the ROI tab.

## 3. Worked examples (computed with a tool on 2026-12-02; they are the first tests)

Money in dollars. Every example is USD unless it says CAD.

- **B1 (D33, D35, D39; the event of E1 and E5).** The event total with tax is 33,345 and the
  15-row is 3,895. Payments: Mar 3 of 16,672.50, Apr 9 of 16,672.50, May 2 of 1,000.00. In All time
  the modal has three rows, newest first: May 2, payment $1,000.00, earned USD $0.00 (the event
  was already paid in full); Apr 9, $16,672.50, $1,947.50; Mar 3, $16,672.50, $1,947.50. The total
  is $3,895.00, and the cell shows $3,895. In the range Apr 1 to Jun 30 the rows are May 2 and Apr 9
  and the total is $1,947.50.
- **B2 (a refund, E5).** After B1 a refund of −5,000.00 on Jun 1: the row has payment −$5,000.00
  and earned USD −$467.24, and the All time total is $3,427.76 (the exact sum is 3,427.7635…).
- **B3 (CAD, D36).** The event of B1 in the currency of a CAD sales office, a payment of
  C$16,672.50 on a day with the rate 0.74: the row has payment `C$16,672.50`, earned `C$1,947.50`,
  rate `0.7400`, earned USD `$1,441.15`. With no rate for the day: rate `0.7299*`, earned USD
  `$1,421.53`, and the note under the table.
- **B4 (a bleacher that earns nothing, D35).** An event with lines 10 Row × 2 at 3,100 and 7 Row
  × 1 at 2,200 (E6), one 15-row attached, paid in full by two payments: two rows with the
  payments and earned USD $0.00 each; the total is $0.00 and the cell shows $0. An event that was
  paid and then had its payment deleted, or whose payment is not `succeeded` or is in the other
  currency, gives no row (D37).
- **B5 (Costs, D34, D38, D40, D44, D45; today 2026-12-01).** A bleacher created on Oct 30 with a
  GPS device, in the range Nov 1 to Nov 30: a tracker of Nov 25 that cannot be worked out, $0.00;
  a tracker of Nov 22 worked out as 160 km × $3.50 (E7), $560.00; a repair of Nov 20 with
  labor 10,000, parts 8,000, tax 1,300 and freight 700 cents (E9), $200.00; a tracker of Nov 18
  with `pay_cents` 30,000, $300.00; and last the GPS row, with the period
  `Nov 1, 2026 – Nov 30, 2026` and the description `GPS · 30 days`, $9.86 (E10). The total is
  $1,069.86 and the cell shows $1,070.
- **B6 (a repair is one row, D44).** A repair with two services on the bleacher, 10,000 and 5,000
  cents: one row, $150.00. A repair with one service on this bleacher and one on another is a row
  of the first service only on this bleacher's modal.
- **B7 (CAD pay, R17).** A tracker paid C$137.00 with no rate: amount `C$137.00`, rate `0.7299*`,
  amount USD `$100.00`.
- **B8 (nothing, D42, D45).** A bleacher with no payment, no tracker, no repair and no GPS device:
  both modals say `Nothing in this period.` and the cells show $0. A bleacher with a device and
  nothing else: the Costs modal has the GPS row only. A range that ends before the bleacher was
  created: no GPS row.
- **B9 (the ends, D32).** A payment on the last day of the range and one on the first day are rows;
  one on the day before the first day is not. In All time every row of the bleacher is listed.
- **B10 (the order, D40).** Two payments on the same day: the one whose event name is first in the
  alphabet is first. A tracker and a repair on the same day: the tracker is first.

## 4. Edge cases and errors

- **The number and the list agree.** A test builds the table's numbers and the modal's lists from
  the same data and compares them for every case of §3 (R19); a difference is a failure.
- **A payment of an event with several bleachers** is in the modal of each of them, once, with the
  whole payment in `Payment` and the bleacher's own part in `Earned`.
- **A bleacher that is attached to an event twice** is one bleacher (R7): its payments are rows once.
- **An event that has left the numbers** (its status changed from booked, or it was deleted) has
  no rows at once: the modal is live (D1).
- **A payment whose day cannot be read** is not counted (R5) and is not a row.
- **Rates.** One request to the rate service from the oldest CAD day, as spec 04: the modal asks
  nothing. A zero CAD row has a rate too and is marked when it is the fixed one; it does not count
  in the table's note about the fixed rate (that note counts amounts that were converted, and 0
  was not).
- **A bleacher with no number** has a row in the table (spec 05) and a modal titled `Bleacher —`.
- **Sync, offline, auth.** Local data only; the modal works offline like the table. No new server
  route. Accountants and administrators open the tab (spec 05); nobody else sees a modal.
- **Phones.** The table is wide and scrolls; the modal body scrolls in both directions.

## 5. Tests (first, in this order)

- `bleacherEarnings.test.ts` (changed): `event_name` joins the `event` helper; every existing
  test stays as it is and still passes through `bleacherEarnings` (R21); new tests for
  `bleacherEarningRows` and `toEarnings`: B1, B2, B4; the zero rows of R15 (no line of the type, no
  type, an event with no total, an event with only service lines, a payment above 100%); no row for
  a payment that R5 excludes (deleted, not `succeeded`, other currency, no readable day), for a
  deleted bleacher or for an event that is not booked or `unsigned_changes`; the rows of an event
  with no line items (spec 06); `eventName`, `paymentCents` and the sign of a refund; and
  `toEarnings(bleacherEarningRows(x))` equals `bleacherEarnings(x)` on every `sources` the file
  already builds.
- `trackerCosts.test.ts`, `repairCosts.test.ts` (changed): `kind` and `sourceId`, and the
  repair helper's two new fields; their expectations grow by those two fields and nothing else.
- `gpsCosts.test.ts` (changed): `gpsPeriod` for E10 (start, end, days) and `null` for 0 days;
  `gpsDays` equals its `days`.
- `roiCurrency.test.ts` (changed): `usdRate` (USD, a known rate, the fixed rate, a day with no rate).
- `roiFormat.test.ts` (changed): `formatMoney` (cents, thousands, negative, CAD, a value that
  rounds to 0.00 has no sign), `formatRate`, `formatDay`, `roiRangeLabel` (both ends, one end,
  none).
- `roiCostLabels.test.ts` (new): a driver's name, a driver with one name or none, a repair with
  and without a vendor and a name.
- `roiBreakdown.test.ts` (new): B1 to B10; the lists agree with `roiNumbers` for revenue and
  costs on the same data (R19); the order of R18; a CAD row with a rate, with the fixed rate and a
  zero CAD row; the total of an empty list is 0 and `hasFallback` is false.
- `RoiBreakdownModal.test.tsx` (new): the columns of each kind; a USD row and a CAD row; the
  dashes; the total row; `Nothing in this period.`; the note and the asterisk only when a row has
  the fixed rate; the title with a number and with none; the range line; `Loading...` when
  `inputs` is undefined; the close button calls `onClose`.
- `RoiTable.test.tsx` (changed): the two buttons of every row, a click calls `onOpen` with the row
  and the kind, the cell text is unchanged, a $0 cell is a button, the other columns are not.
- `RoiTab.test.tsx` (changed): a click on Revenue and on Costs opens the modal of that bleacher
  and kind; the modal shows the tab's range; closing it removes it; the data hooks are called once.
- `useRoiData.test.tsx`, `useRoiRevenueData.test.tsx`, `useRoiCostData.test.tsx` (changed):
  `breakdown` exists exactly when `numbers` does and holds the same `rateFor`; the events query
  has `event_name`; the repairs query has `event_name` and `vendor_uuid`; the driver-name and the
  vendor queries return what they should (a driver with no `Users` row has no name row); loading
  and error include the two new queries; `earnings` equals `toEarnings(earningRows)`.
- `permissionPageData.test.ts` (changed): the new text of the row "Bleacher ROI" for the
  administrator and the accountant, and its description.
- e2e, written and not run (the user's rule): scenarios **S16 to S19** in
  `helpers/roiTests.ts`, so they run for the administrator and for the accountant. They use the
  fixtures of `roiFixtures.ts` and the year of each role.
  - **S16:** the bleacher of S5 (two payments of $1,947.50 on the 5th and the 20th of a month).
    In that month a click on its Revenue opens the modal: two rows, the 20th first, each with
    payment $1,947.50 and earned USD $1,947.50, the total $3,895.00 and the cell $3,895; Escape
    closes it.
  - **S17:** the bleacher of S6 (two completed trackers of $300 and a repair of $200). A click on
    its Costs: three rows, the types in the order of the days, the total $800.00 and the cell
    $800.
  - **S18:** a bleacher with nothing in the month: both modals say `Nothing in this period.`
  - **S19:** the CAD booking of S11 with the exchange-rate service blocked: the Revenue modal row
    shows the amounts in C$, the rate with an asterisk and the note about the fixed rate.

## 6. The same-commit updates (CLAUDE.md)

- **`permissionPageData.ts`, the row "Bleacher ROI":** the description gets one sentence, after
  "The table sorts by any column, both ways.", and the notes of the administrator and of the
  accountant gain one sentence each, after "Nothing on the tab changes data.". Nobody gains a right:
  the data of the list is what each of the two roles already reads. The sentences, word for word:
  - the description: `A click on the Revenue or the Costs of a bleacher opens a list of what the number is made of for the range: the payments, work trackers, repairs and GPS days.`
  - both notes: `A click on the Revenue or the Costs of a bleacher lists what the number is made of: the events and payments, the work trackers with their drivers, the repairs with their vendors, and the GPS days.`
- **`dataDictionary.ts`:** not touched; no number changes its meaning, and no column or table is
  new.
- **Plan:** D32 to D45, R14 to R21 and this spec in §2.

## 7. Not in this spec

A link from a row to the event, the work tracker or the repair; a pager, a search or a sort in the
modal; the price of the bleacher, the share of the payment or the event total in a row; how a
tracker's amount was worked out; a mark on a tracker that cost $0; the payments the numbers do not
count; Export to CSV of the modal; a modal for Profit, ROI or Margin; a modal on the page of a
bleacher or on a mobile layout of its own; a comparison with a previous period.

## 8. Definition of done

`npm run tc`, `npx vitest run` (the full run), Prettier on the touched files only. Playwright:
**SKIPPED** (S16 to S19 are written and not run: the user's rule). No browser check by me; the
user looks at the tab themself. Counted files: 14 (3 new, 11 changed).
