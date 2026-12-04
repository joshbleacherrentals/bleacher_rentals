import { describe, expect, it } from "vitest";
import {
  BUDGET_CURRENCIES,
  centsToAmountInput,
  checkBudget,
  DEFAULT_BUDGET_CURRENCY,
  formatBudgetAmount,
  parseBudgetAmount,
  parseBudgetYear,
  sortBudgets,
  type BudgetRow,
} from "./maintenanceBudgets";

const row = (
  id: string,
  year: number | null,
  currency: string | null,
  amount_cents: number | null = 100,
): BudgetRow => ({ id, year, currency, amount_cents });

describe("the currencies", () => {
  it("are USD and CAD, and a new budget starts with USD", () => {
    expect([...BUDGET_CURRENCIES]).toEqual(["USD", "CAD"]);
    expect(DEFAULT_BUDGET_CURRENCY).toBe("USD");
  });
});

describe("parseBudgetYear", () => {
  it("accepts any four-digit year, with the spaces around it trimmed", () => {
    for (const [raw, year] of [
      ["2026", 2026],
      [" 2026 ", 2026],
      ["1000", 1000],
      ["9999", 9999],
    ] as const) {
      expect(parseBudgetYear(raw), raw).toEqual({ ok: true, value: year });
    }
  });

  it("refuses anything else, with the same hint", () => {
    for (const raw of ["", "  ", "999", "0999", "20260", "26", "abc", "2026.5", "-2026", "20 26"]) {
      expect(parseBudgetYear(raw), raw).toEqual({
        ok: false,
        message: "Enter a four-digit year, for example 2026.",
      });
    }
  });
});

describe("parseBudgetAmount", () => {
  it("reads dollars and cents into cents, never through floating point", () => {
    for (const [raw, cents] of [
      ["10000", 1000000],
      ["10000.5", 1000050],
      ["10000.50", 1000050],
      ["10,000.50", 1000050],
      ["$10,000", 1000000],
      [" 12.34 ", 1234],
      ["0.01", 1],
      ["19.99", 1999],
      ["21474836.47", 2147483647],
    ] as const) {
      expect(parseBudgetAmount(raw), raw).toEqual({ ok: true, value: cents });
    }
  });

  it("refuses zero, empty, negative, text and more than two decimals", () => {
    for (const raw of ["", " ", "0", "0.00", "-5", "abc", "1.234", "1..2", "12.", ".5", "1e3"]) {
      expect(parseBudgetAmount(raw), raw).toEqual({
        ok: false,
        message: "Enter an amount greater than 0, for example 10000.50.",
      });
    }
  });

  it("refuses an amount that does not fit the database column (a 32-bit count of cents)", () => {
    for (const raw of ["21474836.48", "99999999999999999999", "1,000,000,000"]) {
      expect(parseBudgetAmount(raw), raw).toEqual({
        ok: false,
        message: "The amount is too large.",
      });
    }
  });
});

describe("centsToAmountInput / formatBudgetAmount", () => {
  it("writes cents back as the text of the field, always with two decimals", () => {
    expect(centsToAmountInput(1000050)).toBe("10000.50");
    expect(centsToAmountInput(1000000)).toBe("10000.00");
    expect(centsToAmountInput(5)).toBe("0.05");
    expect(centsToAmountInput(null)).toBe("");
  });

  it("shows the amount with thousands separators and two decimals, or a dash when it is empty", () => {
    expect(formatBudgetAmount(1000050)).toBe("10,000.50");
    expect(formatBudgetAmount(5)).toBe("0.05");
    expect(formatBudgetAmount(123456789)).toBe("1,234,567.89");
    expect(formatBudgetAmount(null)).toBe("—");
  });
});

describe("sortBudgets", () => {
  it("lists the newer years first, and USD before CAD within a year", () => {
    const sorted = sortBudgets([
      row("1", 2024, "USD"),
      row("2", 2026, "CAD"),
      row("3", 2026, "USD"),
      row("4", 2025, "CAD"),
    ]);
    expect(sorted.map((b) => b.id)).toEqual(["3", "2", "4", "1"]);
  });

  it("puts a row with no year last, and breaks a tie by id", () => {
    const sorted = sortBudgets([
      row("z", null, "USD"),
      row("b", 2026, "USD"),
      row("a", 2026, "USD"),
      row("c", 2026, null),
    ]);
    expect(sorted.map((b) => b.id)).toEqual(["a", "b", "c", "z"]);
  });

  it("does not change the list it was given", () => {
    const input = [row("1", 2024, "USD"), row("2", 2026, "USD")];
    sortBudgets(input);
    expect(input.map((b) => b.id)).toEqual(["1", "2"]);
  });
});

describe("checkBudget", () => {
  const budgets = [row("1", 2026, "USD", 1000000), row("2", 2026, "CAD", 500000)];
  const valid = { year: "2025", currency: "USD", amount: "10000.50" };

  it("returns the values to save: the year, the currency and the amount in cents", () => {
    expect(checkBudget(valid, budgets, null)).toEqual({
      ok: true,
      year: 2025,
      currency: "USD",
      amountCents: 1000050,
    });
  });

  it("names the field that is wrong", () => {
    expect(checkBudget({ ...valid, year: "26" }, budgets, null)).toMatchObject({
      ok: false,
      field: "year",
    });
    expect(checkBudget({ ...valid, currency: "EUR" }, budgets, null)).toEqual({
      ok: false,
      field: "currency",
      message: "Choose USD or CAD.",
    });
    expect(checkBudget({ ...valid, amount: "0" }, budgets, null)).toMatchObject({
      ok: false,
      field: "amount",
    });
  });

  it("refuses a second budget for the same year and currency, and says to edit the first", () => {
    expect(checkBudget({ ...valid, year: "2026" }, budgets, null)).toEqual({
      ok: false,
      field: "year",
      message: "A USD budget for 2026 already exists. Edit it instead.",
    });
    expect(checkBudget({ ...valid, year: "2026", currency: "CAD" }, budgets, null)).toEqual({
      ok: false,
      field: "year",
      message: "A CAD budget for 2026 already exists. Edit it instead.",
    });
  });

  it("allows the other currency for the same year, and the same currency for another year", () => {
    const onlyUsd = [row("1", 2026, "USD")];
    expect(checkBudget({ ...valid, year: "2026", currency: "CAD" }, onlyUsd, null).ok).toBe(true);
    expect(checkBudget({ ...valid, year: "2027", currency: "USD" }, onlyUsd, null).ok).toBe(true);
  });

  it("lets a budget keep its own year and currency when it is edited, and change any of the three", () => {
    expect(checkBudget({ year: "2026", currency: "USD", amount: "1.00" }, budgets, "1").ok).toBe(
      true,
    );
    expect(checkBudget({ year: "2030", currency: "CAD", amount: "1.00" }, budgets, "1").ok).toBe(
      true,
    );
  });

  it("still refuses to edit a budget into the year and currency of another one", () => {
    expect(checkBudget({ year: "2026", currency: "CAD", amount: "1.00" }, budgets, "1")).toEqual({
      ok: false,
      field: "year",
      message: "A CAD budget for 2026 already exists. Edit it instead.",
    });
  });

  it("ignores a stored row that has no year or no currency", () => {
    const odd = [row("9", null, "USD"), row("8", 2025, null)];
    expect(checkBudget(valid, odd, null).ok).toBe(true);
  });
});
