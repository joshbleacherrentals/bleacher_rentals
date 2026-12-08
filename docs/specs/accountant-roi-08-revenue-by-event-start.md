# Accountant ROI 08: revenue by the start of the event, not by payments

Status: **APPROVED and IMPLEMENTED 2026-12-08; D49 (the newest known rate for a future day) was
REPLACED on 2026-12-08 by [spec 09](accountant-roi-09-currency-switch.md): the rate is 1.37 on every
day.** 0 open decisions; D46 to D49 are the user's answers. Build order: **08**, after specs 01 to 07, which are implemented and committed. It
**replaces the payment rules** of spec 02 (D1, D5, R5, R6, R4), of spec 06 (D26, R4b, R6b) and the
payment rows of spec 07 (D33, D37, R15, R18). Plan: [accountant-roi-plan.md](accountant-roi-plan.md).
Branch: `q4-sprint-4-finance`.
Scope: every booked event earns the **full price of its bleachers on the day the event starts**,
whatever was paid. Payment history is not read at all. What a bleacher costs, the range, the
conversion to USD and the table do not change.

## 0. The feature in brief (the plan's context, shortened)

**The request (the team through the user, 2026-12-08, translated).** ROI should not use payment
history. It should just assume that every booked event will pay in full, so the most important
date is the event start date. Payment history is irrelevant.

**How we work.** Every spec runs in its own chat. Each spec exists twice: English in the
repository, and a full Ukrainian copy as an artifact that is not committed. The user takes every
decision; a question is asked, never guessed. A spec has no "readings to confirm". Code starts
only after the user writes "Approved" for this spec.

**Decisions this spec carries out (user, 2026-12-08).**

- **D46, the request.** No payment is read. Every event of R1 is assumed to be paid in full, and
  the day it earns on is its start date, `Events.event_start`.
- **D47, events that have not started count.** An event whose start date is after today earns like
  any other, on its start date. A range counts it when the range holds that date; All time (no end)
  holds every date, so All time includes the future. (Costs do not move: GPS still ends today, and
  trackers and repairs stay on their own days.)
- **D48, the currency of an event with no sales office is read from its address.** The sales office
  decides when the event has one (as before). With none: the province of the event's address, a
  Canadian province or territory gives CAD, anything else, or no address, gives USD. "Canadian" is
  the app's own rule `isCanadianProvince`, all 13 provinces and territories. This replaces D30 of
  the plan, which was "USD without an office" and was chosen only because payments in another
  currency were not counted; no payment is read any more.
- **D49, the rate of a future day.** A CAD amount on a day after the newest known rate is converted
  with that newest rate, as the converter already does (D6 and D9 of Dashboard & Analytics 03). The
  fixed 1.37 and the note about it stay for the case where the rate service is unavailable (D20,
  D22), nothing more.

**What follows from the answers (no new choice).**

- **Full means the whole price, without tax.** Each live bleacher earns N(type) of spec 02 R3: the
  price of its type after the discount. Tax is never revenue (D1 of the plan, unchanged). For an
  event with no line items it earns its equal part of the contract amount without tax (D27 to D29
  of spec 06, unchanged).
- **One day, not a period.** The whole amount lands on the start date; an event of several days is
  not spread (the user: the start date is the date).
- **Statuses stay.** Events with `booked` or `unsigned_changes` and `deleted = 0` (R1).
- **What is gone.** `PaymentHistory` is not read by the tab. The counting rule of payments
  (deleted, `succeeded`, currency), the share of the total, the refund and the overpayment have no
  effect on ROI any more. The total with tax (G) is not used.
- **An event with no readable start date earns nothing.** (Today every one of the 762 events has a
  date.) The day is `event_start` as it is stored, a `YYYY-MM-DD` date with no time zone, the same
  way a repair's `event_start` is read (spec 03). No Toronto conversion.
- **The Revenue modal lists events,** one row per event (spec 07 D33 and D37 no longer apply).
- **Texts.** The hint, the modal's column, the matrix row and the data dictionary rule are
  reworded (§2.4 to §2.6). Their wording is mine; the user reviews it with this spec.

**What the code and the data already have (researched 2026-12-08; the data is production, read
only).**

- `bleacherEarningRows` in `accountantRoi/utils/bleacherEarnings.ts` works per event: the prices
  (`eventPrices`) or the equal part of an event with no lines, the earners (live bleachers, each
  once), then one row per counted payment from `paymentShares`. This spec removes the last step and
  gives each earner one row on the start date.
