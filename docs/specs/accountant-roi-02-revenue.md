# Accountant ROI 02: what a bleacher earns

Status: **APPROVED and IMPLEMENTED 2026-12-01; the payment rules (D1 on payments and shares, D5, R4 to
R6) were REPLACED on 2026-12-08 by [spec 08](accountant-roi-08-revenue-by-event-start.md): no
payment is read, an event earns on its start date.** 0 open decisions; D1 to D5 are the user's
answers. Build order: **02 of 05**. Needs: nothing. Needed by: spec 04. Plan:
[accountant-roi-plan.md](accountant-roi-plan.md). Branch: `q4-sprint-4-finance`.
Scope: pure functions and one hook that turn events, line items, assigned bleachers and payments
into **earnings per bleacher, each with a day and a currency**. Nothing is shown to a user.

## 0. The feature in brief (the plan's context, shortened)

**The request (user, 2026-12-01, translated).** A new last tab on the Accountant page, ROI: a list
of bleachers with their ROI and margin for a date range. Revenue rules of the request: only events
with the status booked and unsigned changes count; revenue counts only when a payment has arrived
(a `PaymentHistory` row with the status `succeeded`; a deleted row changes the revenue); the
discount is already taken off the bleacher price as a percentage, so the revenue of one bleacher
from an event is the price of its type after that percentage. The whole request, the formula with
the user's example and all 25 decisions are in the plan (§0).

**How we work.** Every spec runs in its own chat. Each spec exists twice: English in the
repository, and a full Ukrainian copy as an artifact that is not committed. The user takes every
decision; a question is asked, never guessed. A spec has no "readings to confirm". Code starts
only after the user writes "Approved" for this spec.

**Decisions this spec carries out.**

- **D1, the rules of 2026-11-13 stand.** A payment is a `PaymentHistory` row that is not deleted,
  has the status `succeeded` and is in the event's currency; a negative row counts with its sign.
  A payment earns a share of the price of each bleacher of the event: the payment divided by the
  event total with tax, so tax is never revenue, and half paid is half earned. The money earned
  stops at 100% of the total: an overpayment earns nothing. Each payment counts on the day of its
  own `paid_at`. Nothing is stored: a changed event or a deleted payment changes past days at
  once.
- **D2, the discount share.** The discount comes off all the lines of the event, bleachers and
  services together, so d is the discount divided by the sum of all lines that are not discounts.
- **D3, two lines of one type with different prices.** The bleachers of that type get the average:
  the sum of the line totals divided by the sum of the quantities.
- **D4, bleachers and lines that do not match.** A bleacher earns the price of its type when the
  event has a line of that type; a bleacher whose type has no line earns 0; a second bleacher of a
  type whose line is for one earns the price as well; the share of a missing bleacher goes to
  nobody.
- **D5, the day of a payment.** The Toronto day of its `paid_at`, as on the KPI tab.

**What the code already has (researched 2026-12-01).**

- `eventTotalCents(lineTotalCents, event)` in `quotesAndBookings/utils/accountsReceivable.ts` gives
  the event total with tax, the G of the plan. `inferCategory` in
  `quotesAndBookings/db/fetchLineItems.ts` sorts a line into bleachers, discounts or custom
  service. `pickEventCurrency` and `useOfficeCurrencies` give an event's currency.
- `allocatePayments` in `quotesAndBookings/utils/allocatePayments.ts` is "the one place that
  decides" which payments count: it marks each payment `excluded` as `deleted`, `status` or
  `currency`, and returns them in the order they arrived (`paid_at`, else `created_at`, ties by
  `created_at`, then `id`). Called with an empty schedule it gives that list and nothing else.
- `torontoDay` and `toEpochMs` in `accountantKpi/utils/collectionDays.ts` and `allocatePayments.ts`
  read both timestamp shapes of the app. `buildKpiPaymentsQuery` in
  `accountantKpi/hooks/useKpiData.ts` already reads the nine payment columns. `toAllocatablePayment`
  exists as a private copy in three files; this spec makes a fourth private copy rather than
  edit three files that are not part of the series.
