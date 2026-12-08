# Accountant ROI 06: events with no line items

Status: **APPROVED and IMPLEMENTED 2026-12-02; D26 (payments decide when) and D30 (the currency
stays as it is) were REPLACED on 2026-12-08 by [spec 08](accountant-roi-08-revenue-by-event-start.md);
D27 to D29 and D31 stand, with the whole amount earned on the start date.** 0 open decisions; D26 to
D31 are the user's answers. Build order: **06**, after specs 01 to 05, which are implemented and committed. It
**changes** three files of those specs: `bleacherEarnings.ts` and `useRoiRevenueData.ts` of spec 02
(one contract of spec 02 grows by a field and a list) and the Revenue hint of spec 05. Plan:
[accountant-roi-plan.md](accountant-roi-plan.md). Branch: `q4-sprint-4-finance`.
Scope: an event with **no line items at all** but with bleachers attached earns money for those
bleachers as its payments arrive: the contract amount without tax is shared equally over the
attached bleachers. Everything else about revenue stays as spec 02 made it. The screen changes in
one sentence of one hint.

## 0. The feature in brief (the plan's context, shortened)

**The request (user, 2026-12-02, translated).** The five specs are implemented, but the numbers come
out inexact, because many events that have already ended have no line items, yet have bleachers
attached. Create a new additional spec that also counts what the bleachers earn when an event has
no line items but has bleachers attached. The user's file `invoices_booked_finished.csv` counts the
booked and finished invoices: 640 in USD, 33 of them with line items, and 17 in CAD, 14 of them with
line items. The tab itself, its revenue rules and all 25 earlier decisions are in the plan (§0).

**How we work.** Every spec runs in its own chat. Each spec exists twice: English in the
repository, and a full Ukrainian copy as an artifact that is not committed. The user takes every
decision; a question is asked, never guessed. A spec has no "readings to confirm". Code starts
only after the user writes "Approved" for this spec.

**Decisions this spec carries out (user, 2026-12-02).**

- **D26, payments still decide when.** An event with no line items has no day on which it earns by
  itself. The user: such events do not count until the accountants fill them in with their payment
  history. So it earns as every other event does: when a payment arrives, on the day of the
  payment (D1 and D5 of the plan). Until payments are entered it earns 0, as before.
- **D27, the whole contract amount.** What is shared is the whole contract amount without tax. (In
  the events that have lines, the bleacher lines are 99.1% of all lines in USD and 99.5% in CAD,
  the rest are services.)
- **D28, equally.** The amount is shared equally over the bleachers attached to the event,
  whatever their type or seats. (Prices by type cannot be used: no such event has an event type,
  and accountants do not receive the `Prices` table.)
- **D29, deleted bleachers count in the share.** One equal part is the amount divided by all the
  bleachers attached to the event, deleted ones included. A deleted bleacher is not in the list
  (D13), so its part goes to nobody, as the part of a missing bleacher does in D4.
- **D30, the currency stays as it is.** An event's currency comes from its sales office, and is
  USD without one (D20 of the plan, `pickEventCurrency`). Nothing is read from the address. The
  user's decision: ideally the accountants first give these events a sales office and then record
  the payments, and the spec assumes that; that data work is not part of this spec. (The user
  first chose "the currency by the address". Then it was found that the Record Payment dialog
  saves USD for an event with no office and that a payment in a currency other than the event's is
  not counted, and the user chose this instead.)
- **D31, only the hint changes.** The Revenue hint gets one more sentence. There is no mark on the
  rows and no note under the table.

**What follows from the answers (no new choice).**

- "No line items" means no non-deleted line at all. An event with a single line of any kind
  follows spec 02 unchanged.
- The total that payments are measured against is the contract amount with tax,
  `contract_revenue_cents` (the grand total, as the data dictionary says). Tax is not revenue (D1),
  so the amount that is shared is the contract amount minus its tax, as `eventSubtotalCents` works
  it out: `tax_amount_cents`, else the tax backed out of the total with `tax_percent`, else 0.
