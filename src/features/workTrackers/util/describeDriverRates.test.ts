import { describe, expect, it } from "vitest";
import type { DriverPaymentData } from "@/app/team/_lib/db";
import { toDriverRatesView } from "./describeDriverRates";

// docs/specs/repair-work-tracker.md §4.5 (D9, D18): what the "Driver rates" block lists.
const payment = (overrides: Partial<DriverPaymentData> = {}): DriverPaymentData => ({
  taxDec: 13,
  payRateCents: 150,
  deadheadRateCents: 80,
  payCurrency: "CAD",
  payPerUnit: "KM",
  payRanges: [],
  ...overrides,
});

describe("toDriverRatesView", () => {
  it("carries the flat rate, its unit and currency, the deadhead rate, and the setup and teardown amounts", () => {
    expect(toDriverRatesView(payment(), { setup_cents: 5000, teardown_cents: 7500 })).toEqual({
      currency: "CAD",
      unit: "KM",
      flatRateCents: 150,
      bands: [],
      deadheadCents: 80,
      setupCents: 5000,
      teardownCents: 7500,
    });
  });

  it("never carries the driver's tax", () => {
    const view = toDriverRatesView(payment({ taxDec: 13 }), {
      setup_cents: null,
      teardown_cents: null,
    });
    expect(Object.keys(view)).not.toContain("taxDec");
  });

  it("keeps setup and teardown null when they are not set, so the block can say Not set", () => {
    const view = toDriverRatesView(payment(), { setup_cents: null, teardown_cents: null });
    expect(view.setupCents).toBeNull();
    expect(view.teardownCents).toBeNull();
  });

  it("lists the tiers from the lowest minimum up, the top tier open-ended", () => {
    const view = toDriverRatesView(
      payment({
        payRanges: [
          { id: "b", minValue: 100, maxValue: null, rateCents: 90 },
          { id: "a", minValue: 0, maxValue: 100, rateCents: 120 },
        ],
      }),
      { setup_cents: null, teardown_cents: null },
    );
    expect(view.bands).toEqual([
      { minValue: 0, maxValue: 100, rateCents: 120 },
      { minValue: 100, maxValue: null, rateCents: 90 },
    ]);
  });

  it("leaves out a tier that is not filled in (no minimum or no rate)", () => {
    const view = toDriverRatesView(
      payment({
        payRanges: [
          { id: "a", minValue: null, maxValue: 100, rateCents: 120 },
          { id: "b", minValue: 100, maxValue: null, rateCents: null },
          { id: "c", minValue: 200, maxValue: null, rateCents: 70 },
        ],
      }),
      { setup_cents: null, teardown_cents: null },
    );
    expect(view.bands).toEqual([{ minValue: 200, maxValue: null, rateCents: 70 }]);
  });

  it("works in hours and in US dollars", () => {
    const view = toDriverRatesView(payment({ payPerUnit: "HR", payCurrency: "USD" }), {
      setup_cents: null,
      teardown_cents: null,
    });
    expect(view.unit).toBe("HR");
    expect(view.currency).toBe("USD");
  });
});