- Sync: Events, EventLineItems, BleacherEvents, Bleachers, PaymentHistory and SalesOffices all
  reach accountants and admins today. No migration, no sync rule and no `AppSchema.ts` change.
- Data (production, 2026-12-01, read only): 751 sold events, 103 with live payments; 102 of those
  have bleacher lines, 99 have bleachers assigned, 4 have no bleacher at all. Among them 16 line
  groups have fewer bleachers than the line, 5 bleachers have no line of their type, 1 group has
  more. 12 groups of a type have two or more lines, 10 with different prices.

## 1. The calculation (R1 to R7 of the plan)

Per event, in this order. Everything is a plain number; cents are fractional and nothing is
rounded (D16 of the plan).

- **R1, events.** `event_status` is `booked` or `unsigned_changes` and `deleted = 0`.
- **R2, lines.** The event's non-deleted lines; the category of each from `inferCategory`.
- **R3, the price of a type.**
  - A line's total is `coalesce(quantity, 1) × coalesce(value_cents, 0)`.
  - `lineTotalCents` is the sum of the totals of all lines, discounts included.
  - The base is the sum of the totals of the bleacher lines and the service lines. D is minus the
    sum of the totals of the discount lines. d = D / base limited to 0..1, and 0 when the base is
    not above 0.
  - For each type with at least one bleacher line: P is the sum of the totals of its lines divided
    by the sum of their quantities (a line with no quantity counts as 1; a type whose quantities
    add up to 0 has no price). N(type) = P × (1 − d).
- **R4, the total.** G = `eventTotalCents(lineTotalCents, event)`, never below 0. With G = 0 the
  event earns nothing.
- **R5, counted payments.** The payments of the event, run through `allocatePayments` with an empty
  schedule and the event's currency; the counted ones are those with `excluded === null`, in the
  order it returns. A payment whose day cannot be read (no readable `paid_at` and no readable
  `created_at`) is dropped.
- **R6, earnings.** paid(i) is the sum of the counted payments up to and including payment i;
  share(i) = paid(i) / G limited to 0..1, share(0) = 0. Payment i gives each earning bleacher
  N(type) × (share(i) − share(i−1)), on the Toronto day of payment i (`paid_at`, else `created_at`),
  in the event's currency.
- **R7, which bleachers.** The live bleachers of `BleacherEvents` of the event, each counted once
  per event (a repeated row is ignored). A bleacher earns when N has a price for its type; a
  bleacher with no type, or a type with no line, earns nothing. Every bleacher of a priced type
  earns N, however many there are (D4).

## 2. Design

### 2.1 Contracts (locked)

```ts
// accountantRoi/utils/eventPrices.ts
export type RoiLineRow = {
  event_uuid: string | null;
  bleacher_type_uuid: string | null;
  quantity: number | null;
  value_cents: number | null;
};

export type EventPrices = {
  /** N(type) in cents, fractional, for every type that has a priced bleacher line (R3). */
  priceByType: ReadonlyMap<string, number>;
  /** The sum of quantity × value of every line, discounts included (R3, input of R4). */
  lineTotalCents: number;
};

export function eventPrices(lines: readonly RoiLineRow[]): EventPrices;
```

```ts
// accountantRoi/utils/paymentShares.ts
export type RoiPaymentRow = ReceivablePaymentRow; // from accountsReceivable.ts

export type PaymentShare = {
  paymentId: string;
  day: string; // YYYY-MM-DD, Toronto
  /** share(i) − share(i−1): positive for money in, negative for a refund (R6). */
  deltaShare: number;
};

export function paymentShares(
  payments: readonly RoiPaymentRow[],
  totalCents: number, // G
  currency: Currency,
): PaymentShare[];
```

