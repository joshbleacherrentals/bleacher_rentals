import { describe, expect, it } from "vitest";
import {
  FALLBACK_CAD_PER_USD,
  FIXED_RATES,
  oldestCadDay,
  toShownCents,
  type RoiAmountInput,
} from "./roiCurrency";

// docs/specs/accountant-roi-09-currency-switch.md §1 (R27, R28) and §3 (E40): an amount shown in USD
// or in CAD, with the rate of the tab fixed at 1 USD = 1.37 CAD. Spec 04 §3 (E12, E17) before it.

/** A converter that knows one rate for one day and nothing else. */
const rateOn = (day: string, rate: number) => ({
  rateFor: (d: string) => (d === day ? rate : null),
});
const noRates = { rateFor: () => null };

describe("the fixed rate", () => {
  it("is 1 USD = 1.37 CAD (D54)", () => {
    expect(FALLBACK_CAD_PER_USD).toBe(1.37);
  });

  it("FIXED_RATES gives the same rate, USD per 1 CAD, for every day", () => {
    expect(FIXED_RATES.rateFor("2026-11-10")).toBeCloseTo(1 / 1.37, 12);
    expect(FIXED_RATES.rateFor("1999-01-01")).toBe(FIXED_RATES.rateFor("2099-12-31"));
    expect(FIXED_RATES.rateFor("2026-11-10")).toBe(1 / FALLBACK_CAD_PER_USD);
  });
});

describe("toShownCents: shown in USD", () => {
  // E12
  it("converts C$1,000.00 with the rate of its day, and that is not a fallback", () => {
    const result = toShownCents(
      { day: "2026-11-10", currency: "CAD", cents: 100_000 },
      "USD",
      rateOn("2026-11-10", 0.73),
    );
    expect(result.cents).toBeCloseTo(73_000, 6);
    expect(result.usedFallback).toBe(false);
  });

  // E12, D22
  it("converts a CAD amount on a day with no rate with 1.37, and says so", () => {
    const result = toShownCents(
      { day: "2026-03-07", currency: "CAD", cents: 100_000 },
      "USD",
      noRates,
    );
    expect(result.cents).toBeCloseTo(72_992.7, 1);
    expect(result.usedFallback).toBe(true);
  });

  // E12
  it("turns C$137.00 with no rate into exactly $100.00", () => {
    const result = toShownCents(
      { day: "2026-03-07", currency: "CAD", cents: 13_700 },
      "USD",
      noRates,
    );
    expect(result.cents).toBe(10_000);
    expect(result.usedFallback).toBe(true);
  });

  it("asks the converter for the day of the amount", () => {
    const asked: string[] = [];
    toShownCents({ day: "2026-05-02", currency: "CAD", cents: 100 }, "USD", {
      rateFor: (day) => {
        asked.push(day);
        return 0.7;
      },
    });
    expect(asked).toEqual(["2026-05-02"]);
  });

  it("takes a USD amount as it is, and never asks for a rate", () => {
    let asked = 0;
    const result = toShownCents({ day: "2026-11-10", currency: "USD", cents: 12_345.678 }, "USD", {
      rateFor: () => {
        asked += 1;
        return 0.5;
      },
    });
    expect(result).toEqual({ cents: 12_345.678, usedFallback: false });
    expect(asked).toBe(0);
  });

  it("does not round: the result keeps its fractional cents (D16)", () => {
    const result = toShownCents(
      { day: "2026-11-10", currency: "CAD", cents: 1 },
      "USD",
      rateOn("2026-11-10", 0.7312345),
    );
    expect(result.cents).toBeCloseTo(0.7312345, 12);
  });

  it("keeps the sign of a refund", () => {
    const result = toShownCents(
      { day: "2026-03-07", currency: "CAD", cents: -13_700 },
      "USD",
      noRates,
    );
    expect(result.cents).toBe(-10_000);
    expect(result.usedFallback).toBe(true);
  });

  it("gives 0 for a zero amount, with or without a rate", () => {
    expect(toShownCents({ day: "2026-11-10", currency: "USD", cents: 0 }, "USD", noRates)).toEqual({
      cents: 0,
      usedFallback: false,
    });
    expect(
      toShownCents(
        { day: "2026-11-10", currency: "CAD", cents: 0 },
        "USD",
        rateOn("2026-11-10", 0.73),
      ),
    ).toEqual({ cents: 0, usedFallback: false });
  });
});

