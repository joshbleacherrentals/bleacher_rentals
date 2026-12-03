import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";

/**
 * Every amount of the ROI tab in USD. docs/specs/accountant-roi-04-numbers.md §1 (R11) and §2.1;
 * D16, D20 and D22 of the plan.
 *
 * A USD amount is as it is. A CAD amount is `cents × rate` when the converter knows a rate for its
 * day, and `cents / 1.37` when it does not (the service is down, or the day is earlier than every
 * rate the browser has). Nothing is rounded: the converter's rounding to cents is not used (D16).
 * Pure: no clock, no I/O.
 */

/** 1 USD = 1.37 CAD (D20): C$137 is $100. */
export const FALLBACK_CAD_PER_USD = 1.37;

export type RoiAmountInput = { day: string; currency: Currency; cents: number };

export type RoiRates = {
  status: "idle" | "loading" | "ready" | "unavailable"; // the converter's status, as is
  rateFor: (day: string) => number | null; // CAD to USD, or null
};

export type UsdAmount = {
  usdCents: number; // exact, not rounded
  usedFallback: boolean; // CAD converted with 1.37 (D20, D22)
};

export function toUsdCents(amount: RoiAmountInput, rates: Pick<RoiRates, "rateFor">): UsdAmount {
  if (amount.currency === "USD") return { usdCents: amount.cents, usedFallback: false };

  const rate = rates.rateFor(amount.day);
  if (rate !== null) return { usdCents: amount.cents * rate, usedFallback: false };
  return { usdCents: amount.cents / FALLBACK_CAD_PER_USD, usedFallback: true };
}

/**
 * The rate a row of the modal shows: USD per CAD on its day (R17). A USD row has none. A CAD row
 * has the converter's rate of its day, or 1 / 1.37 and `usedFallback` when there is none. The row's
 * amount in USD is `toUsdCents`, not this rate times the amount: the two can differ by float dust.
 */
export function usdRate(
  day: string,
  currency: Currency,
  rates: Pick<RoiRates, "rateFor">,
): { rate: number | null; usedFallback: boolean } {
  if (currency === "USD") return { rate: null, usedFallback: false };

  const rate = rates.rateFor(day);
  if (rate !== null) return { rate, usedFallback: false };
  return { rate: 1 / FALLBACK_CAD_PER_USD, usedFallback: true };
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
