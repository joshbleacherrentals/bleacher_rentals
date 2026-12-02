import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { toEarnings, type RoiEarningRow } from "../utils/bleacherEarnings";
import type { RoiBleacher, RoiRange } from "../utils/gpsCosts";
import type { RoiCost } from "../utils/trackerCosts";

// docs/specs/accountant-roi-04-numbers.md §2.3 and §5. This project has no DOM test environment, so
// the hook is rendered to a string. The two data hooks and the converter are replaced by fakes: the
// data hooks are the subject of specs 02 and 03 and the converter of Dashboard & Analytics, each
// tested on its own. A fake records how it was called, which is how "a new range does not call the
// data hooks again" is checked: they take no range, and the converter gets the same pair.

type RevenueResult = {
  earnings: ReturnType<typeof toEarnings> | undefined;
  earningRows: RoiEarningRow[] | undefined;
  isLoading: boolean;
  error: Error | undefined;
};
type CostResult = {
  costs: RoiCost[] | undefined;
  bleachers: RoiBleacher[] | undefined;
  labels: Map<string, string> | undefined;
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

const EARNING_ROWS: RoiEarningRow[] = [
  {
    bleacherId: "B1",
    eventId: "E1",
    eventName: "Spring Fair",
    paymentId: "p1",
    day: "2026-11-03",
    currency: "CAD",
    paymentCents: 100_000,
    cents: 100_000,
  },
];
const LABELS = new Map([["T1", "Ada Lovelace"]]);

function setRevenue(patch: Partial<RevenueResult> = {}) {
  fakes.revenue = {
    earnings: toEarnings(EARNING_ROWS),
    earningRows: EARNING_ROWS,
    isLoading: false,
    error: undefined,
    ...patch,
  } satisfies RevenueResult;
}
function setCost(patch: Partial<CostResult> = {}) {
  fakes.cost = {
    costs: [
      {
        bleacherId: "B1",
        day: "2026-11-05",
        currency: "USD",
        cents: 30_000,
        kind: "tracker",
        sourceId: "T1",
      },
    ],
    bleachers: [bleacher("B1", 1)],
    labels: LABELS,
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
    setRevenue({ earnings: undefined, earningRows: undefined, isLoading: true });
    render(NOV);
    expect(seen!.isLoading).toBe(true);
    expect(seen!.numbers).toBeUndefined();
  });

  it("is loading while the cost data loads", () => {
    setCost({ costs: undefined, bleachers: undefined, labels: undefined, isLoading: true });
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
        {
          bleacherId: "B1",
          day: "2026-03-07",
          currency: "CAD",
          cents: 100,
          kind: "tracker",
          sourceId: "T1",
        },
        {
          bleacherId: "B1",
          day: "2026-01-02",
          currency: "USD",
          cents: 100,
          kind: "tracker",
          sourceId: "T2",
        },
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
    setRevenue({ earnings: undefined, earningRows: undefined, isLoading: true });
    setCost({ costs: undefined, bleachers: undefined, labels: undefined, isLoading: true });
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
    setRevenue({ earnings: undefined, earningRows: undefined, error: failure });
    render(NOV);
    expect(seen!.error).toBe(failure);
    expect(seen!.numbers).toBeUndefined();
    expect(seen!.isLoading).toBe(false);
  });

  it("gives the error of the cost data and no numbers", () => {
    const failure = new Error("cost read failed");
    setCost({ costs: undefined, bleachers: undefined, labels: undefined, error: failure });
    render(NOV);
    expect(seen!.error).toBe(failure);
    expect(seen!.numbers).toBeUndefined();
    expect(seen!.isLoading).toBe(false);
  });

  it("gives the first error of the two when both fail: the revenue's", () => {
    const first = new Error("revenue read failed");
    const second = new Error("cost read failed");
    setRevenue({ earnings: undefined, earningRows: undefined, error: first });
    setCost({ costs: undefined, bleachers: undefined, labels: undefined, error: second });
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

// docs/specs/accountant-roi-07-breakdown.md §2.1 and §5: what the modal is given. It is the same
// data the numbers are made of, so the two cannot disagree.
describe("useRoiData: the breakdown (spec 07)", () => {
  it("is there exactly when the numbers are", () => {
    render(NOV);
    expect(seen!.numbers).toBeDefined();
    expect(seen!.breakdown).toBeDefined();
  });

  it.each([
    [
      "the revenue data loads",
      () => setRevenue({ earnings: undefined, earningRows: undefined, isLoading: true }),
    ],
    [
      "the cost data loads",
      () => setCost({ costs: undefined, bleachers: undefined, labels: undefined, isLoading: true }),
    ],
    [
      "the converter has no rate and a request is open",
      () => setConverter({ status: "loading", rateFor: () => null }),
    ],
    [
      "the revenue data failed",
      () => setRevenue({ earnings: undefined, earningRows: undefined, error: new Error("x") }),
    ],
    [
      "the cost data failed",
      () =>
        setCost({
          costs: undefined,
          bleachers: undefined,
          labels: undefined,
          error: new Error("x"),
        }),
    ],
  ])("is not there when %s, and the numbers are not either", (_name, arrange) => {
    arrange();
    render(NOV);
    expect(seen!.numbers).toBeUndefined();
    expect(seen!.breakdown).toBeUndefined();
  });

  it("holds the rows, the costs, the live bleachers and the labels the data hooks gave, as they are", () => {
    render(NOV);
    const costs = (fakes.cost as CostResult).costs;
    expect(seen!.breakdown!.earningRows).toBe(EARNING_ROWS);
    expect(seen!.breakdown!.costs).toBe(costs);
    expect(seen!.breakdown!.bleachers).toBe((fakes.cost as CostResult).bleachers);
    expect(seen!.breakdown!.labels).toBe(LABELS);
  });

  it("holds the range of the tab and the Toronto day of today", () => {
    render(NOV);
    expect(seen!.breakdown!.range).toEqual(NOV);
    expect(seen!.breakdown!.today).toBe("2026-12-01");
    render(ALL_TIME);
    expect(seen!.breakdown!.range).toEqual(ALL_TIME);
  });

  it("holds the same rateFor as the numbers were worked out with", () => {
    const rateFor = (day: string) => (day === "2026-11-03" ? 0.5 : null);
    setConverter({ status: "ready", rateFor });
    render(NOV);
    expect(seen!.breakdown!.rates.rateFor).toBe(rateFor);
    // C$1,000.00 at 0.50: the number of the table and the rate in the breakdown are the same one.
    expect(seen!.numbers!.rows[0].revenueCents).toBeCloseTo(50_000, 6);
  });

  it("is the same data, so a new range changes only the range", () => {
    render(NOV);
    const first = seen!.breakdown!;
    render(DEC);
    const second = seen!.breakdown!;
    expect(second.earningRows).toBe(first.earningRows);
    expect(second.costs).toBe(first.costs);
    expect(second.labels).toBe(first.labels);
    expect(second.range).toEqual(DEC);
    expect(first.range).toEqual(NOV);
  });

  it("is still there for a converter that is unavailable: the fixed rate is the rate", () => {
    setConverter({ status: "unavailable", rateFor: () => null });
    render(NOV);
    expect(seen!.breakdown).toBeDefined();
    expect(seen!.breakdown!.rates.rateFor("2026-11-03")).toBeNull();
  });
});
