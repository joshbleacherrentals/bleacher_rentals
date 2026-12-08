# Accountant ROI tab: plan

Status: **APPROVED 2026-12-01.** All 56 decisions (D1 to D56) are the user's answers; 0 are open.
D22 to D25 were answered after approval, when the questions reserved for the spec stage were
asked. Specs 01 to 05 were approved, implemented (01 to 04 on 2026-12-01, 05 on 2026-12-02) and
committed (§2). Spec 06 (events with no line items, D26 to D31) was added on 2026-12-02, approved
and implemented the same day. Spec 07 (how Revenue and Costs were worked out, a modal on each
number, D32 to D45) was written, approved and implemented on 2026-12-02. Spec 08 (revenue by the
start date of the event, no payments, D46 to D49) was written, approved and implemented on 2026-12-08;
it replaces the payment rules of D1, D5, D26, D30, D33 and D37 (§0, "Amended on 2026-12-08").
Spec 09 (a USD / CAD switch and one fixed rate 1.37, D50 to D56) was written, approved and
implemented on 2026-12-08; it replaces the exchange-rate rules of D20, D22, D36 and D49 (§0, "Added on
2026-12-08, spec 09"). Page: the ROI tab of `/accountant`. Branch: `q4-sprint-4-finance`.
Builds on: [accountant-kpi](accountant-kpi.md) (a tab with a range of its own),
[accountant-audit-05](accountant-audit-05-drivers-table.md) (the range controls),
[dashboard-analytics-03-converter](dashboard-analytics-03-converter.md) (CAD to USD) and
[payment-accounting-truth](payment-accounting-truth.md) (how a payment is counted). None of them
is edited.

## 0. The feature in brief (the same in the plan and in every spec)

**The request (user, 2026-12-01, translated).** A new tab on the Accountant page, the very last
one: ROI. The tab shows the ROI of every bleacher.

What the user expects:

- A list that shows the bleacher number, its ROI and its margin for the chosen period.
- The period is chosen with a date select, as on KPI and Audit; any period can be chosen.
- The list can be sorted by number, by ROI and by margin, each both ways: from the largest and
  from the smallest.

Revenue rules:

1. Only events with the status booked and unsigned changes count.
2. Revenue counts only when a payment has arrived: a `PaymentHistory` row with the status
   `succeeded`. If the row is deleted, the revenue is recalculated.
3. The discount is already taken off the bleacher price, as a percentage. To find the revenue
   per bleacher from an event, turn the discounts into percentages and apply them to each
   bleacher type.

Cost rules:

1. Only `WorkTrackers` with the status `completed` count.
2. Work trackers pay drivers in two ways. A contractor is a driver with a vendor (`vendor_uuid`
   is not null): the tracker always has a pay amount. An employee has no amount in the trackers
   now, because `pay_rate_cents` is empty for them, but the values will be filled in. Then, when
   a work tracker has no amount, the mileage must be calculated and the driver's
   `pay_rate_cents` used.
3. Maintenance events, that is Repairs, count.

Nuances:

1. The line item "logistic" is not counted: it is never filled in.
2. The cost of certifications, inspections and other services is not counted: it is nowhere in
   the system, and the user does not know it for all of them.
3. The line item "custom service" is not counted.
4. GPS is counted, but the system has no price for it, so it is hard-coded: $10 a month, that
   is $120 a year.

The formula (the user's own example, kept for the tests):

- Event A has these line items: a 15-row bleacher, 2 of them, 8,200 in all; a 10-row, 5 of them,
  15,500; a 7-row, 4 of them, 8,800. Discount 5%. Tax 8%.
- The sum is S = price × quantity = 4,100 × 2 + 3,100 × 5 + 2,200 × 4 = 32,500. The discount is
  D = 5% × 32,500 = 1,625. The share of the discount is d = D / S = 0.05. The price of one
  bleacher is N = price × (1 − d): 3,895 | 2,945 | 2,090. The tax is T = (S − D) × 8% = 2,470.
  The total the client sees is G = S − D + T = 33,345.
- With a discount of $900 instead of 5%: d = 900 / 32,500 = 0.02769231, and N = 3,986.46 |
  3,014.15 | 2,139.08.
- The gross revenue of one bleacher from the event is N.
- Costs: w is the work tracker amount, m is the maintenance amount, f is GPS ($10 a month, $120
  a year). Costs = w + m + f. Profit = revenue − costs. ROI = profit / costs × 100.
- Example: revenue 3,895; work trackers 2 trips × 300 = 600; repair 200; GPS 10; costs 810;
  profit 3,085; ROI = 3,085 / 810 × 100 = 380.86420%. Profit margin = 3,085 / 3,895 × 100 =
  79.20411%.

**How we work.** Every spec runs in its own chat, so every spec repeats this context. Each spec
exists twice: English in the repository, and a full Ukrainian copy as an artifact that is not
committed. The user takes every decision; a question is asked, never guessed. A spec has no
"readings to confirm". Code starts only after the user writes "Approved" for that spec.

**Decisions taken by the user (2026-12-01).**

Revenue:

- **D1, the rules of 2026-11-13 stand.** The user confirmed them unchanged. A payment is a
  `PaymentHistory` row that is not deleted, has the status `succeeded` and is in the event's
  currency; a negative row (a refund, a reversal) counts with its sign. A payment earns a share
  of the price of each bleacher of the event: the payment divided by the event total with tax
  (G in the example, 33,345), so tax is never revenue, and half paid is half earned. The money
  earned stops at 100% of the total: an overpayment earns nothing. Each payment counts on the
  day of its own `paid_at`, which may be later than the event. Nothing is stored: a changed
  event or a deleted payment changes past days at once.
- **D2, what the discount share is taken from.** The discount is a line with a negative amount,
  and it comes off all the lines of the event, bleachers and services together. So d is the
  discount divided by the sum of all lines that are not discounts. Example: bleachers 32,500,
  custom service 1,000, discount 5% of all lines = 1,675: d = 1,675 / 33,500 = 5.00%, and N of
  the 15-row is 3,895.00. (Taking d from the bleacher lines only would give 5.15% and 3,888.69.)
- **D3, two lines of one type with different prices.** The bleachers of that type get the
  average: the sum of the line totals divided by the sum of the quantities. Example: 10 Row × 2
  at 3,100 and 10 Row × 1 at 2,800 give (6,200 + 2,800) / 3 = 3,000 to each 10-row. The database
  has 10 such cases.
- **D4, bleachers and lines that do not match.** A bleacher earns N when the event has a line of
  its type. A bleacher whose type has no line in the event earns 0. A second bleacher of a type
  whose line is for one earns N as well. The share of a missing bleacher goes to nobody. Example:
  lines 10 Row × 2 at 3,100 and 7 Row × 1 at 2,200; assigned one 10-row, one 7-row and one
  15-row. The 10-row earns N of 3,100, the 7-row N of 2,200, the 15-row 0, and the share of the
  second 10-row goes to nobody. Among the paid events today: 16 line groups with fewer bleachers
  than the line says, 5 bleachers with no line of their type, 1 group with more.
- **D5, the day of a payment.** The Toronto day of its `paid_at`, as on the KPI tab. A payment
  made on 2026-11-10 at 03:00 UTC is on Nov 9.

Costs:

- **D6, the day of a work tracker.** Its `date`, the date of the trip. (The Audit tab does the
  same; All Work Trackers uses the day of completion.)
- **D7, the bleacher of a work tracker.** The one the driver confirmed at the inspection
  (`actual_bleacher_uuid`), and the planned one (`bleacher_uuid`) when there is none. In 5 of
  1,888 completed trackers the two differ.
- **D8, a work tracker with no amount.** When `pay_cents` is empty or 0, the amount is worked
  out (D9), for every driver, contractor or employee. Today 450 completed trackers of employees
  (268 empty and 182 with 0) and 2 of contractors have no amount. A tracker with an amount above
  0 is taken as it is; 52 trackers of employees are like that.
- **D9, how the amount is worked out.** As the work tracker form does it (the function
  `calculateDriverPay`): the size of the trip in the driver's own unit. KM is `distance_meters`
  / 1,000, MI is `distance_meters` / 1,609.34, HR is `drive_minutes` / 60. The rate is the band
  of `DriverPayRanges` that holds the size (the minimum is inclusive, the maximum is not, one rate
  for the whole trip), and `pay_rate_cents` when no band holds it. Amount = rate / 100 × size.
  Only the loaded haul counts: no deadhead, no drive home, no setup, no teardown. Example: a trip
  of 160 km with a flat rate of $5.30 and a band "100+ km" of $3.50 is 160 × 3.50 = 560.00; a
  trip of 120 minutes at $30 an hour is 60.00. Of the 22 active employees on KM, 7 on MI and 5 on
  HR, 7 have bands.
- **D10, a trip that cannot be worked out.** There is no distance or no minutes, or the rate is
  0: the cost is 0, silently, with no mark on the tab. Today this is 446 of the 450 trackers of
  employees, because their rates are not filled in yet, so ROI is too high until they are.
- **D11, repairs.** Every repair that is not deleted counts, whatever its status. The cost of a
  bleacher is the sum of its non-deleted services (lines) in the repair: labor + parts + tax +
  freight, in the currency of the repair. The day is the repair's `event_start`. (Every repair
  today has one bleacher, and its cost equals the sum of its lines.)
- **D12, GPS.** $120 / 365 for each day, in USD, only for bleachers with a `linxup_device_id`
  (105 of 129). The days run from the later of the first day of the range and the day the
  bleacher was created (`created_at`, as a Toronto day) to the earlier of the last day of the
  range and today, both ends included; no days, no cost. Example (today 2026-12-01): a bleacher
  created on Oct 30 gets $10.85 for All time and for This year (33 days), $9.86 for November (30
  days), $0.33 for December (1 day, today) and $0 for next year.

The list:

- **D13, which bleachers.** Every live bleacher, in every period, even with zeros: 129 today.
  Deleted bleachers (86) are not shown, and their revenue and costs are not counted anywhere.
- **D14, the columns.** Bleacher number, Revenue, Costs, Profit, ROI, Margin. All six sort in
  both directions. The list opens sorted by number, ascending. All rows are on one page: no
  pager.
- **D15, a number that cannot be worked out.** ROI is profit / costs and margin is profit /
  revenue. With costs 0 there is no ROI, with revenue 0 there is no margin: the cell shows a dash,
  and a dash counts as the smallest value when sorting (first when ascending, last when
  descending). With revenue 0 and costs above 0 ROI is −100%.
- **D16, how numbers look.** Money in whole dollars (`$3,895`), ROI and margin with two
  decimals (`380.86%`, `79.20%`). Everything is worked out exactly and rounded only when shown.
  Example: three equal payments of a third of N = 100.00 add up to exactly 100.00, not 99.99.
- **D17, hints.** An (i) next to the headings of Revenue, Costs, Profit, ROI and Margin explains
  how each is worked out.
- **D18, Export to CSV.** The header button exports the table: every row for the chosen period,
  in the current sort.
- **D19, the range.** The tab has a range of its own, not tied to KPI or Audit, with the same
  controls and presets (This week, Last week, This month, Last month, This quarter, Last quarter,
  This year, Last year, All time, or any From and To). It opens on All time.

Money and access:

- **D20, one currency.** Everything on the tab is in USD. Each amount is converted at the rate
  of its own day: a payment on the day of D5, a work tracker on its `date`, a repair on its
  `event_start`. The rates are Frankfurter's, through the converter of Dashboard & Analytics (the
  browser keeps the days it has received). When the browser knows no rate and the service cannot
  be reached, the fixed rate 1 USD = 1.37 CAD is used (C$137 is $100), and a short line on the
  tab says so. GPS is already in USD. The converter's rounding to cents is not used (D16).
