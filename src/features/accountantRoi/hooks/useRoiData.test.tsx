import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { toEarnings, type RoiEarningRow } from "../utils/bleacherEarnings";
import type { RoiBleacher, RoiRange } from "../utils/gpsCosts";
import { FIXED_RATES } from "../utils/roiCurrency";
import type { RoiCost } from "../utils/trackerCosts";

// docs/specs/accountant-roi-04-numbers.md §2.3 and §5, changed by
// docs/specs/accountant-roi-09-currency-switch.md §2.1, §2.5 and §5 (D54): the shown currency, and no
// exchange-rate service: every conversion is the fixed 1 USD = 1.37 CAD. This project has no DOM test
// environment, so the hook is rendered to a string. The two data hooks and the converter are replaced
// by fakes: the data hooks are the subject of specs 02 and 03 and the converter of Dashboard &
// Analytics, each tested on its own. A fake records how it was called, which is how "a new range does
// not call the data hooks again" is checked, and how "the converter is never asked" is.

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
    day: "2026-11-03",
    currency: "CAD",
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
function Probe({ range, currency }: { range: RoiRange; currency: "USD" | "CAD" }) {
  seen = useRoiData(range, currency);
  return null;
}
const render = (range: RoiRange, currency: "USD" | "CAD" = "USD") =>
  renderToStaticMarkup(<Probe range={range} currency={currency} />);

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
  it("gives the numbers of the range once the data is there", () => {
    render(NOV);
    expect(seen!.isLoading).toBe(false);
    expect(seen!.error).toBeUndefined();
    expect(seen!.numbers).toBeDefined();
    expect(seen!.numbers!.rows).toHaveLength(1);
    const row = seen!.numbers!.rows[0];
    expect(row.bleacherId).toBe("B1");
    expect(row.bleacherNumber).toBe(1);
    expect(row.revenueCents).toBeCloseTo(100_000 / 1.37, 6); // C$1,000.00 at the fixed rate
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
  it("never waits for a converter, whatever status it has (D54)", () => {
    for (const status of ["loading", "ready", "idle", "unavailable"] as const) {
      setConverter({ status, rateFor: () => null });
      render(NOV);
      expect(seen!.isLoading, status).toBe(false);
      expect(seen!.numbers, status).toBeDefined();
      expect(seen!.error).toBeUndefined();
    }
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
});

describe("useRoiData: one fixed rate, no rate service (D54)", () => {
  it("does not call the converter at all", () => {
    render(NOV);
    render(ALL_TIME, "CAD");
    expect(fakes.converterCalls).toEqual([]);
  });

  it("converts at 1.37 whatever the converter would have said, and counts no fallback", () => {
    setConverter({ status: "ready", rateFor: () => 0.5 });
    render(NOV);
    expect(seen!.numbers!.rows[0].revenueCents).toBeCloseTo(100_000 / 1.37, 6);
    expect(seen!.numbers!.fallbackCount).toBe(0);
  });

  it("converts a CAD amount of any day with the same rate, an old one too", () => {
    setRevenue({
      earnings: [
        { bleacherId: "B1", day: "2026-03-07", currency: "CAD", cents: 13_700 },
        { bleacherId: "B1", day: "2027-03-01", currency: "CAD", cents: 13_700 },
      ],
    });
    render(ALL_TIME);
    expect(seen!.numbers!.rows[0].revenueCents).toBeCloseTo(20_000, 6);
    expect(seen!.numbers!.fallbackCount).toBe(0);
  });

  it("holds FIXED_RATES in the breakdown, the same rate for any day", () => {
    render(NOV);
    expect(seen!.breakdown!.rates.rateFor("2026-11-03")).toBe(FIXED_RATES.rateFor("2026-11-03"));
    expect(seen!.breakdown!.rates.rateFor("1999-01-01")).toBe(
      seen!.breakdown!.rates.rateFor("2099-12-31"),
    );
  });
});

describe("useRoiData: the shown currency (D50)", () => {
  it("in USD the numbers are in USD: C$1,000.00 is $729.93 and the USD cost stays", () => {
    render(NOV, "USD");
    const row = seen!.numbers!.rows[0];
    expect(row.revenueCents).toBeCloseTo(100_000 / 1.37, 6);
    expect(row.costsCents).toBe(30_000);
  });

  it("in CAD the numbers are in CAD: the CAD revenue stays, the USD cost is multiplied by 1.37", () => {
    render(NOV, "CAD");
    const row = seen!.numbers!.rows[0];
    expect(row.revenueCents).toBe(100_000);
    expect(row.costsCents).toBeCloseTo(41_100, 6);
  });

  it("ROI and Margin are the same in both currencies", () => {
    render(NOV, "USD");
    const usd = seen!.numbers!.rows[0];
    render(NOV, "CAD");
    const cad = seen!.numbers!.rows[0];
    expect(cad.roi).toBeCloseTo(usd.roi!, 9);
    expect(cad.margin).toBeCloseTo(usd.margin!, 9);
  });

  it("hands the currency to the breakdown, so the modal and the cell agree", () => {
    render(NOV, "CAD");
    expect(seen!.breakdown!.currency).toBe("CAD");
    render(NOV, "USD");
    expect(seen!.breakdown!.currency).toBe("USD");
  });

  it("a switch does not call the data hooks with anything, and keeps their data", () => {
    render(NOV, "USD");
    const first = seen!.breakdown!;
    render(NOV, "CAD");
    const second = seen!.breakdown!;
    expect(fakes.revenueCalls.every((args) => args.length === 0)).toBe(true);
    expect(fakes.costCalls.every((args) => args.length === 0)).toBe(true);
    expect(second.earningRows).toBe(first.earningRows);
    expect(second.costs).toBe(first.costs);
  });

  it("GPS is converted: 2 days are 2 x 12,000 / 365 cents in USD and 1.37 times that in CAD", () => {
    setCost({ bleachers: [bleacher("B1", 1, "2026-11-29T15:00:00.000Z")], costs: [] });
    setRevenue({ earnings: [] });
    render(ALL_TIME, "USD");
    expect(seen!.numbers!.rows[0].costsCents).toBeCloseTo((12_000 / 365) * 3, 6);
    render(ALL_TIME, "CAD");
    expect(seen!.numbers!.rows[0].costsCents).toBeCloseTo((12_000 / 365) * 3 * 1.37, 6);
  });
});

describe("useRoiData: a new range", () => {
  it("does not call the data hooks with a range", () => {
    setRevenue({
      earnings: [
        { bleacherId: "B1", day: "2026-05-02", currency: "CAD", cents: 100 },
        { bleacherId: "B1", day: "2026-11-03", currency: "CAD", cents: 100_000 },
      ],
    });
    render(NOV);
    const first = seen!.numbers;

    render(DEC);
    const second = seen!.numbers;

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
    render(ALL_TIME);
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
});