- An event whose contract amount is empty, 0 or negative earns nothing, as G = 0 does in spec 02.
- The statuses of R1, the counted payments of R5, the share of R6 and the Toronto day are spec 02's,
  unchanged.

**What the code and the data already have (researched 2026-12-02; the data is production, read
only).**

- `bleacherEarnings` skips an event whose lines give no price (`priceByType.size === 0`), so an
  event with no lines earns nothing even when it has payments. `eventTotalCents` of an event with no
  lines is only its tax, so its G is 0 there.
- `eventSubtotalCents` and `eventTaxCents` in `quotesAndBookings/utils/eventAmounts.ts` give the
  contract amount without tax. They are the functions the quotes list uses.
- `buildRoiAssignedQuery` joins `BleacherEvents` to `Bleachers` and leaves deleted bleachers out,
  so it cannot give the count of D29. `BleacherEvents`, `Bleachers` and `Events` all reach
  accountants; `contract_revenue_cents` is a column of `Events`.
- The Billing tab's `+ Record Payment` button needs no payment schedule: a payment with no
  installment is saved as unapplied, in the currency of the event, with the date the user types as
  `paid_at`.
- **Data.** 341 events are booked (none is `unsigned_changes`), have no line item, have a contract
  amount above 0 (3,211,329 in all, USD and CAD together) and have live bleachers attached.
  **None has a payment row, a payment schedule, a tax, a sales office or an event type.** All end
  between 2026-01-01 and 2027-09-21, and 340 of them have ended. 136 have an address in Ontario or
  Québec (1,182,869 of the amount). 138 have one bleacher attached, 78 two, 91 three to five and 34
  six or more (16 at most). 74 have more than one type. 50 have a deleted bleacher attached (92
  attachments in all). Outside this spec: 227 events have bleachers and no contract amount, 13 have
  an amount and no live bleacher.

## 1. The calculation (added to R1 to R7 of the plan)

For an event of R1 that has no non-deleted line items:

- **R4b, the total and the amount.** G = `contract_revenue_cents`. With G not above 0 the event
  earns nothing. The amount is A = G minus the tax of the event, never below 0. With A = 0 the
  event earns nothing.
- **R7b, the parts.** k is the number of distinct bleachers attached to the event, deleted ones
  included (D29). With k = 0 the event earns nothing. Each attached bleacher has one part,
  A / k, whatever its type (D28). The earners are the live attached bleachers, each once; the part
  of a deleted bleacher is earned by nobody.
- **R6b, earnings.** share(i) is as in R6: paid(i) / G limited to 0..1, from `paymentShares` called
  with this G. Payment i gives each earner (A / k) × (share(i) − share(i−1)) on the Toronto day of
  the payment, in the event's currency. A refund earns a negative amount, and the money earned
  stops at 100%.

An event paid in full earns A in all. The part of a payment that pays the tax earns nothing.

## 2. Design

### 2.1 Contracts (locked)

Spec 02's contracts grow in three places, and nothing is removed or renamed: one field in
`RoiEventRow`, one list in `RevenueSources` and one query builder in the hook.

```ts
// accountantRoi/utils/bleacherEarnings.ts
export type RoiEventRow = {
  id: string;
  sales_office_uuid: string | null;
  tax_percent: number | null;
  tax_amount_cents: number | null;
  contract_revenue_cents: number | null; // new: G of an event with no line items
};

// new
export type RoiAttachedCountRow = {
  event_uuid: string | null;
  /** Distinct bleachers attached to the event, deleted ones included (D29). */
  attached_count: number;
};

export type RevenueSources = {
  events: readonly RoiEventRow[]; // R1 already applied by the query
  lines: readonly RoiLineRow[];
  assigned: readonly RoiAssignedBleacherRow[]; // live bleachers only
  payments: readonly RoiPaymentRow[];
  attachedCounts: readonly RoiAttachedCountRow[]; // new
};

// the signature does not change
export function bleacherEarnings(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarning[];
```

```ts
// accountantRoi/hooks/useRoiRevenueData.ts
export function buildRoiEventsQuery(); // also selects contract_revenue_cents
export function buildRoiAttachedQuery(); // new
export function useRoiRevenueData(); // the result does not change
```