- **D21, who sees it.** The tab is on the Accountant page, so administrators and accountants
  open it. Accountants do not read repairs or driver pay bands today and ROI needs both, so the
  series gives them read access: a database read policy for `MaintenanceEvents` and
  `MaintenanceLineItems`, and sync rules (in the sibling repository `br_powersync`) that send
  `MaintenanceEvents`, `MaintenanceLineItems` and `DriverPayRanges` to the Accountants bucket.
  Read only: no Repairs page, no editing.

Asked after the plan was approved (2026-12-01), when the specs were written:

- **D22, a day with no rate.** A CAD amount whose day is earlier than every rate the browser has
  (rare: rates only from June 1 and a CAD payment from March 7, because the service was down) also
  takes 1.37, with the same note, as D20.
- **D23, the values in the CSV.** As on the screen: whole dollars and two-decimal percents, with no
  `$`, no thousands separator and no `%`; a dash on the screen is an empty cell. Example:
  `3895,810,3085,380.86,79.20`.
- **D24, the first click on a header.** Bleacher number starts from the smallest; Revenue, Costs,
  Profit, ROI and Margin start from the largest, as on the Audit tab. A second click reverses.
- **D25, the sort is not in the URL.** After a reload the tab opens sorted by number, ascending.
  (The range is in the URL, D19.)