describe("toShownCents: shown in CAD (R28)", () => {
  it("takes a CAD amount as it is, and never asks for a rate", () => {
    let asked = 0;
    const result = toShownCents({ day: "2026-11-10", currency: "CAD", cents: 137_000.5 }, "CAD", {
      rateFor: () => {
        asked += 1;
        return 0.5;
      },
    });
    expect(result).toEqual({ cents: 137_000.5, usedFallback: false });
    expect(asked).toBe(0);
  });

  it("divides a USD amount by the rate of its day: $730.00 at 0.73 is C$1,000.00", () => {
    const result = toShownCents(
      { day: "2026-11-10", currency: "USD", cents: 73_000 },
      "CAD",
      rateOn("2026-11-10", 0.73),
    );
    expect(result.cents).toBeCloseTo(100_000, 6);
    expect(result.usedFallback).toBe(false);
  });

  it("multiplies a USD amount by 1.37 when the day has no rate, and says so", () => {
    const result = toShownCents(
      { day: "2026-03-07", currency: "USD", cents: 100_000 },
      "CAD",
      noRates,
    );
    expect(result.cents).toBeCloseTo(137_000, 6);
    expect(result.usedFallback).toBe(true);
  });

  it("asks the converter for the day of the amount", () => {
    const asked: string[] = [];
    toShownCents({ day: "2026-05-02", currency: "USD", cents: 100 }, "CAD", {
      rateFor: (day) => {
        asked.push(day);
        return 0.7;
      },
    });
    expect(asked).toEqual(["2026-05-02"]);
  });

  it("keeps the sign, does not round and gives 0 for 0", () => {
    expect(
      toShownCents({ day: "2026-03-07", currency: "USD", cents: -100 }, "CAD", noRates).cents,
    ).toBeCloseTo(-137, 9);
    expect(
      toShownCents(
        { day: "2026-11-10", currency: "USD", cents: 1 },
        "CAD",
        rateOn("2026-11-10", 0.7312345),
      ).cents,
    ).toBeCloseTo(1 / 0.7312345, 12);
    // A zero amount with no rate is still marked, as a zero CAD amount is in USD: the mark is about
    // the rate, not the size.
    expect(toShownCents({ day: "2026-11-10", currency: "USD", cents: 0 }, "CAD", noRates)).toEqual({
      cents: 0,
      usedFallback: true,
    });
    expect(
      toShownCents(
        { day: "2026-11-10", currency: "USD", cents: 0 },
        "CAD",
        rateOn("2026-11-10", 0.73),
      ),
    ).toEqual({ cents: 0, usedFallback: false });
  });
});

describe("toShownCents with FIXED_RATES: E40 (D54)", () => {
  const shown = (amount: RoiAmountInput, to: "USD" | "CAD") =>
    toShownCents(amount, to, FIXED_RATES);

  it("100,000 USD shown in CAD is 137,000, and 137,000 CAD shown in USD is 100,000", () => {
    expect(shown({ day: "2026-11-10", currency: "USD", cents: 100_000 }, "CAD").cents).toBeCloseTo(
      137_000,
      6,
    );
    expect(shown({ day: "2026-11-10", currency: "CAD", cents: 137_000 }, "USD").cents).toBeCloseTo(
      100_000,
      6,
    );
  });

  it("an amount in the shown currency is as it is, in both", () => {
    expect(shown({ day: "2026-11-10", currency: "USD", cents: 100_000 }, "USD").cents).toBe(
      100_000,
    );
    expect(shown({ day: "2026-11-10", currency: "CAD", cents: 137_000 }, "CAD").cents).toBe(
      137_000,
    );
  });

  it("the day does not matter, in either direction, and nothing is a fallback", () => {
    for (const day of ["1999-01-01", "2026-11-10", "2027-03-01", "2099-12-31"]) {
      const toCad = shown({ day, currency: "USD", cents: 100_000 }, "CAD");
      const toUsd = shown({ day, currency: "CAD", cents: 137_000 }, "USD");
      expect(toCad.cents).toBeCloseTo(137_000, 6);
      expect(toUsd.cents).toBeCloseTo(100_000, 6);
      expect(toCad.usedFallback).toBe(false);
      expect(toUsd.usedFallback).toBe(false);
    }
  });

  it("there and back is the same amount", () => {
    const there = shown({ day: "2026-11-10", currency: "USD", cents: 389_500 }, "CAD").cents;
    const back = shown({ day: "2026-11-10", currency: "CAD", cents: there }, "USD").cents;
    expect(back).toBeCloseTo(389_500, 6);
  });
});

describe("oldestCadDay", () => {
  const amount = (day: string, currency: "USD" | "CAD"): RoiAmountInput => ({
    day,
    currency,
    cents: 100,
  });

  // E17
  it("is the oldest day among the CAD amounts of both lists", () => {
    const earnings = [amount("2026-05-02", "CAD")];
    const costs = [amount("2026-03-07", "CAD"), amount("2026-01-02", "USD")];
    expect(oldestCadDay(earnings, costs)).toBe("2026-03-07");
  });

  // E17
  it("is null when every amount is USD", () => {
    expect(oldestCadDay([amount("2026-05-02", "USD")], [amount("2026-01-02", "USD")])).toBeNull();
  });

  it("is null with no amount at all", () => {
    expect(oldestCadDay([], [])).toBeNull();
    expect(oldestCadDay()).toBeNull();
  });

  it("does not depend on which list holds the oldest day", () => {
    expect(oldestCadDay([amount("2026-02-01", "CAD")], [amount("2026-04-01", "CAD")])).toBe(
      "2026-02-01",
    );
    expect(oldestCadDay([amount("2026-04-01", "CAD")], [amount("2026-02-01", "CAD")])).toBe(
      "2026-02-01",
    );
  });

  it("works over one list, and over a list that is empty beside a full one", () => {
    expect(oldestCadDay([amount("2026-06-15", "CAD"), amount("2026-06-01", "CAD")])).toBe(
      "2026-06-01",
    );
    expect(oldestCadDay([], [amount("2026-06-15", "CAD")])).toBe("2026-06-15");
  });
});
