import type { DriverPaymentData } from "@/app/team/_lib/db";

/**
 * What the "Driver rates" block of the Work Tracker window lists for a maintainer
 * (docs/specs/repair-work-tracker.md §4.5, D9, D18): the flat rate per unit, the tiers, the deadhead
 * rate, and the setup and teardown amounts. Not the driver's tax.
 */
export type DriverRatesView = {
  currency: "USD" | "CAD";
  unit: "KM" | "MI" | "HR";
  flatRateCents: number;
  /** From the lowest minimum up; the top tier has `maxValue: null`. */
  bands: { minValue: number; maxValue: number | null; rateCents: number }[];
  deadheadCents: number;
  setupCents: number | null;
  teardownCents: number | null;
};

export function toDriverRatesView(
  payment: DriverPaymentData,
  driver: { setup_cents: number | null; teardown_cents: number | null },
): DriverRatesView {
  const bands = payment.payRanges
    // A tier with no minimum or no rate is not filled in; the work tracker form ignores it too.
    .flatMap((range) =>
      range.minValue === null || range.rateCents === null
        ? []
        : [{ minValue: range.minValue, maxValue: range.maxValue, rateCents: range.rateCents }],
    )
    .sort((a, b) => a.minValue - b.minValue);

  return {
    currency: payment.payCurrency,
    unit: payment.payPerUnit,
    flatRateCents: payment.payRateCents,
    bands,
    deadheadCents: payment.deadheadRateCents,
    setupCents: driver.setup_cents,
    teardownCents: driver.teardown_cents,
  };
}