`RoiEarning`, `eventPrices` and `paymentShares` do not change. k is the larger of `attached_count`
and the number of live earners: the two come from separate queries, and this keeps a moment between
them from earning more than the amount.

### 2.2 Files

Changed (3 counted), no new file:

- `src/features/accountantRoi/utils/bleacherEarnings.ts`: the branch of R4b to R6b for an event
  with no lines, taken before the check that skips an event with no price.
- `src/features/accountantRoi/hooks/useRoiRevenueData.ts`: the new column, the new query, the
  fifth query in the loading and error states.
- `src/features/accountantRoi/components/RoiTable.tsx`: the text of `REVENUE_HINT` (§2.4).

Reused as they are, not edited: `eventSubtotalCents`, `paymentShares`, `eventPrices`,
`pickEventCurrency`.

Not counted: the tests, the e2e scenario, `dataDictionary.ts` and its test, §3 of spec 05 and the
plan.

### 2.3 Data (PowerSync, `expect<T>()` on every query)

No migration, no sync rule, no `AppSchema.ts` change.

- **Events:** the query of spec 02 also selects `contract_revenue_cents`.
- **Attached bleachers (new):** `BleacherEvents` joined to `Bleachers` on `bleacher_uuid` with no
  filter on `Bleachers.deleted`, grouped by `event_uuid`; the columns are `event_uuid` and the
  count of distinct `bleacher_uuid` as `attached_count`. The db proxy strips `db.fn`, so the count
  is written with the `fn` of the select callback, as the other counting queries of the repository
  do.
- **Loading and error:** the fifth query joins the other four.

### 2.4 The text of the Revenue hint

`REVENUE_HINT` in `RoiTable.tsx` becomes:

> Money received in the range from bookings that are booked or have unsigned changes, shared over
> the bleachers of each booking. A payment earns each bleacher the price of its type after the
> discount, times the part of the booking total, with tax, that the payment is. So tax is never
> revenue, and a booking that is half paid is half earned. A booking with no line items has no
> prices: its contract amount without tax is shared equally over all the bleachers attached to it,
> deleted ones included, and earned the same way as it is paid. A refund or a deleted payment
> lowers it.

The same text replaces the "Revenue (i)" text in §3 of
[spec 05](accountant-roi-05-tab.md), so the repository has one text.

## 3. Worked examples (computed with a tool on 2026-12-02; they are the first tests)

All in cents.

- **E19 (D26 to D28; the shape of the real event "TX - San Antonio - Cornerstone 2026").** No
  lines, a contract amount of 3,070,000, no tax, three live bleachers attached. Payments 1,000,000,
  then 2,070,000, then 50,000. G = A = 3,070,000 and each part is 1,023,333.33. The shares are
  0.32573290, then 0.67426710 (the total reaches 1), then 0. Each bleacher earns 333,333.33, then
  690,000.00, then nothing; together they earn 3,070,000.
- **E20 (tax).** A contract amount of 3,334,500 with `tax_amount_cents` 247,000: A = 3,087,500 and
  each of three parts is 1,029,166.67. A payment of 1,667,250 is half of G, so each bleacher earns
  514,583.33.
- **E21 (tax by percent).** A contract amount of 1,130,000, `tax_percent` 13 and no
  `tax_amount_cents`: the tax is 130,000 and A = 1,000,000. Two attached bleachers paid in full
  earn 500,000 each.
- **E22 (D29).** A contract amount of 3,000,000, no tax, three bleachers attached and one of them
  deleted, one payment of 3,000,000. The two live bleachers earn 1,000,000 each; the 1,000,000 of
  the deleted one goes to nobody. (Divided by the live ones only it would be 1,500,000 each.)
- **E23 (a refund).** The event of E22 with three live bleachers: a payment of 3,000,000 and then a
  refund of −600,000. The share goes 1.0, then 0.8; each bleacher earns 1,000,000 and then
  −200,000.
