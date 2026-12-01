import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RoiEarning } from "../utils/bleacherEarnings";
import type { RoiBleacher, RoiRange } from "../utils/gpsCosts";
import type { RoiCost } from "../utils/trackerCosts";

// docs/specs/accountant-roi-04-numbers.md §2.3 and §5. This project has no DOM test environment, so
// the hook is rendered to a string. The two data hooks and the converter are replaced by fakes: the
// data hooks are the subject of specs 02 and 03 and the converter of Dashboard & Analytics, each
// tested on its own. A fake records how it was called, which is how "a new range does not call the
// data hooks again" is checked: they take no range, and the converter gets the same pair.

type RevenueResult = {
  earnings: RoiEarning[] | undefined;
  isLoading: boolean;
  error: Error | undefined;
};
type CostResult = {
  costs: RoiCost[] | undefined;
  bleachers: RoiBleacher[] | undefined;
  isLoading: boolean;
  error: Error | undefined;
};
type ConverterResult = {
  status: "idle" | "loading" | "ready" | "unavailable";
  rateFor: (day: string) => number | null;
};

const fakes = vi.hoisted(() => ({
  revenue: undefined as unknown,
  cost: undefined as unknown,
  converter: undefined as unknown,
  revenueCalls: [] as unknown[][],
  costCalls: [] as unknown[][],
  converterCalls: [] as unknown[],
}));

vi.mock("./useRoiRevenueData", () => ({
  useRoiRevenueData: (...args: unknown[]) => {
    fakes.revenueCalls.push(args);
    return fakes.revenue;
  },
}));
vi.mock("./useRoiCostData", () => ({
  useRoiCostData: (...args: unknown[]) => {
    fakes.costCalls.push(args);
    return fakes.cost;
  },
}));
vi.mock("@/features/dashboardAnalytics/hooks/useCadUsdRates", () => ({
  useCadUsdRates: (params: unknown) => {
    fakes.converterCalls.push(params);
    return fakes.converter;
  },
}));

const { useRoiData } = await import("./useRoiData");

const NOV: RoiRange = { from: "2026-11-01", to: "2026-11-30" };
const DEC: RoiRange = { from: "2026-12-01", to: "2026-12-31" };
const ALL_TIME: RoiRange = { from: null, to: null };

const bleacher = (id: string, number: number, created: string | null = null): RoiBleacher => ({
  id,
  bleacher_number: number,
  linxup_device_id: created ? `LX-${id}` : null,
  created_at: created,
});

function setRevenue(patch: Partial<RevenueResult> = {}) {
  fakes.revenue = {
    earnings: [{ bleacherId: "B1", day: "2026-11-03", currency: "CAD", cents: 100_000 }],
    isLoading: false,
    error: undefined,
    ...patch,
  } satisfies RevenueResult;
}
function setCost(patch: Partial<CostResult> = {}) {
  fakes.cost = {
    costs: [{ bleacherId: "B1", day: "2026-11-05", currency: "USD", cents: 30_000 }],
    bleachers: [bleacher("B1", 1)],
    isLoading: false,
    error: undefined,
    ...patch,
  } satisfies CostResult;
}
function setConverter(patch: Partial<ConverterResult> = {}) {
  fakes.converter = {
    status: "ready",
    rateFor: () => 0.73,
    ...patch,
  } satisfies ConverterResult;
}

let seen: ReturnType<typeof useRoiData> | null = null;
function Probe({ range }: { range: RoiRange }) {
  seen = useRoiData(range);
  return null;
}
const render = (range: RoiRange) => renderToStaticMarkup(<Probe range={range} />);

