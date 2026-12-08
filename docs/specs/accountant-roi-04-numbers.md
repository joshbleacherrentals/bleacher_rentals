# Accountant ROI 04: revenue, costs, profit, ROI and margin of a range

Status: **APPROVED and IMPLEMENTED 2026-12-01; the exchange-rate rules (D20 the rate of the day, D22
the rate of a day with no rate) were REPLACED on 2026-12-08 by
[spec 09](accountant-roi-09-currency-switch.md): every amount is converted at the fixed rate 1 USD
= 1.37 CAD and the rate service is not called.** 0 open decisions; D15, D20 and D22 are the
user's answers. Build order: **04 of 05**. Needs: [spec 02](accountant-roi-02-revenue.md) and
[spec 03](accountant-roi-03-costs.md). Needed by: spec 05. Plan:
[accountant-roi-plan.md](accountant-roi-plan.md). Branch: `q4-sprint-4-finance`.
Scope: the range filter, the conversion of every amount to USD, GPS for the range, and the six
numbers of each live bleacher, in two pure functions and one hook. Nothing is shown to a user.

## 0. The feature in brief (the plan's context, shortened)

**The request (user, 2026-12-01, translated).** A new last tab on the Accountant page, ROI: a list
of bleachers with their ROI and margin for a date range. Profit = revenue − costs; ROI = profit /
costs × 100; profit margin = profit / revenue × 100. The user's example: revenue 3,895; work
trackers 2 trips × 300 = 600; repair 200; GPS 10; costs 810; profit 3,085; ROI = 380.86420%;
margin = 79.20411%. The whole request and all 25 decisions are in the plan (§0).

**How we work.** Every spec runs in its own chat. Each spec exists twice: English in the
repository, and a full Ukrainian copy as an artifact that is not committed. The user takes every
decision; a question is asked, never guessed. A spec has no "readings to confirm". Code starts
only after the user writes "Approved" for this spec.

**Decisions this spec carries out.**

- **D15, a number that cannot be worked out.** With costs 0 there is no ROI, with revenue 0 there
  is no margin; with revenue 0 and costs above 0 ROI is −100%.
- **D16, how numbers are worked out.** Everything exactly; rounding happens only when a number is
  shown (spec 05). The converter's rounding to cents is not used.
- **D20, one currency.** Everything is in USD. Each amount is converted at the rate of its own
  day: a payment on its Toronto day, a work tracker on its `date`, a repair on its `event_start`.
  The rates are Frankfurter's, through the converter of Dashboard & Analytics. When the browser
  knows no rate and the service cannot be reached, the fixed rate 1 USD = 1.37 CAD is used
  (C$137 is $100), and a short line on the tab says so. GPS is already in USD.
- **D22, a day with no rate.** A CAD amount whose day is earlier than every rate the browser has
  also takes 1.37, and counts in the same note. (The user's example: rates only from June 1, a CAD
  payment from March 7.)
- **D19, the range.** The range is the tab's own and may have no start or no end (All time). Both
  ends are included.
- **D12, GPS** and **D13** (the list is every live bleacher): from spec 03 and the plan.

**What the code already has (researched 2026-12-01).**

- `useCadUsdRates({ oldestCadDay, today })` in `dashboardAnalytics/hooks/useCadUsdRates.ts` returns
  `{ status, rateFor }`. `status` is `idle` (nothing to convert), `loading` (no rate known yet and
  a request is open), `ready` (at least one rate is known) or `unavailable` (none known and the
  request ended). `rateFor(day)` is the CAD to USD rate of the nearest earlier day that has one, or
  `null`. The browser keeps the days it received in `localStorage`; one request goes out from the
  oldest CAD day to today. The converter also has `convertCents`, which rounds to the cent; this
  spec does not use it (D16).
- `AuditRange` (`accountantAudit/utils/auditRange.ts`) is `{ from: string | null; to: string | null }`;
  spec 03 declares the same shape as `RoiRange`.
- Revenue from spec 02 (`RoiEarning[]`) and costs from spec 03 (`RoiCost[]`, `RoiBleacher[]`,
  `gpsCents`) are both `{ bleacherId, day, currency, cents }` with fractional cents.
- `torontoDay` and `KPI_TIMEZONE` in `accountantKpi/utils/collectionDays.ts` give Toronto days.

## 1. The calculation (R11 and R12 of the plan)

- **R11, range and USD.** An amount belongs to the range when its day lies in it, both ends
  included; an empty end is no limit. A USD amount is as it is. A CAD amount is `cents × rate`
  when `rateFor(day)` gives a rate, and `cents / 1.37` otherwise (D20, D22); the second case is
  "converted with the fixed rate" and is counted. GPS is not an amount with a day: its days come
  from `gpsCents(bleacher, range, today)` and it is USD.
