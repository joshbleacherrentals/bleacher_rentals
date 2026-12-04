import { describe, expect, it } from "vitest";
import {
  allYearsBudgetUsdCents,
  BUDGET_CAD_PER_USD,
  cadBudgetToUsdCents,
  yearBudgetUsdCents,
} from "./yearlyBudgets";
import { budget } from "./analyticsFixture";

describe("cadBudgetToUsdCents", () => {
  it("uses the fixed rate 1.37 CAD to the USD", () => {
    expect(BUDGET_CAD_PER_USD).toBe(1.37);
  });

  it("divides the CAD amount by the rate, to the nearest cent", () => {
    expect(cadBudgetToUsdCents(1370000)).toBe(1000000); // C$13,700.00 -> $10,000.00
    expect(cadBudgetToUsdCents(500000)).toBe(364964); // C$5,000.00 -> $3,649.64 (3649.635...)
    expect(cadBudgetToUsdCents(100000)).toBe(72993); // C$1,000.00 -> $729.93 (729.927...)
    expect(cadBudgetToUsdCents(1)).toBe(1);
    expect(cadBudgetToUsdCents(0)).toBe(0);
  });
});

describe("yearBudgetUsdCents", () => {
  it("is the USD budget of the year when that is the only one", () => {
    expect(yearBudgetUsdCents([budget(2026, 1000000)], 2026)).toBe(1000000);
  });

  it("is the CAD budget converted at 1.37 when that is the only one", () => {
    expect(yearBudgetUsdCents([budget(2026, 500000, "CAD")], 2026)).toBe(364964);
  });

  it("joins a USD and a CAD budget of the same year into one: USD plus CAD divided by 1.37", () => {
    const budgets = [budget(2026, 1000000), budget(2026, 1370000, "CAD")];
    expect(yearBudgetUsdCents(budgets, 2026)).toBe(2000000);
  });

  it("does not depend on the order of the rows", () => {
    const budgets = [budget(2026, 1370000, "CAD"), budget(2026, 1000000)];
    expect(yearBudgetUsdCents(budgets, 2026)).toBe(2000000);
  });

  it("reads only the chosen year", () => {
    const budgets = [budget(2025, 111111), budget(2026, 222222), budget(2027, 333333, "CAD")];
    expect(yearBudgetUsdCents(budgets, 2026)).toBe(222222);
    expect(yearBudgetUsdCents(budgets, 2024)).toBe(0);
  });

  it("counts a row of exactly 0 as not set, so the other currency stands alone (D40)", () => {
    expect(yearBudgetUsdCents([budget(2026, 0), budget(2026, 1370000, "CAD")], 2026)).toBe(1000000);
    expect(yearBudgetUsdCents([budget(2026, 1000000), budget(2026, 0, "CAD")], 2026)).toBe(1000000);
    expect(yearBudgetUsdCents([budget(2026, 0), budget(2026, 0, "CAD")], 2026)).toBe(0);
  });

  it("ignores a currency that is neither USD nor CAD", () => {
    expect(yearBudgetUsdCents([budget(2026, 1000000, "EUR")], 2026)).toBe(0);
  });

  it("is 0 with no row at all", () => {
    expect(yearBudgetUsdCents([], 2026)).toBe(0);
  });
});

describe("allYearsBudgetUsdCents", () => {
  it("adds up the budget of every year, each year joined the same way", () => {
    const budgets = [
      budget(2025, 1000000),
      budget(2026, 2000000),
      budget(2026, 1370000, "CAD"),
      budget(2027, 500000, "CAD"),
      budget(2024, 0),
    ];
    expect(allYearsBudgetUsdCents(budgets)).toBe(1000000 + (2000000 + 1000000) + 364964);
  });

  it("converts each year on its own, so the total equals the sum of the yearly figures", () => {
    const budgets = [budget(2025, 500000, "CAD"), budget(2026, 500000, "CAD")];
    expect(allYearsBudgetUsdCents(budgets)).toBe(364964 + 364964); // not round(1,000,000 / 1.37) = 729927
  });

  it("is 0 with no row, or only rows of 0", () => {
    expect(allYearsBudgetUsdCents([])).toBe(0);
    expect(allYearsBudgetUsdCents([budget(2026, 0), budget(2026, 0, "CAD")])).toBe(0);
  });
});
