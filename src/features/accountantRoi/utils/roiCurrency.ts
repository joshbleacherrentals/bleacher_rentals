import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";

/**
 * Every amount of the ROI tab in the shown currency, USD or CAD.
 * docs/specs/accountant-roi-04-numbers.md §1 (R11) and §2.1, changed by
 * docs/specs/accountant-roi-09-currency-switch.md §1 (R27, R28) and §2.1; D16, D50 and D54 of the plan.
 *
 * An amount already in the shown currency is as it is. A CAD amount shown in USD is `cents × rate`
 * when the lookup knows a rate for its day, and `cents / 1.37` when it does not; a USD amount shown
 * in CAD is `cents / rate`, and `cents × 1.37` when there is no rate. The tab gives it `FIXED_RATES`
 * (D54): one rate for every day, so the day does not matter and nothing is a fallback. The code for a
 * day's rate is kept for the exchange-rate service, which may come back (`useRoiData.ts`). Nothing is
 * rounded (D16). Pure: no clock, no I/O.
 */

/** 1 USD = 1.37 CAD (D20, D54): C$137 is $100. */
export const FALLBACK_CAD_PER_USD = 1.37;

export type RoiAmountInput = { day: string; currency: Currency; cents: number };

export type RoiRates = {
  status: "idle" | "loading" | "ready" | "unavailable"; // the converter's status, as is
  rateFor: (day: string) => number | null; // CAD to USD, or null
};

/**
 * D54: the rate lookup of the ROI tab, USD per 1 CAD, the same on every day: 1 / 1.37, so C$137 is
 * $100 and $100 is C$137.
 */
export const FIXED_RATES: Pick<RoiRates, "rateFor"> = {
  rateFor: () => 1 / FALLBACK_CAD_PER_USD,
};

export type ShownAmount = {
  cents: number; // exact, not rounded, in the shown currency
  usedFallback: boolean; // converted with 1.37 because the lookup had no rate for the day
};

/** The amount in the currency `shown` (R28). */
export function toShownCents(
  amount: RoiAmountInput,
  shown: Currency,
  rates: Pick<RoiRates, "rateFor">,
): ShownAmount {
  if (amount.currency === shown) return { cents: amount.cents, usedFallback: false };

  const rate = rates.rateFor(amount.day);
  if (amount.currency === "CAD") {
    // CAD shown in USD.
    if (rate !== null) return { cents: amount.cents * rate, usedFallback: false };
    return { cents: amount.cents / FALLBACK_CAD_PER_USD, usedFallback: true };
  }
  // USD shown in CAD.
  if (rate !== null) return { cents: amount.cents / rate, usedFallback: false };
  return { cents: amount.cents * FALLBACK_CAD_PER_USD, usedFallback: true };
}

/** The oldest day among the CAD amounts of both lists, whatever the range; null with none. */
export function oldestCadDay(...lists: readonly (readonly RoiAmountInput[])[]): string | null {
  let oldest: string | null = null;
  for (const list of lists) {
    for (const amount of list) {
      if (amount.currency !== "CAD") continue;
      if (oldest === null || amount.day < oldest) oldest = amount.day;
    }
  }
  return oldest;
}