- **E24 (any line: spec 02 unchanged).** An event with one service line of 100,000, a contract
  amount of 3,000,000 and one bleacher attached: it is not an event with no line items, and it
  earns nothing, as it did, because it has no bleacher line.
- **E25 (nothing to share).** No contract amount (empty, 0 or negative): nothing, whatever was
  paid. No bleacher attached: nothing. Only deleted bleachers attached: nothing. A tax larger than
  the contract amount (A = 0): nothing.
- **E26 (the currency, D30).** An event with no sales office is USD: a USD payment counts and a CAD
  payment is not counted and does not move the share. With an office in CAD it is the other way
  round.

## 4. Edge cases and errors

- **Today's numbers.** The 341 events have no payment, so the numbers on the tab do not change on
  the day this ships. They change as the accountants record payments on them.
- **A line is added later.** The event leaves this rule at once and spec 02's rule takes over; its
  earnings change at once (D1, live).
- **Payments and no amount.** An event with payments and a contract amount of 0 earns nothing.
- **Parts are exact.** A part is a fractional number of cents and nothing is rounded (D16).
- **Two such events share a bleacher.** It earns from each, on the days of each.
- **A bleacher with no type** earns its part: the type is not used here.
- **The currency of the Canadian events.** Until an office is set, a payment recorded for one is
  saved in USD (D30), and the tab counts it as USD.
- **The receivables list and the Billing tab.** The list works out an event's total from its lines
  and the Billing tab from its payment schedule, so for these events they show a total of 0. This
  spec does not touch them.
- **Sync, offline, auth.** As in spec 02: local data, `isLoading` while anything loads, no new
  server route.

## 5. Tests (first, in this order)

- `bleacherEarnings.test.ts` (changed): the `event` helper gets `contract_revenue_cents: null` and
  the `sources` helper gets `attachedCounts: []`, so every existing test stays as it is; new tests
  for E19 to E26 and for: a repeated attached row counts once, two such events share a bleacher,
  `unsigned_changes` counts, a payment that is deleted or not `succeeded` earns nothing, the
  divisor is never below the number of live earners.
- `useRoiRevenueData.test.tsx` (changed): the events query returns `contract_revenue_cents`; the
  attached query counts distinct bleachers per event with the deleted ones included, and does not
  count a repeated row twice; loading and error include the fifth query.
- `RoiTable.test.tsx` (changed): the Revenue hint has the new text.
- `dataDictionary.test.ts` (changed only if it pins the rule's text).
- e2e, written and not run (the user's rule): scenario **S15** in `roi.accountant.spec.ts`, built
  with the fixtures of `roiFixtures.ts`: a booked event of a USD office with no line items, a
  contract amount of $3,000, three bleachers attached and one `succeeded` payment of $1,500. In the
  All time range each of the three bleachers shows a Revenue of $500, as 1,500 / 3,000 = 0.5 and
  each part is 1,000.

## 6. The same-commit updates (CLAUDE.md)

- **`dataDictionary.ts`:** the rule "Bleacher ROI (Accountant ROI tab)" gets the rule of an event
  with no line items (D26 to D29: the contract amount without tax, equal parts over all attached
  bleachers, earned as payments arrive). Its `source` files already include `bleacherEarnings.ts`.
- **`permissionPageData.ts`:** not touched; no role reads or does anything new.
- **Spec 05 §3:** the Revenue (i) text is replaced (§2.4).

## 7. Not in this spec

A day on which an unpaid event earns by itself; a split by seats or by the price list; a part of
the amount kept for services; the currency from the address, and giving the 136 Canadian events a
sales office; entering the payment history; a mark or a note about revenue that is an estimate;
events that have lines but no bleacher line or no line of the bleacher's type (D4 stays); the
receivables list and the Billing tab; events with no contract amount (227 today) and events with an
amount and no live bleacher (13 today).

## 8. Definition of done

`npm run tc`, `npx vitest run` (the full run), Prettier on the touched files only. Playwright:
**SKIPPED** (S15 is written and not run: the user's rule). No browser check: today no such event
has a payment, so the tab shows no change until a payment is recorded on one of them. Counted files:
3, all changed.