- `useRoiRevenueData.ts` runs five queries (events, lines, assigned, payments, attached counts) and
  waits for `useOfficeCurrencies`. It reads the payments with `buildKpiPaymentsQuery`.
- The converter (`useCadUsdRates`) asks for the rates from the oldest CAD day to today, and
  `makeRateLookup` gives a day after the newest known day the newest rate; only a day before every
  known rate, or an unavailable service, gives the fixed 1.37.
- `isCanadianProvince` is in `quotesAndBookings/utils/canadianTaxRates.ts` and already decides the
  currency of an office with no QuickBooks currency (`resolveOfficeCurrency`).
- `Events.address_uuid` and `Addresses.state_province` are in `AppSchema.ts`, and the sync rules
  give accountants every address (the accountants bucket of `br_powersync`), so **no migration, no
  sync rule and no `AppSchema.ts` change**.
- **Data.** 762 events are booked (746) or have unsigned changes (16); every one has a start date
  (from 2025-05-02 to 2027-10-06); 83 of them start after today. 608 have no sales office, and 355
  of those have a contract amount above 0; 299 of the 608 have a Canadian address (Ontario 292,
  Québec 4 and Quebec 1, Newfoundland and Labrador 1, Nova Scotia 1) and every one has an address.
  154 have an office. EventLineItems carry their own `currency` column in production; the app does
  not use it for the event's currency, and this spec does not either.

## 1. The calculation (changes R4 to R7 and D5 of the plan)

Per event of R1, with R2 and R3 of spec 02 unchanged (the lines, the discount share d, the price of
a type N) and R4b and R7b of spec 06 unchanged for an event with no lines:

- **R22, the day.** The event's start date, `event_start`, as it is. With no date the event earns
  nothing.
- **R23, the earners and the amount.** As R7 and R7b: the live bleachers of `BleacherEvents`, each
  once. An event with lines: a bleacher earns N(its type), or 0 when it has no type or the event has
  no line of its type (D4). An event with no lines: each earns A / k, where A is the contract amount
  without tax (never below 0), k the number of distinct attached bleachers, deleted ones included
  (D28, D29). With the contract amount not above 0, or A = 0, or no live bleacher, nothing.
- **R24, earnings.** Each earner has **one earning**: its amount of R23, on the day of R22, in the
  currency of R25. No share, no payment, no refund. An event pays "in full" whatever its payments.
- **R25, the currency.** The event's sales office decides, through `pickEventCurrency` (USD when the
  office is not known). With no office id: CAD when the province of the event's address is
  Canadian by `isCanadianProvince`, else USD (D48).
- **R26, the rest is unchanged.** The range keeps an amount whose day is inside it, both ends
  included (R11). A CAD amount is converted with the rate of its day, the newest known rate for a
  day after it (D49), or 1.37 with the note when there is none (D20, D22).

## 2. Design

### 2.1 Contracts (locked)

Changes to the contracts of specs 02, 06 and 07. Everything not shown is as it was.

```ts
// accountantRoi/utils/bleacherEarnings.ts
export type RoiEarning = {
  bleacherId: string;
  day: string; // YYYY-MM-DD: the start date of the event (was: the Toronto day of a payment)
  currency: Currency;
  cents: number; // fractional; never negative now (no refunds)
};

// was: one row per counted payment and bleacher. Now: one row per event and live bleacher (R24).
export type RoiEarningRow = {
  bleacherId: string;
  eventId: string;
  eventName: string | null;
  day: string; // the start date
  currency: Currency;
  cents: number; // fractional; 0 allowed (no price for the bleacher's type)
};
// removed: paymentId, paymentCents

export type RoiEventRow = {
  id: string;
  event_name: string | null;
  event_start: string | null; // new
  address_state_province: string | null; // new: the province of the event's address (D48)
  sales_office_uuid: string | null;
  tax_percent: number | null;
  tax_amount_cents: number | null;
  contract_revenue_cents: number | null;
};

export type RevenueSources = {
  events: readonly RoiEventRow[];
  lines: readonly RoiLineRow[];
  assigned: readonly RoiAssignedBleacherRow[];
  attachedCounts: readonly RoiAttachedCountRow[];
  // removed: payments
};

// signatures do not change
export function bleacherEarningRows(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarningRow[];
export function toEarnings(rows: readonly RoiEarningRow[]): RoiEarning[]; // drops the rows of 0
export function bleacherEarnings(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarning[];
```