Added on 2026-12-02, after specs 01 to 05 were implemented, for the events with no line items
([spec 06](accountant-roi-06-events-without-lines.md)). 341 booked events have bleachers attached
and a contract amount (3,211,329) but no line item and no payment, so by D1 they earned nothing:

- **D26, payments still decide when.** Such an event has no day on which it earns by itself. The
  accountants will enter its payment history; it earns as every other event does, when a payment
  arrives, on the day of the payment. Until then it earns 0.
- **D27, the whole contract amount.** What is shared is the whole contract amount without tax.
- **D28, equally.** The amount is shared equally over the bleachers attached to the event,
  whatever their type or seats.
- **D29, deleted bleachers count in the share.** One part is the amount divided by all the
  attached bleachers, deleted ones included; the part of a deleted bleacher goes to nobody (D13).
- **D30, the currency stays as it is.** The sales office decides, USD without one. The accountants
  first give these events a sales office and then record the payments; that data work is outside
  the series. Nothing is read from the address.
- **D31, only the hint changes.** One more sentence in the Revenue hint; no mark and no note.

Asked on 2026-12-02 for spec 07 (the request: see how the numbers of a period were made; a click
on the Revenue of a bleacher opens a list of events and what they earned, a click on the Costs
opens a list of all trackers, repairs and the rest). The modals list items; the table has no
totals row and no row link, and the modals do not change that. Details are in
[spec 07](accountant-roi-07-breakdown.md):

