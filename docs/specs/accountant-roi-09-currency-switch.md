# Accountant ROI 09: a USD / CAD switch, and one fixed rate

Status: **APPROVED and IMPLEMENTED 2026-12-08.** 0 open decisions; D50 to D56 are the user's
answers. Build order: **09**, after specs 01 to 08, which are implemented and committed. It
**replaces the exchange-rate rules** of spec 04 (D20 rates of the day, D22 the rate of a day with no
rate), of spec 08 (D49 the newest rate for a future day) and the Rate column of spec 07 (D36). Plan:
[accountant-roi-plan.md](accountant-roi-plan.md). Branch: `q4-sprint-4-finance`.
Scope: the ROI tab gets a **USD / CAD switch** next to the date controls, and every amount of the
tab is shown in the chosen currency. All conversion uses **one fixed rate, 1 USD = 1.37 CAD**, on
every day and in both directions. The call to the exchange-rate service is commented out in the ROI
tab, not deleted, and nothing outside the ROI tab changes.

## 0. The feature in brief (the plan's context, shortened)

**The request (user, 2026-12-08, translated).** Add the ability to switch the currency on the page,
so that it is either USD or CAD: only a toggle button next to the date picker. Then, after the
question of how to convert was asked: do it differently, rework the converter so that it always
counts at the rate 1.37. But the API is not deleted, it is only commented out. And for now this is
only for ROI: nothing changes for the others.

**How we work.** Every spec runs in its own chat. Each spec exists twice: English in the
repository, and a full Ukrainian copy as an artifact that is not committed. The user takes every
decision; a question is asked, never guessed. A spec has no "readings to confirm". Code starts
only after the user writes "Approved" for this spec.

**Decisions this spec carries out (user, 2026-12-08).**

- **D50, the switch.** A two-state toggle, USD and CAD, in the row of the date controls, next to
  the period select and the dates. The tab opens in USD, as it is now.
- **D51, the choice lives in the URL,** as the range does: the parameter `roicur`, `usd` or `cad`.
  Without it, or with any other value, the tab is in USD. A reload keeps it, and a link opens the
  same currency.
- **D52, the symbol.** In CAD the table shows `C$3,895`, in USD `$3,895` as now. The modals
  already write `C$`.
- **D53, the CSV file names its currency:** `roi-2026-12-08-usd.csv` and `roi-2026-12-08-cad.csv`.
  The columns and the numbers of the file are those of the table, in the chosen currency. (The name
  in USD changes from `roi-2026-12-08.csv`.)
- **D54, one fixed rate.** Every conversion on the ROI tab uses 1 USD = 1.37 CAD, on every day, in
  USD as well as in CAD: a CAD amount is divided by 1.37 to be shown in USD, a USD amount is
  multiplied by 1.37 to be shown in CAD. The rate service (Frankfurter) is not called by the ROI
  tab any more: its call in `useRoiData.ts` is commented out, with the code kept, and the shared
  converter and every other screen (Dashboard & Analytics) are not touched. This replaces D20, D22
  and D49 for the ROI tab, "for now": the user may bring the service back later.
- **D55, a standing line about the rate.** Under the row of the dates the tab always says
  `Amounts are converted at the fixed rate 1 USD = 1.37 CAD.` The old note, which appeared only when
  the service was not available, is gone.
- **D56, no Rate column in the modals.** The Revenue and the Costs modal lose the Rate column, and
  the line under their title says `Fixed rate: 1 USD = 1.37 CAD.` in place of the old sentence.

An answer given earlier in the same chat, before D54, is moot: GPS was to be converted with the
newest known rate. With a fixed rate GPS is converted like every other amount.

**What follows from the answers (no new choice).**

