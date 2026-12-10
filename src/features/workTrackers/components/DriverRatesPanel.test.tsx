import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DriverRatesPanel } from "./DriverRatesPanel";
import type { DriverRatesView } from "../util/describeDriverRates";

// docs/specs/repair-work-tracker.md §4.5 (D9, D18): the block a maintainer reads while typing the amount.
const view = (overrides: Partial<DriverRatesView> = {}): DriverRatesView => ({
  currency: "CAD",
  unit: "KM",
  flatRateCents: 150,
  bands: [],
  deadheadCents: 80,
  setupCents: 5000,
  teardownCents: 7500,
  ...overrides,
});

const html = (props: Parameters<typeof DriverRatesPanel>[0]) =>
  renderToStaticMarkup(createElement(DriverRatesPanel, props));

describe("DriverRatesPanel", () => {
  it("lists the flat rate with its unit and currency, the deadhead, setup and teardown amounts", () => {
    const out = html({ view: view(), isError: false });
    expect(out).toContain("Driver rates");
    expect(out).toContain("$1.50 CAD per km");
    expect(out).toContain("$0.80 CAD per km");
    expect(out).toContain("$50.00 CAD");
    expect(out).toContain("$75.00 CAD");
  });

  it("says Not set for a rate, a setup or a teardown that is not set", () => {
    const out = html({
      view: view({ flatRateCents: 0, deadheadCents: 0, setupCents: null, teardownCents: null }),
      isError: false,
    });
    expect(out.match(/Not set/g)?.length).toBe(4);
  });

  it("lists the tiers, the top one open-ended", () => {
    const out = html({
      view: view({
        bands: [
          { minValue: 0, maxValue: 100, rateCents: 120 },
          { minValue: 100, maxValue: null, rateCents: 90 },
        ],
      }),
      isError: false,
    });
    expect(out).toContain("0 – 100 km: $1.20 CAD per km");
    expect(out).toContain("100+ km: $0.90 CAD per km");
  });

  it("says None when the driver has no tiers", () => {
    expect(html({ view: view(), isError: false })).toContain("Tiers");
    expect(html({ view: view(), isError: false })).toContain("None");
  });

  it("uses miles and hours when that is the driver's unit", () => {
    expect(html({ view: view({ unit: "MI" }), isError: false })).toContain("per mi");
    expect(html({ view: view({ unit: "HR" }), isError: false })).toContain("per hr");
  });

  it("says the rates are not available when the read failed, and shows no amounts", () => {
    const out = html({ view: null, isError: true });
    expect(out).toContain("Rates are not available.");
    expect(out).not.toContain("$");
  });

  it("shows a loading line while the rates are being read", () => {
    expect(html({ view: null, isError: false })).toContain("Loading rates");
  });

  it("never shows the driver's tax", () => {
    expect(html({ view: view(), isError: false }).toLowerCase()).not.toContain("tax");
  });
});