- **D32, where the click is.** The Revenue number and the Costs number of each row are buttons;
  a click opens a modal for that bleacher, that number and the range of the tab.
- **D33, a Revenue row is a payment.** The event, the day, the payment and what the bleacher
  earned; no price and no share.
- **D34, Costs is one list.** A Type column (Work tracker, Repair, GPS) and one total.
- **D35, rows that gave $0 are shown,** unmarked.
- **D36, CAD and USD in separate columns,** with the rate of the day.
- **D37, payments the numbers do not count are not shown.**
- **D38, a short description:** the driver; the repair and its vendor; the days of GPS.
- **D39, dollars and cents** in the modals; the table keeps whole dollars.
- **D40, newest first,** GPS last, no sort on the headings.
- **D41, no links** from a row.
- **D42, an empty cell is still a button;** the modal says there is nothing in the period.
- **D43, a tracker with no driver is not shown,** as the calculation skips it.
- **D44, a repair is one row** for the bleacher.
- **D45, GPS is a row only when it has days.**

Amended on 2026-12-08 ([spec 08](accountant-roi-08-revenue-by-event-start.md)). The team's request,
through the user: ROI should not use payment history; it should assume every booked event pays in
full, so the most important date is the event start date. Payment history is irrelevant.

- **D46, no payments.** No payment is read. Every event of R1 is assumed paid in full and earns on
  its start date, `Events.event_start`. This replaces the payment rules of D1 (the share of the
  total, refunds, the 100% cap, the counted payment), D5 (the day of a payment) and D26 (payments
  decide when). The price per bleacher (R2, R3, D2 to D4) and tax never being revenue stay.
- **D47, events that have not started count.** An event starting after today earns on its start
  date; a range counts it when it holds that date, so All time includes the future. Costs do not
  move (GPS ends today).
- **D48, the currency without a sales office is read from the address.** An office decides when
  there is one. With none, a Canadian province or territory of the event's address (the app's
  `isCanadianProvince`, all 13) is CAD, anything else or no address is USD. This replaces D30.
- **D49, the rate of a future day.** The converter's newest known rate (it already does this for a
  day after its newest rate). 1.37 and the note stay only for an unavailable rate service (D20,
  D22).
- **Follows, not asked:** the whole price without tax is earned (an event with no lines: its
  contract amount without tax in equal parts, D27 to D29); one day, the start date, not spread over
  the event; the statuses of R1 stay; an event with no start date earns nothing; the Revenue modal
  lists one row per event (it replaces D33 and D37).

Added on 2026-12-08, spec 09 ([spec 09](accountant-roi-09-currency-switch.md)). The request: a
switch between USD and CAD next to the date picker, only a toggle button. The user then changed how
to convert: the converter always counts at 1.37, the rate service is commented out and not deleted,
and for now only on the ROI tab.

- **D50, the switch.** A two-state toggle, USD and CAD, in the row of the date controls; the tab
  opens in USD.
