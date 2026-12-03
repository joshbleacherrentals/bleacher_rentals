import { describe, expect, it } from "vitest";
import {
  FALLBACK_CAD_PER_USD,
  oldestCadDay,
  toUsdCents,
  usdRate,
  type RoiAmountInput,
} from "./roiCurrency";

// docs/specs/accountant-roi-04-numbers.md §3 (E12, E17) and §5.

/** A converter that knows one rate for one day and nothing else. */
const rateOn = (day: string, rate: number) => ({
  rateFor: (d: string) => (d === day ? rate : null),
});
const noRates = { rateFor: () => null };

describe("the fixed rate", () => {
  it("is 1 USD = 1.37 CAD (D20)", () => {
    expect(FALLBACK_CAD_PER_USD).toBe(1.37);
  });
});

describe("toUsdCents", () => {
  // E12
  it("converts C$1,000.00 with the rate of its day, and that is not a fallback", () => {
    const result = toUsdCents(
      { day: "2026-11-10", currency: "CAD", cents: 100_000 },
      rateOn("2026-11-10", 0.73),
    );
    expect(result.usdCents).toBeCloseTo(73_000, 6);
    expect(result.usedFallback).toBe(false);
  });

  // E12, D22
  it("converts a CAD amount on a day with no rate with 1.37, and says so", () => {
    const result = toUsdCents({ day: "2026-03-07", currency: "CAD", cents: 100_000 }, noRates);
    expect(result.usdCents).toBeCloseTo(72_992.7, 1);
    expect(result.usedFallback).toBe(true);
  });

  // E12
  it("turns C$137.00 with no rate into exactly $100.00", () => {
    const result = toUsdCents({ day: "2026-03-07", currency: "CAD", cents: 13_700 }, noRates);
    expect(result.usdCents).toBe(10_000);
    expect(result.usedFallback).toBe(true);
  });

  it("asks the converter for the day of the amount", () => {
    const asked: string[] = [];
    toUsdCents(
      { day: "2026-05-02", currency: "CAD", cents: 100 },
      {
        rateFor: (day) => {
          asked.push(day);
          return 0.7;
        },
      },
    );
    expect(asked).toEqual(["2026-05-02"]);
  });

  it("takes a USD amount as it is, and never asks for a rate", () => {
    let asked = 0;
    const result = toUsdCents(
      { day: "2026-11-10", currency: "USD", cents: 12_345.678 },
      {
        rateFor: () => {
          asked += 1;
          return 0.5;
        },
      },
    );
    expect(result).toEqual({ usdCents: 12_345.678, usedFallback: false });
    expect(asked).toBe(0);
  });

  it("does not round: the result keeps its fractional cents (D16)", () => {
    const result = toUsdCents(
      { day: "2026-11-10", currency: "CAD", cents: 1 },
      rateOn("2026-11-10", 0.7312345),
    );
    expect(result.usdCents).toBeCloseTo(0.7312345, 12);
  });

  it("keeps the sign of a refund", () => {
    const result = toUsdCents({ day: "2026-03-07", currency: "CAD", cents: -13_700 }, noRates);
    expect(result.usdCents).toBe(-10_000);
    expect(result.usedFallback).toBe(true);
  });

  it("gives 0 for a zero amount, with or without a rate", () => {
    expect(toUsdCents({ day: "2026-11-10", currency: "USD", cents: 0 }, noRates)).toEqual({
      usdCents: 0,
      usedFallback: false,
    });
    expect(
      toUsdCents({ day: "2026-11-10", currency: "CAD", cents: 0 }, rateOn("2026-11-10", 0.73)),
    ).toEqual({ usdCents: 0, usedFallback: false });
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

// docs/specs/accountant-roi-07-breakdown.md §2.1 and §5 (R17): the rate a row shows.
describe("usdRate", () => {
  it("a USD row has no rate and is not a fallback, and the converter is not asked", () => {
    let asked = 0;
    const result = usdRate("2026-11-10", "USD", {
      rateFor: () => {
        asked += 1;
        return 0.5;
      },
    });
    expect(result).toEqual({ rate: null, usedFallback: false });
    expect(asked).toBe(0);
  });

  it("a CAD row has the rate of its day, and that is not a fallback", () => {
    expect(usdRate("2026-11-10", "CAD", rateOn("2026-11-10", 0.74))).toEqual({
      rate: 0.74,
      usedFallback: false,
    });
  });

  it("a CAD row on a day with no rate has 1 / 1.37 and is marked", () => {
    const result = usdRate("2026-03-07", "CAD", noRates);
    expect(result.rate).toBeCloseTo(0.729927, 6);
    expect(result.rate).toBe(1 / FALLBACK_CAD_PER_USD);
    expect(result.usedFallback).toBe(true);
  });

  it("a CAD row on another day than the one the converter knows is a fallback", () => {
    expect(usdRate("2026-11-11", "CAD", rateOn("2026-11-10", 0.74)).usedFallback).toBe(true);
  });

  it("asks the converter for the day of the row", () => {
    const asked: string[] = [];
    usdRate("2026-05-02", "CAD", {
      rateFor: (day) => {
        asked.push(day);
        return 0.7;
      },
    });
    expect(asked).toEqual(["2026-05-02"]);
  });

  it("agrees with toUsdCents about which row is a fallback", () => {
    const converters = [noRates, rateOn("2026-11-10", 0.74)];
    for (const rates of converters) {
      for (const currency of ["USD", "CAD"] as const) {
        const amount = { day: "2026-11-10", currency, cents: 1_000 };
        expect(usdRate(amount.day, currency, rates).usedFallback).toBe(
          toUsdCents(amount, rates).usedFallback,
        );
      }
    }
  });
});