```ts
// accountantRoi/utils/roiEventCurrency.ts: new
export function roiEventCurrency(
  event: Pick<RoiEventRow, "sales_office_uuid" | "address_state_province">,
  currencyByOfficeId: ReadonlyMap<string, Currency>,
): Currency;
// an office id: pickEventCurrency(event.sales_office_uuid, currencyByOfficeId), unchanged
// no office id: isCanadianProvince(event.address_state_province) ? "CAD" : "USD"
```

```ts
// accountantRoi/utils/roiBreakdown.ts
export type RoiRevenueLine = {
  key: string; // the event id; unique within one bleacher
  eventName: string;
  day: string; // the start date
  currency: Currency;
  earnedCents: number; // in `currency`
  rate: number | null;
  usedFallback: boolean;
  usdCents: number;
};
// removed: paymentCents
```

`useRoiRevenueData()` returns the same four fields as before; `RoiBreakdownInputs`, `useRoiData`,
`roiNumbers`, `roiCurrency` and the cost code do not change.

### 2.2 Files

Changed (5 counted):

- `src/features/accountantRoi/utils/bleacherEarnings.ts`: drops the payment step; one row per earner
  on the start date; the contracts of §2.1.
- `src/features/accountantRoi/hooks/useRoiRevenueData.ts`: four queries instead of five (the
  payments query and its loading and error states go); the events query also reads `event_start`
  and the province of the address; `currencyOf` is `roiEventCurrency`.
- `src/features/accountantRoi/utils/roiBreakdown.ts`: a Revenue row is an event (§2.5, R18).
- `src/features/accountantRoi/components/RoiBreakdownModal.tsx`: the Revenue columns (§2.5).
- `src/features/accountantRoi/components/RoiTable.tsx`: the text of `REVENUE_HINT` (§2.4).

New (1 counted): `src/features/accountantRoi/utils/roiEventCurrency.ts`.

Deleted (1 counted): `src/features/accountantRoi/utils/paymentShares.ts` and its test. Only
`bleacherEarnings.ts` imports it, and two tests (`bleacherEarnings.test.ts`, `roiBreakdown.test.ts`)
that are rewritten here (checked 2026-12-08).

Reused as they are, not edited: `eventPrices`, `lineCategory`, `eventSubtotalCents`,
`pickEventCurrency`, `isCanadianProvince`, `useOfficeCurrencies`, `useCadUsdRates`, `roiNumbers`,
`roiCurrency`, all cost code. `buildKpiPaymentsQuery` stays where it is (the KPI tab uses it); the
ROI tab stops importing it.

Not counted: the tests, the e2e files, `permissionPageData.ts`, `dataDictionary.ts`, §3 of spec 05,
the Status lines of specs 02, 06 and 07, and the plan.

Total: 7 counted files (5 changed, 1 new, 1 deleted), one logic.

### 2.3 Data (PowerSync, `expect<T>()` on every query)

No migration, no sync rule, no `AppSchema.ts` change.

- **Events:** `buildRoiEventsQuery` selects from `Events as e` left-joined to `Addresses as a` on
  `a.id = e.address_uuid`: `e.id as id`, `e.event_name`, `e.event_start`,
  `a.state_province as address_state_province`, `e.sales_office_uuid`, `e.tax_percent`,
  `e.tax_amount_cents`, `e.contract_revenue_cents`, where
  `e.event_status in ('booked', 'unsigned_changes')` and `e.deleted = 0`. The left join keeps an
  event with no address.
- **Lines, assigned bleachers, attached counts:** unchanged.
- **Payments:** no longer read.
- **Currencies:** `useOfficeCurrencies()` stays: the office of an event still decides. Until the
  office currencies have loaded an event with an office reads as USD, so that moment counts as
  loading, as before.

The earnings do not depend on the range, so a new range never runs `bleacherEarningRows` again. The
queries are PowerSync watchers: a changed start date, status, line or bleacher moves the earnings at
once. A changed payment moves nothing.

### 2.4 The text of the Revenue hint

`REVENUE_HINT` in `RoiTable.tsx` becomes:

> What the bookings are expected to bring, counted in full on the day each booking starts. Every
> booking that is booked or has unsigned changes counts, whether it has been paid or not; payments
> are not used. Each bleacher of a booking earns the price of its type after the discount, without
> tax. A booking with no line items has no prices: its contract amount without tax is shared
> equally over all the bleachers attached to it, deleted ones included.

The same text replaces the "Revenue (i)" text in §3 of [spec 05](accountant-roi-05-tab.md) and the
pinned text in `RoiTab.test.tsx`, so the repository has one text.

### 2.5 The Revenue modal