- **D51, the choice is in the URL,** `roicur=usd` or `roicur=cad`; without it, USD.
- **D52, the symbol.** `C$3,895` in CAD, `$3,895` in USD.
- **D53, the CSV file names its currency,** `roi-2026-12-08-usd.csv` and `-cad.csv`.
- **D54, one fixed rate,** 1 USD = 1.37 CAD, on every day, in USD as well as in CAD. The ROI tab no
  longer calls the rate service: its call is commented out and kept; the shared converter and every
  other screen are untouched. This replaces D20, D22 and D49 for this tab, "for now".
- **D55, a standing line about the rate** under the dates, always there. The old note about
  unavailable rates goes.
- **D56, no Rate column in the modals;** the line under their title says the rate is fixed.
- **Follows, not asked:** the caption follows the switch; an amount already in the shown currency is
  not changed; ROI and Margin are the same in both currencies; GPS is converted like any amount (the
  answer "the newest known rate", given before D54, is moot); the sort is by the numbers shown.

Settled by the request, so not asked: the tab's name and place (last, after KPI); that it lists
bleachers with their number, ROI and margin for a range chosen like on KPI and Audit; sorting by
number, ROI and margin in both directions; which events and payments make revenue; which work
trackers and repairs make costs; what is left out (logistic, custom service, certifications,
inspections and other services); GPS at $10 a month; the formulas of ROI and margin.

**Details that follow from the answers (no new choice).** Both ends of a range are included. A
range whose start is after its end shows a message and no numbers, as on KPI and Audit. "Today"
and every day are Toronto days (`America/Toronto`). Rows with the same value in the sorted column
keep the order of the bleacher number. The tab's URL parameters are `roifrom` and `roito`, after
`kfrom` and `kto` of KPI. A bleacher's type is `Bleachers.bleacher_type_uuid`. An event's
currency comes from its sales office, as the receivables list does it. A line's category comes
from `inferCategory`: a type set is a bleacher, no type and a negative amount is a discount, no
type and a non-negative amount is a service.

**What the code and the data already have (researched 2026-12-01; the data is production, read
only).**

- **The page and the range.** `src/app/accountant/page.tsx` has five tabs from `ACCOUNTANT_TABS`
  (`listTabs.ts`); Collections, Audit and KPI hide the receivables chrome. The KPI tab is the
  pattern: its own range in its own URL parameters (`useKpiRange`), `AuditRangeControls` for the
  controls, `useRegisterCsvExport` for the header button.