- **R12, the numbers of a bleacher.** Over the amounts of that bleacher in the range:
  - `revenueCents` is the sum of its converted earnings (a refund is negative);
  - `costsCents` is the sum of its converted work tracker and repair costs plus its GPS;
  - `profitCents = revenueCents − costsCents`;
  - `roi = profitCents / costsCents × 100`, or `null` when `costsCents` is 0;
  - `margin = profitCents / revenueCents × 100`, or `null` when `revenueCents` is 0.
    A value whose size is below one millionth of a cent counts as 0 for these two divisions, so
    rounding dust of float sums cannot turn a 0 into a number.
- **R13, the list.** One row for each bleacher of the list of live bleachers, in the order of the
  list, with zeros when it has no amount. Amounts of a bleacher that is not in the list (deleted)
  are left out (D13). A range whose start is after its end has no amounts: every row is zeros; the
  tab shows its message instead (spec 05).

## 2. Design

### 2.1 Contracts (locked)

```ts
// accountantRoi/utils/roiCurrency.ts
export const FALLBACK_CAD_PER_USD = 1.37; // 1 USD = 1.37 CAD (D20)

export type RoiAmountInput = { day: string; currency: Currency; cents: number };

export type RoiRates = {
  status: "idle" | "loading" | "ready" | "unavailable"; // the converter's status, as is
  rateFor: (day: string) => number | null; // CAD to USD, or null
};

export type UsdAmount = {
  usdCents: number; // exact, not rounded
  usedFallback: boolean; // CAD converted with 1.37 (D20, D22)
};

export function toUsdCents(amount: RoiAmountInput, rates: Pick<RoiRates, "rateFor">): UsdAmount;

/** The oldest day among the CAD amounts of both lists, whatever the range; null with none. */
export function oldestCadDay(...lists: readonly (readonly RoiAmountInput[])[]): string | null;
```

```ts
// accountantRoi/utils/roiNumbers.ts
export type RoiRowNumbers = {
  bleacherId: string;
  bleacherNumber: number | null;
  revenueCents: number;
  costsCents: number;
  profitCents: number;
  roi: number | null; // percent, 380.86 means 380.86%
  margin: number | null; // percent
};

export type RoiNumbers = {
  rows: RoiRowNumbers[]; // one per live bleacher, in the order of `bleachers`
  /** How many amounts in the range were converted with 1.37 (D20, D22). */
  fallbackCount: number;
};

export function inRange(day: string, range: RoiRange): boolean;

export function percentOf(part: number, whole: number): number | null; // part / whole × 100

export function roiNumbers(input: {
  bleachers: readonly RoiBleacher[];
  earnings: readonly RoiEarning[];
  costs: readonly RoiCost[];
  range: RoiRange;
  today: string; // Toronto day, for GPS
  rates: Pick<RoiRates, "rateFor">;
}): RoiNumbers;
```

```ts
// accountantRoi/hooks/useRoiData.ts
export function useRoiData(range: RoiRange): {
  numbers: RoiNumbers | undefined; // undefined while loading or after an error
  isLoading: boolean;
  error: Error | undefined;
};
```

### 2.2 Files

New (3 counted):

- `src/features/accountantRoi/utils/roiCurrency.ts`: `toUsdCents`, `oldestCadDay`, the constant.
- `src/features/accountantRoi/utils/roiNumbers.ts`: `inRange`, `percentOf`, `roiNumbers`.
- `src/features/accountantRoi/hooks/useRoiData.ts`: the composition below.

Reused as they are: `useRoiRevenueData` (02), `useRoiCostData` and `gpsCents` (03),
`useCadUsdRates`.

### 2.3 The hook

`useRoiData(range)`:

1. Reads `useRoiRevenueData()` and `useRoiCostData()`.
2. `today` is the Toronto day of now, taken once when the tab mounts
   (`DateTime.now().setZone(KPI_TIMEZONE).toISODate()`). A tab left open past midnight keeps the
   old day until it is reloaded.
3. `oldestCadDay(earnings, costs)` over **all** amounts, not only those in the range, so a new
   range never asks the rate service again. With no CAD amount it is `null` and the converter is
   `idle`: nothing is read or asked.
4. `rates = useCadUsdRates({ oldestCadDay, today })`.
5. `isLoading` is true while the revenue or the cost data loads, or while `rates.status` is
   `loading` (no rate is known and a request is open). Showing numbers converted with 1.37 for
   that moment and then changing them would be a flicker of wrong numbers, so the hook waits.
   `unavailable` and `ready` are not loading.