A Revenue row is an event the bleacher is attached to (R15 of spec 07, changed): every event of R1
on which the bleacher is one of the live attached bleachers, whose start date is inside the range of
the tab. The row has the event, its start date and what the bleacher earns from it in the event's
currency. A bleacher that earns nothing from the event (no type, or no line of its type) still has
its row, of 0 (D35 stays). No payment is listed or mentioned.

- **Columns:** Event, Starts on, Earned, Rate, Earned USD. The "Payment" column is removed; "Paid
  on" becomes "Starts on". "Earned" shows the CAD amount of a CAD row and a dash on a USD row, as
  now; Rate and the `*` mark are as now.
- **Order (R18 changed):** the start date, the latest first; on one day the event name, then the
  event id.
- **No mark for a future event** (D47): it is a row like any other. D35, D36, D39 to D42 stand.
- **The total** of the list is the Revenue of the cell, to the last float digit (R19).

### 2.6 The same-commit updates (CLAUDE.md)

- **`permissionPageData.ts`**, the row "Bleacher ROI": no role reads or does anything new, but the
  texts say "money received" and "payments". Reworded: "Revenue is what each booked event is
  expected to bring, counted in full on the day the event starts, shared over its bleachers"; "a
  list of what the number is made of for the range: the events, work trackers, repairs and GPS
  days"; "The numbers follow the events, work trackers and repairs as they are now"; and in the
  admin and accountant notes "the events and payments" becomes "the events".
- **`dataDictionary.ts`**, the rule "Bleacher ROI (Accountant ROI tab)": its REVENUE paragraph is
  rewritten: no payment is read; every event with `event_status` 'booked' or 'unsigned_changes' and
  `deleted = false` is assumed paid in full; each live bleacher of the event earns the price of its
  type after the discount (without tax) on `Events.event_start`, however far in the future; an event
  with no line items shares its contract amount without tax equally over all its attached bleachers;
  the currency is the sales office's, and with no office the province of the event's address
  (Canadian = CAD, else USD). The text about payments, refunds and overpayments is removed. Its
  `source` files already include `bleacherEarnings.ts`; `roiEventCurrency.ts` is added.
- **Status lines** of specs 02, 06 and 07 and the plan: a line saying that the payment parts are
  replaced by spec 08. The plan gets D46 to D49 (§2 of the plan lists spec 08).

## 3. Worked examples (computed with a tool on 2026-12-08; they are the first tests)

All in cents.

- **E27 (D46, the price on the start date).** Lines 4,100 × 2, 3,100 × 5, 2,200 × 4 (dollars), a
  discount line of −162,500 (5%), 8% tax; one 15-row, one 10-row and one 7-row bleacher attached;
  `event_start` 2026-11-10; no payment at all. The three bleachers earn 389,500, 294,500 and
  209,000 on 2026-11-10; together 893,000.
- **E28 (payments are irrelevant).** The event of E27 with a payment of 1,667,250, a second one that
  is deleted, and a refund of −500,000: the earnings are exactly those of E27.
- **E29 (a discount by amount).** The same lines with a discount line of −90,000: d = 0.02769231 and
  the earnings are 398,646.15, 301,415.38 and 213,907.69; together 913,969.23.
- **E30 (no lines, tax).** No lines, a contract amount of 3,334,500 with `tax_amount_cents` of
  247,000 and three live bleachers: A = 3,087,500 and each bleacher earns 1,029,166.67 on the start
  date.
- **E31 (no lines, tax by percent).** A contract amount of 1,130,000, `tax_percent` 13, no
  `tax_amount_cents`: the tax is 130,000 and A = 1,000,000; two bleachers earn 500,000 each.
- **E32 (D29 stays).** A contract amount of 3,000,000, no tax, three bleachers attached and one of
  them deleted: the two live ones earn 1,000,000 each; the third part goes to nobody.
- **E33 (nothing to share).** An event with lines and no bleacher attached, an event with no lines
  and a contract amount of 0, 1 or less, only deleted bleachers attached, a tax larger than the
  contract amount: no earnings. A bleacher of a type with no line in the event earns 0 and has no
  earning (a row of 0 in the modal list, D4).
- **E34 (D47, the future).** Today is 2026-12-08, an event starts 2027-03-01 and earns on
  2027-03-01. The range 2026-01-01 to 2026-12-31 does not hold it; All time and 2027-01-01 to
  2027-12-31 do. The start date on a range's last day or first day counts (both ends included).