- **The money rules.** `eventTotalCents` gives G. `inferCategory` sorts the lines.
  `pickEventCurrency` with `useOfficeCurrencies` gives an event's currency. `allocatePayments`
  and the KPI spec say which payments count (not deleted, `succeeded`, the event's currency).
- **The pay rule.** `calculateDriverPay` in `src/features/workTrackers/util.ts` is the work tracker
  form's function; the plan reuses it, so a computed amount equals what the form would have
  written. `resolveDriverPayRateCents` finds the band. The form reads the bands straight from
  Supabase, and **`DriverPayRanges` is not in `AppSchema.ts`**: the sync rules send it to admin,
  viewer and account manager, but no client holds it. Spec 03 adds the table to the local schema,
  the PowerSync-first way, instead of reading it online.
- **The converter.** `useCadUsdRates`, `rateFor` and the Frankfurter client exist
  (`src/features/dashboardAnalytics`); the plan reuses them.
- **Sync today.** The Accountants bucket already has Events, EventLineItems, PaymentHistory,
  Bleachers, BleacherEvents, WorkTrackers, Drivers and SalesOffices. It does not have
  `MaintenanceEvents`, `MaintenanceLineItems` or `DriverPayRanges` (D21). The database policy for
  reading `MaintenanceEvents` allows admin, account manager, viewer and maintainer;
  `DriverPayRanges` already allows accountants.
- **Revenue data.** 751 events are booked or `unsigned_changes`. 103 of them have live payments
  (145 live `succeeded` payments in all, from 2026-02-03 to 2026-11-30, 1 negative; 44 in CAD and
  88 in USD on those events). 102 of the 103 have bleacher lines and 99 have bleachers assigned;
  4 paid events have no bleacher, so their money goes to nobody. The other 611 sold events have
  no bleacher line, and only 1 of them has a payment, so they earn almost nothing.
- **Cost data.** 1,888 completed trackers: 1,386 of contractors (2 with no amount) and 502 of
  employees (450 with no amount). 129 live bleachers, 105 with GPS; 86 deleted (16 with completed
  trackers, 14 on paid events, none with a repair cost). 163 of the 1,888 completed trackers are
  on deleted bleachers, so by D13 their pay is counted nowhere. 203 repairs, all Completed, 57 with a
  cost, all USD today.

## 1. The calculation

All of it runs in the browser on the local database. Every rule is a pure function of rows; the
hooks only read and hand rows over.

- **R1, events.** `event_status` is `booked` or `unsigned_changes` and `deleted = 0` (the request).
- **R2, lines.** The event's non-deleted lines, sorted by `inferCategory`. Bleacher lines give
  prices (R3). Service lines never earn, and with the bleacher lines they make the base of the
  discount (D2). Discount lines give D = the sum of their amounts, as a positive number.
- **R3, the price of a bleacher type.** For each type with at least one bleacher line: P = the
  sum of (quantity × value) of its lines / the sum of their quantities (D3). The share of the
  discount is d = D / (the sum of quantity × value of every non-discount line), limited to 0..1
  (D2). N = P × (1 − d). A line with no quantity counts as 1.
- **R4, the total.** G = `eventTotalCents(lineTotalCents, event)`, where `lineTotalCents` is the
  sum of quantity × value of all non-deleted lines, discounts included, as the receivables list
  does it. G is never below 0. With G = 0 the event earns nothing.
- **R5, counted payments.** Not deleted, `status = 'succeeded'`, in the event's currency (D1),
  in the order of `paid_at` (else `created_at`), ties by `created_at`, then `id`. A payment whose
  time cannot be read is skipped.
- **R6, earnings.** Let paid(i) be the sum of the counted payments up to and including payment i,
  and share(i) = paid(i) / G limited to 0..1, with share(0) = 0. A bleacher of type t earns
  N(t) × (share(i) − share(i−1)) on the Toronto day of payment i (D5), in the event's currency. A
  refund earns a negative amount. Nothing earns beyond 100% (D1).
- **R7, which bleachers.** The live bleachers in `BleacherEvents` of the event, each with its type.
  A bleacher whose type has no line earns 0, and every bleacher of a type with a line earns N(t)
  (D4). Deleted bleachers are skipped (D13).
- **R8, work trackers.** `status = 'completed'`. The bleacher is `actual_bleacher_uuid`, else
  `bleacher_uuid` (D7). The day is `date` (D6). The currency is the driver's `pay_currency`. The
  amount is `pay_cents` when it is above 0, else the computed amount (D8, D9, D10). A tracker
  with no driver costs 0.
- **R9, repairs.** The non-deleted lines of non-deleted repairs, per bleacher (D11): the amount is
  labor + parts + tax + freight (an empty part is 0), in the repair's currency, on its
  `event_start`.
- **R10, GPS.** D12. Always USD.
- **R11, the range and USD.** An amount belongs to the range when its day (R6, R8, R9) lies in
  it, both ends included; an empty end is no limit. Each amount is converted at the rate of its
  day (D20). GPS days come from R10 and not from a day of an amount.
- **R12, the numbers of a bleacher.** Revenue = the sum of its earnings; costs = work trackers +
  repairs + GPS; profit = revenue − costs; ROI = profit / costs × 100; margin = profit / revenue
  × 100; a division by 0 gives no number (D15).
- **R13, live.** Nothing is stored (D1).

Worked examples (every number computed with a tool on 2026-12-01); they become unit tests.

- **E1 (the request).** Lines 4,100 × 2, 3,100 × 5, 2,200 × 4; a discount of 5% = 1,625: d = 0.05,
  N = 3,895.00 | 2,945.00 | 2,090.00, tax 2,470, G = 33,345.
- **E2 (the request).** The same lines with a discount of $900: d = 0.02769231 and N =
  3,986.46 | 3,014.15 | 2,139.08.
- **E3 (D2).** The same lines, a service of 1,000, a discount of 5% of all lines = 1,675: d =
  5.00% and N = 3,895.00 | 2,945.00 | 2,090.00. From the bleacher lines only it would be 5.15%
  and 3,888.69 | 2,940.23 | 2,086.62.
- **E4 (D3).** 10 Row × 2 at 3,100 and 10 Row × 1 at 2,800: P = 3,000.
- **E5 (D1, R6).** The event of E1, G = 33,345, N of the 15-row = 3,895. Payment 16,672.50: f =
  0.5, earns 1,947.50. Payment 16,672.50: f = 1.0, earns 1,947.50. Payment 1,000.00: f stays 1.0,
  earns 0.00. Refund −5,000.00: P = 29,345.00, f = 0.880042, earns −467.24.
- **E6 (D4).** Lines 10 Row × 2 at 3,100 and 7 Row × 1 at 2,200; one 10-row, one 7-row, one 15-row
  assigned; paid in full, no discount: 3,100.00, 2,200.00 and 0.00 are earned; 5,300 of the
  lines' 8,400 reach a bleacher.
- **E7 (D9).** KM: 160,000 m, flat 530 cents: 160 × 5.30 = 848.00; with a band of 100 km and up at
  $3.50: 560.00. MI: 160,000 m = 99.4196 mi at 400 cents = 397.68. HR: 120 minutes at 3,000 cents
  = 60.00.
- **E8 (D8).** A tracker with `pay_cents` 30,000 costs 300.00 whatever the rate; with `pay_cents` 0
  or empty it costs what E7 says.
- **E9 (D11).** A line with labor 10,000, parts 8,000, tax 1,300 and freight 700 cents costs 200.00
  on the repair's `event_start`.
- **E10 (D12, today 2026-12-01).** Created Oct 30: All time and This year 33 days = $10.85;
  November 30 days = $9.86; December 1 day = $0.33; next year $0.00; a range that ends before Oct 30
  $0.00. A bleacher with no `linxup_device_id`: $0.00 always.
- **E11 (the request, D15).** Revenue 3,895.00; costs 600.00 + 200.00 + 10.00 = 810.00; profit
  3,085.00; ROI 380.86%; margin 79.20%. Revenue 0 and costs 200: ROI −100.00%, margin a dash.
  Costs 0: ROI a dash.
- **E12 (D20).** C$137.00 at the fallback rate is $100.00; C$1,000.00 is $729.93. With a rate of
  0.73 for the day (a test rate) C$1,000.00 is $730.00.
- **E13 (D5).** `2026-11-10T03:00:00Z` is Nov 9 in Toronto.

## 2. The specs

Six specs, one logic each, each one reviewable commit. Counted files are the source files that
are not tests, spec files, `database.types.ts`, `AppSchema.ts`, `permissionPageData.ts`,
`dataDictionary.ts` or `sync_rules.yaml`.

**Status (2026-12-02).** Specs 01 to 05 are approved, implemented and committed (01 to 04 on
2026-12-01, 05 on 2026-12-02): [01](accountant-roi-01-access.md), [02](accountant-roi-02-revenue.md),
[03](accountant-roi-03-costs.md), [04](accountant-roi-04-numbers.md) and
[05](accountant-roi-05-tab.md). Their real file counts: 1, 5 (one only if needed), 4, 3 and 9.
[06](accountant-roi-06-events-without-lines.md) is approved and implemented (2026-12-02); it
changes 3 files of 02 and 05 and adds none.

- **01, access** (`accountant-roi-01-access.md`). D21. A migration that lets accountants read
  `MaintenanceEvents` and `MaintenanceLineItems`; the sync rules for the three tables in
  `br_powersync`; the matrix row for repairs; an SQL test. About 1 counted file. Independent of
  the rest; the sync rules must be deployed before the release (the `deploy` skill).
- **02, revenue** (`accountant-roi-02-revenue.md`). R1 to R7, D1 to D5. The pure functions and the
  one hook that reads Events, EventLineItems, BleacherEvents, Bleachers, PaymentHistory and
  SalesOffices; it returns earnings per bleacher with the currency and the day. About 5 counted
  files. Independent of 03.
- **03, costs** (`accountant-roi-03-costs.md`). R8 to R10, D6 to D12. The pure functions for the
  three cost sources and the one hook that reads WorkTrackers, Drivers, DriverPayRanges,
  MaintenanceEvents, MaintenanceLineItems and Bleachers; it returns costs per bleacher with the
  currency and the day, and GPS from a range. It also adds the table `DriverPayRanges` to
  `AppSchema.ts`. About 4 counted files. Independent of 02.
- **04, numbers** (`accountant-roi-04-numbers.md`). R11 and R12, D15, D20, D22. The range filter,
  the conversion to USD with the Frankfurter converter and the fixed rate 1.37, and revenue,
  costs, profit, ROI and margin per bleacher. About 3 counted files. Needs 02 and 03.
- **05, the tab** (`accountant-roi-05-tab.md`). D13 to D19, D23 to D25. The tab on the Accountant page: the
  range, the table, the sort, the formats, the hints, the CSV, the note about the rate, the
  states, the matrix row and the data dictionary rule, the e2e scenarios. About 9 counted files.
  Needs 04; its e2e for accountants needs 01.
- **06, events with no line items** (`accountant-roi-06-events-without-lines.md`). D26 to D31. An
  event with no line items but with bleachers attached earns, as its payments arrive, equal parts
  of its contract amount without tax. It changes `bleacherEarnings.ts` and `useRoiRevenueData.ts`
  of 02 and the Revenue hint of 05, and updates the data dictionary rule. 3 counted files, all
  changed. Needs 02 and 05 (already in the code).
- **07, how the numbers were worked out** (`accountant-roi-07-breakdown.md`). D32 to D45, R14 to
  R21. The Revenue and the Costs of a row open a modal listing the payments, or the work trackers,
  repairs and GPS days, that the number is made of for the range, in dollars and cents, with the
  CAD amount and the rate. It adds ids to the revenue and cost rows, reads the names of events,
  drivers, repairs and vendors, and changes the permissions matrix text. 14 counted files (3 new,
  11 changed), one logic. Written 2026-12-02, awaits "Approved". Needs 02 to 06 (in the code).
- **08, revenue by the start of the event** (`accountant-roi-08-revenue-by-event-start.md`). D46 to
  D49. No payment is read: every booked event earns the full price of its bleachers on its start
  date, future events included, and an event with no sales office takes its currency from the
  address. It changes `bleacherEarnings.ts`, `useRoiRevenueData.ts`, `roiBreakdown.ts`, the Revenue
  modal and the Revenue hint, adds `roiEventCurrency.ts`, deletes `paymentShares.ts`, and updates
  the matrix row and the data dictionary rule. 7 counted files (5 changed, 1 new, 1 deleted), one
  logic. Written, approved and implemented 2026-12-08. Needs 02 to 07 (in the code).
- **09, a USD / CAD switch and one fixed rate** (`accountant-roi-09-currency-switch.md`). D50 to
  D56. A switch next to the dates chooses the currency of every amount of the tab, kept in the URL as
  `roicur`; every conversion uses 1 USD = 1.37 CAD, the rate service is commented out of the tab; the
  modals lose the Rate column; the CSV names its currency. It changes 11 counted files, adds 2 and
  updates the matrix row and the data dictionary rule. 13 counted files, one logic. Written,
  approved and implemented 2026-12-08. Needs 02 to 08 (in the code).

## 3. Order and rules to keep

- **Order.** 01, 02 and 03 can go in any order; 04 after 02 and 03; 05 last. 05 is the only spec
  that changes what a user sees.
- **Tests first.** Every spec starts with its unit tests, and the worked examples of §1 are the
  first of them.
- **e2e.** Written, not run locally (the user's rule). The admin user does not exist locally, so
  the admin specs wait for a real environment.
- **No migration for the numbers.** Only 01 adds a migration, and it is a read policy: no table
  and no column. The one change to `AppSchema.ts` is the table `DriverPayRanges` in spec 03.
- **The same commit.** `permissionPageData.ts` (01 and 05) and `dataDictionary.ts` (05) change in
  the spec that changes what a role can read or what a number means.

## 4. What the specs decided without a new choice, and what is out

Every question the plan reserved for the spec stage was asked and answered (D22 to D25). The
specs also fix some details that follow from the answers and need no choice of the user; they are
listed here so nothing is hidden:

- **04:** one request to the rate service from the oldest CAD day among all amounts, whatever the
  range, so a new range never asks again; the numbers wait while the converter is loading.
- **03:** `DriverPayRanges` is added to the local schema (see §0, "The pay rule").
- **05:** the titles, the hints, the note and the messages are drafted in spec 05 §3 and are
  reviewed with that spec; the range controls get today as a Toronto day.

Out of the series (not asked, not included): a row that opens a bleacher or an event; a search
box; a totals row; a comparison with a previous period; a stored history of the numbers; the
cost of certifications, inspections and other services; GPS installation dates; the driver's tax
(it is added to a week's pay, not to a trip, so it is not in a tracker's amount); the purchase
price of a bleacher (ROI here is a return on operating costs only); a separate view of deleted
bleachers.