```ts
// accountantRoi/utils/bleacherEarnings.ts
export type RoiEarning = {
  bleacherId: string;
  day: string; // YYYY-MM-DD, Toronto
  currency: Currency; // the event's currency
  cents: number; // fractional, negative for a refund
};

export type RoiEventRow = {
  id: string;
  sales_office_uuid: string | null;
  tax_percent: number | null;
  tax_amount_cents: number | null;
};

export type RoiAssignedBleacherRow = {
  event_uuid: string | null;
  bleacher_uuid: string;
  bleacher_type_uuid: string | null;
};

export type RevenueSources = {
  events: readonly RoiEventRow[]; // R1 already applied by the query
  lines: readonly RoiLineRow[];
  assigned: readonly RoiAssignedBleacherRow[]; // live bleachers only
  payments: readonly RoiPaymentRow[];
};

export function bleacherEarnings(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarning[];
```

```ts
// accountantRoi/hooks/useRoiRevenueData.ts
export function useRoiRevenueData(): {
  earnings: RoiEarning[] | undefined; // undefined while loading or after an error
  isLoading: boolean;
  error: Error | undefined;
};
```

`Currency` is the type of `quotesAndBookings/types/quoteTypes`. `paymentShares` returns an entry for
every counted payment with a readable day, including the ones whose `deltaShare` is 0 (an
overpayment), so the tests can see them; `bleacherEarnings` drops the zero ones.

### 2.2 Files

New (5 counted):

- `src/features/accountantRoi/utils/eventPrices.ts`: R2 and R3.
- `src/features/accountantRoi/utils/paymentShares.ts`: R5 and R6, with the private
  `toAllocatablePayment`.
- `src/features/accountantRoi/utils/bleacherEarnings.ts`: R1 (the types), R4 and R7, and the
  composition of the two functions above per event.
- `src/features/accountantRoi/hooks/useRoiRevenueData.ts`: the four queries of §2.3 and the
  currency; the memoised `bleacherEarnings`.
- `src/features/accountantRoi/utils/lineCategory.ts` **only if needed**: `inferCategory` lives in a
  file that imports the database (`fetchLineItems.ts`). If importing it drags the database provider
  into a pure test, `inferCategory` moves unchanged into this small file, and `fetchLineItems.ts`
  re-exports it, so no other import changes. If the import is harmless, this file is not made.

Reused as they are, not edited: `eventTotalCents`, `allocatePayments`, `pickEventCurrency`,
`useOfficeCurrencies`, `torontoDay`, `buildKpiPaymentsQuery`. At most 5 counted files, as planned.

### 2.3 Data (PowerSync, one reactive query each, `expect<T>()` on all)

No migration, no `AppSchema.ts` change. Reads go through `db` and `useTypedQuery`.

- **Events:** `id`, `sales_office_uuid`, `tax_percent`, `tax_amount_cents` where
  `event_status in ('booked', 'unsigned_changes')` and `deleted = 0` (R1).
- **Lines:** `event_uuid`, `bleacher_type_uuid`, `quantity`, `value_cents` of `EventLineItems` where
  `deleted = 0`. One row per line, not a sum: the types need them. The browser groups them by
  event.
- **Assigned bleachers:** `BleacherEvents` joined to `Bleachers` on `bleacher_uuid`, where
  `Bleachers.deleted = 0`; the columns are `event_uuid`, `bleacher_uuid` and the bleacher's
  `bleacher_type_uuid`. A deleted bleacher is not in the result (D13 of the plan).
- **Payments:** `buildKpiPaymentsQuery()`, the nine columns, deleted payments included: the
  counting rule decides.
- **Currencies:** `useOfficeCurrencies()`. Until the office currencies have loaded, every event
  reads as USD and would drop the payments of a Canadian one, so that moment counts as loading.

The rows are grouped by event in the browser and `bleacherEarnings` runs once per change of the
data. It does not depend on the date range, so a new range never runs it again.

## 3. Worked examples (computed with a tool on 2026-12-01; they are the first tests)

- **E1.** Lines 4,100 × 2, 3,100 × 5, 2,200 × 4 and a discount line of −162,500 cents (5%): d =
  0.05, `priceByType` = 389,500 | 294,500 | 209,000 cents; with 8% tax, G = 3,334,500 cents.
