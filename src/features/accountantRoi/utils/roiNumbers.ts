import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import type { RoiEarning } from "./bleacherEarnings";
import { gpsCents, type RoiBleacher, type RoiRange } from "./gpsCosts";
import { toShownCents, type RoiAmountInput, type RoiRates } from "./roiCurrency";
import type { RoiCost } from "./trackerCosts";

/**
 * The six numbers of each live bleacher for a range, in the shown currency, USD or CAD.
 * docs/specs/accountant-roi-04-numbers.md §1 (R11 to R13) and §2.1, changed by
 * docs/specs/accountant-roi-09-currency-switch.md §1 (R27 to R30) and §2.1; D13, D15, D16, D19 and D50
 * of the plan.
 *
 * Revenue and costs are sums of converted amounts, GPS (a USD price) converted like the rest;
 * profit is their difference; ROI and margin are percents with no number when the divisor is 0 (D15).
 * Everything is exact: rounding happens only when a number is shown (D16). Pure: no clock (the
 * caller passes `today`), no I/O, no mutation of the caller's lists.
 */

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

/** A divisor smaller than this (one millionth of a cent) is rounding dust of float sums: 0. */
const DUST_CENTS = 1e-6;

/** Both ends are included; an empty end is no limit (D19). */
export function inRange(day: string, range: RoiRange): boolean {
  if (range.from !== null && day < range.from) return false;
  if (range.to !== null && day > range.to) return false;
  return true;
}

/** `part / whole × 100`, or null when the whole is 0 (or only float dust). */
export function percentOf(part: number, whole: number): number | null {
  if (Math.abs(whole) < DUST_CENTS) return null;
  return (part / whole) * 100;
}

export function roiNumbers(input: {
  bleachers: readonly RoiBleacher[];
  earnings: readonly RoiEarning[];
  costs: readonly RoiCost[];
  range: RoiRange;
  today: string; // Toronto day, for GPS
  rates: Pick<RoiRates, "rateFor">;
  currency: Currency; // the shown currency: every amount of the result is in it
}): RoiNumbers {
  const { bleachers, earnings, costs, range, today, rates, currency } = input;

  const live = new Set(bleachers.map((bleacher) => bleacher.id));
  let fallbackCount = 0;

  // The total in the shown currency of one list per bleacher: only the amounts of a live bleacher
  // inside the range.
  function totalsByBleacher(
    amounts: readonly (RoiAmountInput & { bleacherId: string })[],
  ): Map<string, number> {
    const totals = new Map<string, number>();
    for (const amount of amounts) {
      if (!live.has(amount.bleacherId) || !inRange(amount.day, range)) continue;
      const { cents, usedFallback } = toShownCents(amount, currency, rates);
      if (usedFallback) fallbackCount += 1;
      totals.set(amount.bleacherId, (totals.get(amount.bleacherId) ?? 0) + cents);
    }
    return totals;
  }

  const revenueByBleacher = totalsByBleacher(earnings);
  const costsByBleacher = totalsByBleacher(costs);

  const rows = bleachers.map((bleacher): RoiRowNumbers => {
    const revenueCents = revenueByBleacher.get(bleacher.id) ?? 0;
    // R29: GPS is a USD price; it is converted like every other amount.
    const gps = gpsCents(bleacher, range, today);
    let gpsShown = gps;
    if (gps !== 0) {
      const shown = toShownCents({ day: today, currency: "USD", cents: gps }, currency, rates);
      gpsShown = shown.cents;
      if (shown.usedFallback) fallbackCount += 1;
    }
    const costsCents = (costsByBleacher.get(bleacher.id) ?? 0) + gpsShown;
    const profitCents = revenueCents - costsCents;
    return {
      bleacherId: bleacher.id,
      bleacherNumber: bleacher.bleacher_number,
      revenueCents,
      costsCents,
      profitCents,
      roi: percentOf(profitCents, costsCents),
      margin: percentOf(profitCents, revenueCents),
    };
  });

  return { rows, fallbackCount };
}