beforeEach(() => {
  // 2026-12-01 17:00 UTC is noon on Dec 1 in Toronto.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T17:00:00.000Z"));
  seen = null;
  fakes.revenueCalls = [];
  fakes.costCalls = [];
  fakes.converterCalls = [];
  setRevenue();
  setCost();
  setConverter();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useRoiData: the numbers", () => {
  it("gives the numbers of the range once the data and the rates are there", () => {
    render(NOV);
    expect(seen!.isLoading).toBe(false);
    expect(seen!.error).toBeUndefined();
    expect(seen!.numbers).toBeDefined();
    expect(seen!.numbers!.rows).toHaveLength(1);
    const row = seen!.numbers!.rows[0];
    expect(row.bleacherId).toBe("B1");
    expect(row.bleacherNumber).toBe(1);
    expect(row.revenueCents).toBeCloseTo(73_000, 6); // C$1,000.00 at the test rate 0.73
    expect(row.costsCents).toBe(30_000);
    expect(seen!.numbers!.fallbackCount).toBe(0);
  });

  it("works the numbers out of the range it is given", () => {
    render(DEC);
    expect(seen!.numbers!.rows[0].revenueCents).toBe(0);
    expect(seen!.numbers!.rows[0].costsCents).toBe(0);
  });

  it("takes the live bleachers of the cost data as the list (D13)", () => {
    setCost({ bleachers: [bleacher("B2", 2), bleacher("B1", 1)] });
    render(NOV);
    expect(seen!.numbers!.rows.map((r) => r.bleacherId)).toEqual(["B2", "B1"]);
  });
});

describe("useRoiData: loading", () => {
  it("is loading while the converter has no rate and a request is open", () => {
    setConverter({ status: "loading", rateFor: () => null });
    render(NOV);
    expect(seen!.isLoading).toBe(true);
    expect(seen!.numbers).toBeUndefined();
    expect(seen!.error).toBeUndefined();
  });

  it("is loading while the revenue data loads", () => {
    setRevenue({ earnings: undefined, isLoading: true });
    render(NOV);
    expect(seen!.isLoading).toBe(true);
    expect(seen!.numbers).toBeUndefined();
  });

  it("is loading while the cost data loads", () => {
    setCost({ costs: undefined, bleachers: undefined, isLoading: true });
    render(NOV);
    expect(seen!.isLoading).toBe(true);
    expect(seen!.numbers).toBeUndefined();
  });

  it("is not loading when the converter is ready, idle or unavailable", () => {
    for (const status of ["ready", "idle", "unavailable"] as const) {
      setConverter({ status });
      render(NOV);
      expect(seen!.isLoading).toBe(false);
      expect(seen!.numbers).toBeDefined();
    }
  });
});

describe("useRoiData: the rate service", () => {
  // D20
  it("uses 1.37 when the converter is unavailable, and counts it", () => {
    setConverter({ status: "unavailable", rateFor: () => null });
    render(NOV);
    expect(seen!.isLoading).toBe(false);
    expect(seen!.error).toBeUndefined(); // the service never gives an error (§2.3, 6)
    expect(seen!.numbers!.rows[0].revenueCents).toBeCloseTo(100_000 / 1.37, 6);
    expect(seen!.numbers!.fallbackCount).toBe(1);
  });

  // D22
  it("uses 1.37 for a day the ready converter has no rate for", () => {
    setConverter({ status: "ready", rateFor: (day) => (day >= "2026-06-01" ? 0.73 : null) });
    setRevenue({
      earnings: [{ bleacherId: "B1", day: "2026-03-07", currency: "CAD", cents: 13_700 }],
    });
    render(ALL_TIME);
    expect(seen!.numbers!.rows[0].revenueCents).toBe(10_000);
    expect(seen!.numbers!.fallbackCount).toBe(1);
  });

  it("asks the converter for the oldest CAD day and today, taken from both lists", () => {
    setRevenue({
      earnings: [{ bleacherId: "B1", day: "2026-05-02", currency: "CAD", cents: 100 }],
    });
    setCost({
      costs: [
        { bleacherId: "B1", day: "2026-03-07", currency: "CAD", cents: 100 },
        { bleacherId: "B1", day: "2026-01-02", currency: "USD", cents: 100 },
      ],
    });
    render(NOV);
    expect(fakes.converterCalls.at(-1)).toEqual({
      oldestCadDay: "2026-03-07",
      today: "2026-12-01",
    });
  });

  it("asks nothing with no CAD amount: the converter gets no day", () => {
    setConverter({ status: "idle", rateFor: () => null });
    setRevenue({
      earnings: [{ bleacherId: "B1", day: "2026-11-03", currency: "USD", cents: 50_000 }],
    });
    render(NOV);
    expect(fakes.converterCalls.at(-1)).toEqual({ oldestCadDay: null, today: "2026-12-01" });
    expect(seen!.isLoading).toBe(false);
    expect(seen!.numbers!.rows[0].revenueCents).toBe(50_000);
    expect(seen!.numbers!.fallbackCount).toBe(0);
  });

  it("asks nothing while the data is still loading", () => {
    setRevenue({ earnings: undefined, isLoading: true });
    setCost({ costs: undefined, bleachers: undefined, isLoading: true });
    render(NOV);
    expect(fakes.converterCalls.at(-1)).toEqual({ oldestCadDay: null, today: "2026-12-01" });
  });
});