- **E2.** The same lines with a discount line of −90,000 cents: d = 0.02769231 and N = 398,646.15 |
  301,415.38 | 213,907.69 cents.
- **E3 (D2).** The same lines, one service line of 100,000 cents, a discount line of −167,500: d =
  0.05 and N = 389,500 | 294,500 | 209,000.
- **E4 (D3).** 10 Row × 2 at 3,100 and 10 Row × 1 at 2,800 (in dollars): P = 3,000.
- **E5 (D1, R6).** The event of E1, one 15-row bleacher, no other. Payments 1,667,250 cents, then
  1,667,250, then 100,000, then −500,000 (a refund). The `deltaShare` values are 0.5, 0.5, 0 and
  −0.11995801 (−4,000 / 33,345); the earnings are 194,750, 194,750, 0 and −46,723.65 cents.
- **E6 (D4).** Lines 10 Row × 2 at 3,100 and 7 Row × 1 at 2,200; assigned one 10-row, one 7-row,
  one 15-row; the event paid in full with no discount: earnings 3,100.00, 2,200.00 and none for
  the 15-row; 5,300 of the lines' 8,400 reach a bleacher.
- **E7 (R7).** A bleacher listed twice in one event earns once. A deleted bleacher is not in
  `assigned`, so it earns nothing.
- **E8 (R5).** A deleted payment, a payment in another currency and a payment that is not
  `succeeded` earn nothing and do not move the share of the others.
- **E9 (D5).** A payment with `paid_at` `2026-11-10T03:00:00Z` lands on `2026-11-09`; one in the
  local database's shape, `2026-11-10 03:00:00+00`, lands on the same day.

## 4. Edge cases and errors

- **G is 0** (no lines, or lines that add up to 0): no earnings, however many payments.
- **No bleacher line** (the 611 sold events with none): no price, no earnings, whatever was paid.
- **No bleacher assigned** (4 paid events today): the money goes to nobody.
- **A discount larger than the lines** or a negative base: d is limited to 0..1 (a price never
  turns negative by discount).
- **A bleacher line with a negative value:** `inferCategory` calls it a bleacher, so it is a
  bleacher line with a negative price; nothing special is done.
- **A payment with a null amount:** counts as 0.
- **A payment with no readable time:** dropped (R5).
- **Overpayment:** the share stops at 1 and the surplus earns nothing. A later refund first takes
  the surplus back without moving the share, and only the rest lowers it (E5: a refund of 5,000
  after an overpayment of 1,000 lowers the share by 4,000 / 33,345).
- **An event that leaves `booked` or `unsigned_changes`** (lost, deleted): its earnings leave at
  once (D1).
- **Sync and offline.** The numbers come from the local database, so they work offline with the
  last synced data. While anything loads the hook returns `isLoading`, never an empty result.
- **Auth.** No new server route. The data a role reads is what its sync rules and database
  policies already give it.

## 5. Tests (first, in this order)

`eventPrices.test.ts` (E1 to E4, a discount larger than the lines, a type with quantities that add
up to 0, a null quantity, a null value); `paymentShares.test.ts` (E5, E8, E9, an unreadable time,
G = 0, a currency different from the event's, the order of two payments with the same time);
`bleacherEarnings.test.ts` (E6, E7, the events that earn nothing, a deleted event, two events
sharing a bleacher, Canadian and US events side by side, the currency of each earning);
`useRoiRevenueData.test.tsx` (the four queries run on SQLite: R1 statuses, `deleted`, the join that
leaves out a deleted bleacher; loading, error and currency states). If `lineCategory.ts` is made,
its test is a copy of the existing `inferCategory` cases.

## 6. Not in this spec

The date range, the currency conversion, costs, ROI and margin (spec 04), the list (spec 05), any
screen. `dataDictionary.ts` and `permissionPageData.ts` are not touched: no screen yet and no role
gains anything (the data dictionary rule for ROI comes with spec 05).

## 7. Definition of done

`npm run tc`, `npx vitest run` (the full run), Prettier on the touched files only. Playwright:
**SKIPPED**, there is no screen. No browser check: nothing is shown.