- **E35 (D48, the currency).** An event with an office whose currency is USD and an address in
  Ontario: USD (the office wins). No office, province "Ontario", "Québec", "Quebec", "ON" or "Nova
  Scotia": CAD. No office, "Texas": USD. No office and no address: USD. An office id that is not
  in the office list: USD (as `pickEventCurrency`).
- **E36 (D49, the rate).** A CAD event starting 2027-03-01 with the newest known rate 0.7300 (of
  2026-12-05): converted with 0.7300, no `*` and no note. With the rate service unavailable: 1.37
  and the note.
- **E37 (the start date moves).** Changing `event_start` from 2026-11-10 to 2026-12-20 moves the
  earnings of all its bleachers to 2026-12-20 at once; leaving `booked` (lost, deleted) removes
  them at once.
- **E38 (no readable start date).** `event_start` null or empty: the event earns nothing.
- **E39 (a bleacher on two events).** It earns from each, on each start date; listed twice in one
  event it earns once.

## 4. Edge cases and errors

- **The numbers jump on the day this ships.** Today only events with recorded payments earn; after
  this, all 762 events earn, 83 of them in the future. Nothing is stored, so nothing needs a
  migration or a cleanup.
- **All time now holds future revenue and costs up to today only** (D47). A bleacher's ROI over All
  time counts bookings of 2027 against costs that end today; this is the user's choice and the
  screen does not mark it.
- **A booking changes status or loses its bleachers:** the earnings move or leave at once (live
  queries).
- **A multi-day event** earns on its first day only.
- **Overpayments, refunds, deleted or failed payments, a payment in another currency, an unsigned
  contract with no payment:** no effect.
- **An event with an office and an address in another country:** the office decides.
- **Parts are exact.** A part is a fractional number of cents and nothing is rounded (D16).
- **Sync, offline, auth.** As in spec 02: local data, `isLoading` while anything loads, no new
  server route. Accountants already read Events, EventLineItems, BleacherEvents, Bleachers,
  Addresses and SalesOffices.

## 5. Tests (first, in this order)

- `roiEventCurrency.test.ts` (new): E35 and the no-address, blank and null cases.
- `bleacherEarnings.test.ts` (changed): the payment tests go; new tests for E27 to E33, E37 to E39
  and: two events sharing a bleacher, `unsigned_changes` counts, a null and an empty start date,
  each row has the event id and name, `toEarnings` drops only the rows of 0, a payment never changes
  anything (the sources have no payments).
- `paymentShares.test.ts`: deleted with the file.
- `useRoiRevenueData.test.tsx` (changed): the four queries on SQLite; the events query returns
  `event_start` and the province, keeps an event with no address, and still applies R1; no payment
  query; loading and error without it.
- `roiBreakdown.test.ts` (changed): a row per event, the order of R18, a zero row, the range by the
  start date, the total equals the cell (R19) on E27, E29, E30 and a CAD case (E36).
- `RoiBreakdownModal.test.tsx`, `RoiTable.test.tsx`, `RoiTab.test.tsx` (changed): the new columns,
  the new hint text.
- `roiNumbers.test.ts`, `useRoiData.test.tsx`: changed only where they build `RoiEarning` or
  `RoiEarningRow` with the old fields.
- `dataDictionary.test.ts` and the matrix test: changed only if they pin the old text.
- e2e, written and not run (the user's rule), in `roi.accountant.spec.ts` and `roiTests.ts` with
  the fixtures of `roiFixtures.ts`: the `payments` option leaves the booking fixture and a
  `startDay` takes its place; **S5, S6, S7, S8, S10, S11, S15, S16, S17, S19** (everything that
  recorded a payment) are rewritten for a booked event on a start date; new **S20** (a booking that
  starts after today is in All time and not in a past range) and **S21** (a CAD-province booking
  with no office shows C$ in the Revenue modal).

## 6. Not in this spec

A way to see which bookings are paid; a mark or a note on a future or an unpaid event; a revenue
spread over the days of an event; a different amount for an unsigned booking; a cap on how far in
the future an event counts; reading the currency of the line items; the receivables list and the
Billing tab; the 227 events with bleachers and no contract amount and the 13 with an amount and no
live bleacher (they earn nothing, as before); costs, GPS, the range and the table.

## 7. Definition of done

`npm run tc`, `npx vitest run` (the full run), Prettier on the touched files only. Playwright:
**SKIPPED** (written, not run: the user's rule). The column test of the data dictionary is not
affected (no column changes). No browser check unless the user asks: the numbers change for every booked event, so the user looks at
the tab themselves. Counted files: 7 (5 changed, 1 new, 1 deleted).