- **Both views use the same rate,** so a bleacher's ROI and Margin are the same in USD and in CAD:
  each is a percent of two amounts converted with one factor. (Had each amount been converted with
  the rate of its own day they would differ a little; the fixed rate is the user's choice.)
- **An amount that is already in the shown currency is not changed.** A CAD event shows its exact
  CAD amount in the CAD view.
- **The caption follows the switch:** `All amounts are in USD.` or `All amounts are in CAD.`
- **The tab no longer waits for a rate service,** so it is ready as soon as its own data is.
- **The sort is by the numbers shown.** It is kept when the currency is switched.
- **GPS stays a price in USD** ($120 a year) and is converted like any other amount.
- **The hints (i) do not change.** They speak of dollars in general.
- **The permissions matrix and the data dictionary** are reworded (§2.6).

**What the code and the data already have (researched 2026-12-08).**

- `RoiTab.tsx` draws one row: `AuditRangeControls` on the left and the caption on the right, and the
  note `rateNote(count)` under it when `numbers.fallbackCount` is above 0.
- Conversion is `toUsdCents` and `usdRate` in `roiCurrency.ts`, called by `roiNumbers.ts` and
  `roiBreakdown.ts`. `useRoiData.ts` asks the converter `useCadUsdRates` for the rates from the
  oldest CAD day to today and waits while it loads.
- A CAD amount comes from a CAD event, a CAD repair or the pay of a CAD driver; GPS is USD.
- `useRegisterCsvExport("roi", getCsv, disabled)` registers the file; `csvFilename(prefix, now)` in
  `lib/csv.ts` makes `roi-2026-12-08.csv`. Both are shared with the other tabs, which pass nothing
  new and keep their names.
- Production has CAD events: spec 08 found 299 events with no sales office and an address in a
  Canadian province, and 154 events with a sales office, some of them Canadian.

## 1. The calculation (replaces R11 and R17 of the plan)

- **R27, the shown currency.** `c` is USD or CAD, from `roicur` (D51).
- **R28, conversion.** An amount in `f` shown in `c`: when `f` is `c`, as it is. A CAD amount shown
  in USD is `cents / 1.37`. A USD amount shown in CAD is `cents × 1.37`. The day of the amount is
  not used. Nothing is rounded (D16).
- **R29, GPS.** The GPS cost of a bleacher is a USD amount (R10) and is converted by R28.
- **R30, the numbers.** Revenue, Costs and Profit of a bleacher are sums of amounts in `c`; ROI and
  Margin are percents of them, with no number when the divisor is 0 (D15), as before.
- **R31, the table.** Whole numbers of `c`: `$3,895` in USD, `C$3,895` in CAD, `-C$1,234` for a
  loss, `C$0` for nothing; a value that rounds to 0 has no sign (D16). The file has the numbers
  without symbols, as before (D23).
- **R32, the lists of the modals** (spec 07, changed): each row shows its own amount when its
  currency is not `c`, and a dash when it is; the last amount of a row is in `c`; the total is the
  number of the cell, to the last float digit (R19).

## 2. Design

### 2.1 Contracts (locked)

Changes to the contracts of specs 03, 04, 05 and 07. Everything not shown is as it was.

```ts
// accountantRoi/utils/roiCurrency.ts
export const FALLBACK_CAD_PER_USD = 1.37; // unchanged

/** D54: the rate lookup of the tab: USD per 1 CAD, the same on every day. */
export const FIXED_RATES: Pick<RoiRates, "rateFor">;

export type ShownAmount = { cents: number; usedFallback: boolean };

/** Replaces toUsdCents: the amount in the currency `shown` (R28). */
export function toShownCents(
  amount: RoiAmountInput,
  shown: Currency,
  rates: Pick<RoiRates, "rateFor">,
): ShownAmount;
// same currency: as it is. CAD to USD: cents × rate, or cents / 1.37 with no rate.
// USD to CAD: cents / rate, or cents × 1.37 with no rate (usedFallback true).
// removed: usdRate, toUsdCents. Kept for the converter that may come back: oldestCadDay.
```

```ts
// accountantRoi/utils/roiNumbers.ts: one more input; every amount of the result is in `currency`
export function roiNumbers(input: {
  bleachers: readonly RoiBleacher[];
  earnings: readonly RoiEarning[];
  costs: readonly RoiCost[];
  range: RoiRange;
  today: string;
  rates: Pick<RoiRates, "rateFor">;
  currency: Currency; // new
}): RoiNumbers;
```

```ts
// accountantRoi/utils/roiBreakdown.ts
export type RoiRevenueLine = {
  key: string;
  eventName: string;
  day: string;
  currency: Currency; // the event's
  earnedCents: number; // in `currency`
  shownCents: number; // in the shown currency (was usdCents); exact
  usedFallback: boolean;
  // removed: rate
};
export type RoiCostLine = {
  key: string;
  kind: "tracker" | "repair" | "gps";
  day: string | null;
  period: { start: string; end: string } | null;
  description: string;
  currency: Currency;
  amountCents: number; // in `currency`
  shownCents: number; // in the shown currency (was usdCents)
  usedFallback: boolean;
  // removed: rate
};
export type RoiBreakdown<Line> = { lines: Line[]; totalCents: number; hasFallback: boolean };
// totalUsdCents is renamed totalCents

export function revenueBreakdown(input: {
  bleacherId: string;
  rows: readonly RoiEarningRow[];
  range: RoiRange;
  rates: Pick<RoiRates, "rateFor">;
  currency: Currency; // new
}): RoiBreakdown<RoiRevenueLine>;
export function costBreakdown(input: {
  bleacher: RoiBleacher;
  costs: readonly RoiCost[];
  labels: ReadonlyMap<string, string>;
  range: RoiRange;
  today: string;
  rates: Pick<RoiRates, "rateFor">;
  currency: Currency; // new
}): RoiBreakdown<RoiCostLine>;
```

```ts
// accountantRoi/utils/roiFormat.ts
export function formatDollars(cents: number, currency: Currency): string; // "$3,895", "C$3,895", "-C$1,234"
// formatMoney, csvDollars, csvPercent: unchanged. formatRate goes: only the Rate column used it.
```

```ts
// accountantRoi/utils/roiRange.ts
export const ROI_CURRENCY_PARAM = "roicur";
/** CAD for `cad` in any case, USD for anything else, absent or empty (D51). */
export function parseRoiCurrency(searchParams: { get(key: string): string | null }): Currency;
/** Writes `roicur=usd` or `roicur=cad` and keeps every other parameter, as withRoiRange does. */
export function withRoiCurrency(current: URLSearchParams, currency: Currency): string;
```

```ts
// accountantRoi/hooks/useRoiCurrency.ts: new
export function useRoiCurrency(): { currency: Currency; setCurrency: (next: Currency) => void };
// reads the URL; a change is router.replace (no history step, scroll kept), like useRoiRange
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
  rates: Pick<RoiRates, "rateFor">; // FIXED_RATES
  currency: Currency; // new
};
export function useRoiData(
  range: RoiRange,
  currency: Currency,
): {
  numbers: RoiNumbers | undefined;
  breakdown: RoiBreakdownInputs | undefined;
  isLoading: boolean; // no longer waits for a converter
  error: Error | undefined;
};
```

```ts
// accountantRoi/components/RoiCurrencyToggle.tsx: new
export type RoiCurrencyToggleProps = { value: Currency; onChange: (next: Currency) => void };

// accountantRoi/components/RoiTable.tsx
export type RoiTableProps = { rows; sort; onSort; onOpen; currency: Currency }; // currency is new

// components/csvExport/CsvExport.tsx (shared; the other tabs pass nothing and are unchanged)
export type CsvExportSpec = { filenamePrefix: string; filenameSuffix?: string; disabled: boolean; getCsv: ... };
export function useRegisterCsvExport(prefix, getCsv, disabled, filenameSuffix?: string): void;

// lib/csv.ts
export function csvFilename(prefix: string, now?: Date, suffix?: string): string;
// "roi-2026-12-08-cad.csv" for ("roi", date, "cad"); the same as before without a suffix
```

`RoiNumbers.fallbackCount` and `RoiBreakdown.hasFallback` stay, and are 0 while the rate is fixed:
they are what shows that the service was not reached if it comes back.

### 2.2 Files

Changed (11 counted):

- `src/features/accountantRoi/utils/roiCurrency.ts`: `toShownCents`, `FIXED_RATES`; `usdRate` and
  `toUsdCents` go.
- `src/features/accountantRoi/utils/roiNumbers.ts`: `currency`, and GPS converted by R28.
- `src/features/accountantRoi/utils/roiBreakdown.ts`: `currency`, `shownCents`, `totalCents`; no
  `rate`.
- `src/features/accountantRoi/utils/roiFormat.ts`: `formatDollars(cents, currency)`; `formatRate`
  goes.
- `src/features/accountantRoi/utils/roiRange.ts`: the parameter `roicur`.
- `src/features/accountantRoi/hooks/useRoiData.ts`: `currency`; `FIXED_RATES` in place of the
  converter, whose call is commented out with its code and a line saying how to bring it back; no
  waiting for rates.
- `src/features/accountantRoi/components/RoiTab.tsx`: the switch, the caption, the standing line,
  the CSV suffix, `currency` passed on; `rateNote` and the note under the row go.
- `src/features/accountantRoi/components/RoiTable.tsx`: `currency`.
- `src/features/accountantRoi/components/RoiBreakdownModal.tsx`: the columns, the line under the
  title, the total in the shown currency; no Rate column, no asterisk, no note.
- `src/components/csvExport/CsvExport.tsx` and `src/lib/csv.ts`: the optional suffix.

New (2 counted): `src/features/accountantRoi/components/RoiCurrencyToggle.tsx` and
`src/features/accountantRoi/hooks/useRoiCurrency.ts`.

Total: 13 counted files (11 changed, 2 new), over the usual ten, and one logic: the currency a
tab's money is shown in and the rate it is converted with. Splitting it would leave a switch with
no rate to switch with, or a rate with no switch.

Reused as they are, not edited: `useCadUsdRates`, `exchangeRates`, `cadUsdRatesSession` and every
file of Dashboard & Analytics; `buildRoiCsv`; the data hooks of revenue and costs (the currency of
an amount is still its own: they do not know the shown currency, so a switch never runs them again).

Not counted: the tests, the e2e files, `permissionPageData.ts`, `dataDictionary.ts`, §3 of spec 05,
the Status lines of specs 04, 05, 07 and 08, and the plan.

### 2.3 The switch and the page

The row of the tab keeps its shape. On the left, the range controls and then the switch, in one
group; on the right, the caption. Under the row, the standing line. Nothing else moves.

- **The switch** is a group of two buttons, `USD` and `CAD`, the same height as the controls next
  to it (40px), one border, the pressed one filled. It is a `div` with `role="group"` and the label
  `Currency`; each button has `type="button"` and `aria-pressed`. Test ids: `roi-currency-toggle`
  for the group, `roi-currency-usd` and `roi-currency-cad` for the buttons. A click on the pressed
  one does nothing.
- **The caption** keeps its test id `roi-currency-caption`: `All amounts are in USD.` or
  `All amounts are in CAD.`
- **The standing line** has the test id `roi-rate-note` and the text
  `Amounts are converted at the fixed rate 1 USD = 1.37 CAD.` It is there in every state of the tab,
  also while it loads and when the range is inverted. The old test id `roi-note` is gone.
- **While the tab loads** it says `Loading...` as before, and the switch works: a click writes the
  URL and the table is drawn again at once, since no data is waited for.

### 2.4 The modals

- **Title line:** the range, a middle dot and `Fixed rate: 1 USD = 1.37 CAD.`
- **Revenue columns:** `Event`, `Starts on`, `Earned`, `Earned USD` or `Earned CAD`. `Earned` is the
  event's own amount (`$3,895.00`, `C$1,370.00`) when its currency is not the shown one, and a dash
  when it is.
- **Costs columns:** `Date`, `Type`, `Description`, `Amount`, `Amount USD` or `Amount CAD`, the same
  rule. The GPS row is a USD amount, so in CAD it shows `$9.86` in `Amount` and the CAD amount in the
  last column; in USD its `Amount` is a dash, as now.
- **The total row** has `Total` and the total in the shown currency in the last column.
- **No asterisk and no note about the fixed rate** (the line under the title says it).
- D35, D39 to D42 and the order of the rows stand.

### 2.5 The converter

`useRoiData.ts` keeps, in a comment, the block that asks `useCadUsdRates` for the rates from the
oldest CAD day, with a line that says how to use the service again: uncomment the block and pass
its rates in place of `FIXED_RATES`. The hook uses `FIXED_RATES`. No request to the service is made
by the ROI tab. The shared hook is imported nowhere in the ROI tab while the block is commented.
Dashboard & Analytics keeps using it, unchanged.

### 2.6 The same-commit updates (CLAUDE.md)

- **`permissionPageData.ts`**, the row "Bleacher ROI": "all in US dollars" becomes "in US dollars or
  in Canadian dollars, as the user chooses, a CAD amount being converted at the fixed rate 1 USD =
  1.37 CAD", and the admin and accountant notes get one more sentence: a USD / CAD switch next to
  the dates chooses the currency of every amount. No role gains anything.
- **`dataDictionary.ts`**, the rule "Bleacher ROI (Accountant ROI tab)": "all in USD" becomes "in
  USD or in CAD, as the user chooses (the URL parameter roicur, USD by default)", and the sentences
  about the Frankfurter rate, the rate of the day and the fallback are replaced by: every amount is
  converted at the fixed rate 1 USD = 1.37 CAD whatever the day, a CAD amount divided by 1.37 to
  show USD and a USD amount multiplied by 1.37 to show CAD, GPS ($120 a year) included, so ROI and
  Margin are the same in both currencies. `source` gets `roiCurrency.ts`.
- **Status lines** of specs 04, 07 and 08 and the plan: a line saying that the rate rules are
  replaced by spec 09. The plan gets D50 to D56 and its list of what is out of the series loses "a
  CAD or USD switch".

## 3. Worked examples (computed with a tool on 2026-12-08; they are the first tests)

Cents. The rate is 1.37 in every one.

- **E40 (R28).** 100,000 USD shown in CAD is 137,000. 137,000 CAD shown in USD is 100,000. 100,000
  USD shown in USD, and 137,000 CAD shown in CAD, are as they are. The day does not matter.
- **E41 (revenue).** A USD event of 389,500 and a CAD event of 137,000 on one bleacher. In USD:
  389,500 + 100,000 = 489,500, shown `$4,895`. In CAD: 533,615 + 137,000 = 670,615, shown `C$6,706`.
- **E42 (costs).** A USD tracker of 30,000, a CAD repair of 20,000 and 30 days of GPS (986.3014 USD).
  In USD: 30,000 + 14,598.54 + 986.30 = 45,584.84, shown `$456`. In CAD: 41,100 + 20,000 + 1,351.23
  = 62,451.23, shown `C$625`.
- **E43 (the percents).** The bleacher of E41 and E42: Profit 443,915.16 USD or 608,163.77 CAD, ROI
  973.82% and Margin 90.69% in both.
- **E44 (the example that was asked).** A revenue of 100,000 USD and a cost of 100,000 USD: ROI 0.00%
  and Margin 0.00% in USD, and 137,000 against 137,000 in CAD, ROI 0.00% and Margin 0.00% again.
- **E45 (the URL).** No `roicur`, `roicur=`, `roicur=eur` and `roicur=usd`: USD. `roicur=cad` and
  `roicur=CAD`: CAD. Writing CAD to `?tab=roi&roifrom=&roito=` gives
  `tab=roi&roifrom=&roito=&roicur=cad`, and a change of the range keeps `roicur`.
- **E46 (the formats).** In CAD: `C$3,895`, `-C$1,234`, `C$0`; a value that rounds to 0 is `C$0`,
  never `-C$0`. In USD: `$3,895`, `-$1,234`, `$0`. In the file: `3895`, `-1234`, `0` in both.
- **E47 (the file name).** On 2026-12-08: `roi-2026-12-08-usd.csv` and `roi-2026-12-08-cad.csv`. The
  file names of the other tabs do not change (no suffix).
- **E48 (a Revenue modal in CAD).** A USD event of 389,500 and a CAD event of 137,000 on one date:
  the rows are `Event`, the date, `$3,895.00`, `C$5,336.15` and `Event`, the date, a dash,
  `C$1,370.00`; the total is `C$6,706.15`. In USD the first has a dash and `$3,895.00`, the second
  `C$1,370.00` and `$1,000.00`; the total is `$4,895.00`.
- **E49 (GPS in CAD).** 30 days is 986.3014 USD: the Costs modal in CAD shows `$9.86` and `C$13.51`.
- **E50 (the cell and the list).** The total of a modal is the number of its cell, to the last float
  digit, in both currencies and in every case above.

## 4. Edge cases and errors

- **Numbers change for CAD amounts in USD too.** Today a CAD amount is converted with the rate of its
  day; after this spec it is divided by 1.37. The USD view of every bleacher with a CAD event, CAD
  repair or CAD-paid driver changes, by the difference between the rate of the day and 1.37.
- **The exchange-rate service is not called** by the ROI tab: no request, no waiting, no note.
  Offline the tab is the same as online.
- **A switch while a modal is open** cannot happen: the dialog covers the page.
- **A switch while the data loads** writes the URL and is shown when the data is there.
- **A bleacher that has nothing** shows `$0` or `C$0` and two dashes, as now.
- **Share links.** A link with `roicur=cad` opens in CAD for the same user or another who can see
  the tab. A user who cannot see the tab is refused as before.
- **Sync, offline, auth.** As in spec 02: local data; no new server route; no new policy.

## 5. Tests (first, in this order)

- `roiCurrency.test.ts` (changed): E40 in both directions and both currencies, `FIXED_RATES` gives the
  same rate for any day, a missing rate still falls back to 1.37 with `usedFallback`, `usdRate` and
  `toUsdCents` are gone.
- `roiNumbers.test.ts` (changed): E41 to E44, GPS converted, a CAD view of a USD-only bleacher, the
  percents equal in both currencies, rows in the chosen currency, `fallbackCount` 0.
- `roiBreakdown.test.ts` (changed): E48 and E49, `shownCents` and `totalCents`, the total equal to the
  cell in both currencies (E50), no `rate` on a row.
- `roiFormat.test.ts` (changed): E46.
- `roiRange.test.ts` (changed): E45, and `withRoiCurrency` keeps `roifrom` and `roito`.
- `useRoiCurrency.test.tsx` (new): reads the URL, a write is `router.replace` with the other
  parameters kept and no scroll.
- `useRoiData.test.tsx` (changed): the converter is not called, `isLoading` does not wait for rates,
  `currency` reaches the numbers and the breakdown inputs.
- `RoiCurrencyToggle.test.tsx` (new): two buttons, `aria-pressed`, the group's label, a click on the
  other one calls `onChange`, a click on the pressed one does not.
- `RoiTab.test.tsx` (changed): the switch is in the row of the range controls, the caption follows,
  the standing line is always there with its exact text, the old note is gone, the CSV is registered
  with the suffix `usd` or `cad`.
- `RoiTable.test.tsx` and `RoiBreakdownModal.test.tsx` (changed): `C$` amounts, the columns of §2.4,
  the line under the title, no Rate column, no asterisk.
- `lib/csv.test.ts` and the test of `CsvExport` (changed): the suffix, and no suffix as before.
- `permissionPageData.test.ts` and `dataDictionary.test.ts`: changed where they pin the old texts.
- e2e, written and not run (the user's rule), in `roiTests.ts` with the fixtures of `roiFixtures.ts`
  and no `mockRates` or `failRates` any more: **S10** expects the file name
  `roi-YYYY-MM-DD-usd.csv`; **S11** and **S19** are rewritten (a CAD booking is converted at 1.37
  whether or not the service is reachable, and the standing line is there); **S22** the switch is in
  the row of the dates, USD is pressed, the URL has no `roicur`, and a click on CAD flips it, writes
  `roicur=cad` and changes the caption; **S23** a USD booking of $3,895 shows `C$5,336` in CAD and
  `$3,895` again after a click back, and a reload keeps CAD; **S24** the CSV in CAD is named
  `…-cad.csv` and holds `5336`; **S25** the Revenue modal in CAD has the columns Event, Starts on,
  Earned and Earned CAD, the row `$3,895.00` and `C$5,336.15`, and says that the rate is fixed,
  1 USD = 1.37 CAD.

## 6. Not in this spec

The shared converter, Dashboard & Analytics and every other screen; a rate of each day or the newest
rate; a rate the user can change; any currency but USD and CAD; remembering the choice per user or
per browser; a currency switch on another tab; the Frankfurter call itself (kept, commented out);
a note or mark on a bleacher whose events are in two currencies.

## 7. Definition of done

`npm run tc`, `npx vitest run` (the full run), Prettier on the touched files only. Playwright:
**SKIPPED** (written, not run: the user's rule). No browser check unless the user asks: the numbers
of every bleacher with a CAD amount change, so the user looks at the tab themselves. Counted files:
13 (11 changed, 2 new).