6. `error` is the first error of the two data hooks. The rate service never gives an error: its
   failure is `unavailable`, which D20 turns into 1.37.
7. When nothing is loading and there is no error, `numbers` is `roiNumbers(...)` inside a `useMemo`
   on the data, the range, `today` and `rateFor`.

## 3. Worked examples (computed with a tool on 2026-12-01; they are the first tests)

- **E11 (the user's, D15).** Revenue 3,895, costs 810, profit 3,085, in cents: the ROI is
  `percentOf(308500, 81000)`, which is 380.8641975, and the margin is `percentOf(308500, 389500)`,
  which is 79.2041078. `percentOf(x, 0)` is `null`. A bleacher with revenue 0 and costs 20,000
  cents: `roi` is −100 and `margin` is `null`. Costs 0: `roi` is `null`.
- **E14 (a whole row).** One bleacher with a GPS tracker, range 2026-11-01 to 2026-11-30, today
  2026-12-01. Earning 389,500 USD cents on Nov 3; trackers 30,000 on Nov 5 and 30,000 on Nov 12;
  a repair of 20,000 on Nov 10; GPS for 30 days 986.30. `revenueCents` 389,500; `costsCents`
  80,986.30; `profitCents` 308,513.70; `roi` 380.9455; `margin` 79.2076. The same bleacher in
  the range of December: the amounts of November are not in it; only GPS (1 day, 32.88) counts, so
  `revenueCents` 0, `roi` −100, `margin` `null`.
- **E12 (D20, D22).** C$1,000.00 (100,000 cents) on a day with a rate of 0.73 (a test rate):
  73,000 USD cents, not a fallback. On a day with no rate: 72,992.70, `usedFallback` true. C$137
  with no rate is exactly $100.00.
- **E15 (the range).** A day equal to `from` or to `to` is in; the day before `from` and the day
  after `to` are not; an empty `from` or `to` is no limit; All time (both empty) takes every day.
- **E16 (the list).** A bleacher with no amount at all and no GPS is a row of zeros with `roi` and
  `margin` `null`. A cost or an earning of a bleacher that is not in `bleachers` is not counted
  anywhere. Two bleachers with the same amounts give equal rows.
- **E17 (the oldest CAD day).** Over an earning on 2026-05-02 in CAD, a cost on 2026-03-07 in CAD
  and a cost on 2026-01-02 in USD, the oldest CAD day is 2026-03-07. With only USD amounts it is
  `null`.
- **E18 (`fallbackCount`).** Three CAD amounts in the range, one with a rate and two without: the
  count is 2. A CAD amount outside the range is not counted.

## 4. Edge cases and errors

- **No CAD amount at all.** The converter is `idle`, no request goes out, `fallbackCount` is 0.
- **The rate service is slow or down.** After its 10 seconds the converter uses the last known
  rate or becomes `unavailable`; the numbers then use 1.37 for the days it cannot answer, and the
  tab's note says so (spec 05). The numbers can change when a late answer arrives; that is the
  converter's behaviour on every page that uses it.
- **A refund larger than the payments of a range** gives a negative `revenueCents`; ROI and margin
  are worked out from it as they are (only an exact 0 gives no margin).
- **Float dust.** A revenue that should be 0 but is 1e-12 is treated as 0 for the divisions.
- **Offline.** The numbers come from the local database; the rates come from the browser's
  memory. A first visit offline with CAD amounts is the `unavailable` case.
- **The range changes.** Only `roiNumbers` runs again; the two data hooks and the converter do not.
- **Large ranges.** The work is a few thousand additions in the browser; nothing is stored.
- **Auth.** No new server route. The rate request sends only dates and the codes CAD and USD, and
  no cookies, as the converter's spec says.

## 5. Tests (first, in this order)

`roiCurrency.test.ts` (E12, E17, `usedFallback`, a USD amount, a zero amount);
`roiNumbers.test.ts` (E11, E14, E15, E16, E18, the float dust guard, a deleted bleacher's amounts,
an inverted range, a negative revenue); `useRoiData.test.tsx` (the hook with the data hooks and the
converter replaced by fakes: `loading` of the converter is `isLoading`, `unavailable` gives
numbers with 1.37, `idle` with no CAD amount asks nothing; a new range does not call the data hooks
again; the error path).

## 6. Not in this spec

The URL range and the controls, the table, sorting, formats, the note's text, CSV (spec 05); a
change to the converter or to `useCadUsdRates`.

## 7. Definition of done

`npm run tc`, `npx vitest run` (the full run), Prettier on the touched files only. Playwright:
**SKIPPED**, there is no screen. No browser check: nothing is shown.
