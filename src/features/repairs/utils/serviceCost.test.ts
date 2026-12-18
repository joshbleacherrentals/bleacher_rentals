import { describe, expect, it } from "vitest";
import { serviceCostCents } from "./serviceCost";

// docs/specs/maintenance-credit-card-fee.md §4.1 and E1.
describe("serviceCostCents", () => {
  it("adds the five amounts (E1)", () => {
    expect(
      serviceCostCents({
        laborCents: 10_000,
        partsCents: 8_000,
        taxCents: 1_300,
        freightCents: 700,
        creditCardFeeCents: 580,
      }),
    ).toBe(20_580);
  });

  it("costs what it did before when the fee is 0 or empty", () => {
    const four = { laborCents: 10_000, partsCents: 8_000, taxCents: 1_300, freightCents: 700 };
    expect(serviceCostCents({ ...four, creditCardFeeCents: 0 })).toBe(20_000);
    expect(serviceCostCents({ ...four, creditCardFeeCents: null })).toBe(20_000);
  });

  it("reads an empty amount as 0", () => {
    expect(
      serviceCostCents({
        laborCents: null,
        partsCents: null,
        taxCents: null,
        freightCents: null,
        creditCardFeeCents: null,
      }),
    ).toBe(0);
  });
});