describe("useRoiData: a new range", () => {
  it("does not call the data hooks with a range, and does not change what the converter is asked", () => {
    setRevenue({
      earnings: [
        { bleacherId: "B1", day: "2026-05-02", currency: "CAD", cents: 100 },
        { bleacherId: "B1", day: "2026-11-03", currency: "CAD", cents: 100_000 },
      ],
    });
    render(NOV);
    const first = seen!.numbers;
    const askedFirst = fakes.converterCalls.at(-1);

    render(DEC);
    const second = seen!.numbers;
    const askedSecond = fakes.converterCalls.at(-1);

    // The oldest CAD day is over every amount, whatever the range, so the service is not asked again.
    expect(askedFirst).toEqual({ oldestCadDay: "2026-05-02", today: "2026-12-01" });
    expect(askedSecond).toEqual(askedFirst);
    // The data hooks have no range to depend on.
    expect(fakes.revenueCalls.every((args) => args.length === 0)).toBe(true);
    expect(fakes.costCalls.every((args) => args.length === 0)).toBe(true);
    // Only the numbers change.
    expect(first!.rows[0].revenueCents).toBeGreaterThan(0);
    expect(second!.rows[0].revenueCents).toBe(0);
  });
});

describe("useRoiData: today", () => {
  it("is the Toronto day of now: 03:00 UTC on Dec 1 is still Nov 30", () => {
    vi.setSystemTime(new Date("2026-12-01T03:00:00.000Z"));
    setCost({ bleachers: [bleacher("B1", 1, "2026-11-29T15:00:00.000Z")] });
    setRevenue({ earnings: [] });
    setConverter({ status: "idle", rateFor: () => null });
    render(ALL_TIME);
    expect(fakes.converterCalls.at(-1)).toMatchObject({ today: "2026-11-30" });
    // GPS: Nov 29 and Nov 30 are 2 days (not 3), at 12,000 / 365 cents a day.
    expect(seen!.numbers!.rows[0].costsCents).toBeCloseTo((12_000 / 365) * 2 + 30_000, 6);
  });
});

describe("useRoiData: errors", () => {
  it("gives the error of the revenue data and no numbers", () => {
    const failure = new Error("revenue read failed");
    setRevenue({ earnings: undefined, error: failure });
    render(NOV);
    expect(seen!.error).toBe(failure);
    expect(seen!.numbers).toBeUndefined();
    expect(seen!.isLoading).toBe(false);
  });

  it("gives the error of the cost data and no numbers", () => {
    const failure = new Error("cost read failed");
    setCost({ costs: undefined, bleachers: undefined, error: failure });
    render(NOV);
    expect(seen!.error).toBe(failure);
    expect(seen!.numbers).toBeUndefined();
    expect(seen!.isLoading).toBe(false);
  });

  it("gives the first error of the two when both fail: the revenue's", () => {
    const first = new Error("revenue read failed");
    const second = new Error("cost read failed");
    setRevenue({ earnings: undefined, error: first });
    setCost({ costs: undefined, bleachers: undefined, error: second });
    render(NOV);
    expect(seen!.error).toBe(first);
    expect(seen!.numbers).toBeUndefined();
  });

  it("has no error and numbers when the data is fine", () => {
    render(NOV);
    expect(seen!.error).toBeUndefined();
    expect(seen!.numbers).toBeDefined();
  });
});
