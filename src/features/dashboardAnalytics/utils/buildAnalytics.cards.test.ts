import { describe, expect, it } from "vitest";
import {
  ALL_TIME,
  bleacher,
  budget,
  damageReport,
  figuresOf,
  repair,
  service,
  yearOf,
} from "./analyticsFixture";

// docs/specs/dashboard-analytics-04-data-numbers.md §2.4 and §5: the five cards and the CAD counters.

describe("Total Fleet Maintenance Spend", () => {
  it("adds a USD repair as it is and converts a CAD repair at its rate (C$100.00 at 0.7 is $70.00)", () => {
    const { cards, cad } = figuresOf(
      {
        repairs: [repair({ id: "r1" }), repair({ id: "r2", currency: "CAD" })],
        services: [
          service({ id: "s1", repairId: "r1", laborCents: 10000, partsCents: 5000 }),
          service({ id: "s2", repairId: "r2", laborCents: 10000 }),
        ],
      },
      ALL_TIME,
      () => 0.7,
    );
    expect(cards.totalSpendCents).toBe(15000 + 7000);
    expect(cad).toEqual({ converted: 1, withoutRate: 0 });
  });

  it("converts a CAD repair whole, not service by service (R2, D37)", () => {
    // Three services of 1 cent at 0.5: each alone rounds to 1 cent (3 in all), the sum 3 rounds to 2.
    const { cards } = figuresOf(
      {
        repairs: [repair({ id: "r1", currency: "CAD" })],
        services: [
          service({ id: "s1", repairId: "r1", laborCents: 1 }),
          service({ id: "s2", repairId: "r1", partsCents: 1 }),
          service({ id: "s3", repairId: "r1", taxCents: 1 }),
        ],
      },
      ALL_TIME,
      () => 0.5,
    );
    expect(cards.totalSpendCents).toBe(2);
  });

  it("takes the rate of the Repair from day of each CAD repair (D6)", () => {
    const rateFor = (day: string) =>
      day === "2026-03-10" ? 0.5 : day === "2026-04-01" ? 0.8 : null;
    const { cards } = figuresOf(
      {
        repairs: [
          repair({ id: "r1", currency: "CAD", eventStart: "2026-03-10", costCents: 1000 }),
          repair({ id: "r2", currency: "CAD", eventStart: "2026-04-01", costCents: 1000 }),
        ],
      },
      ALL_TIME,
      rateFor,
    );
    expect(cards.totalSpendCents).toBe(500 + 800);
  });

  it("never asks for a rate for a USD repair", () => {
    const { cards } = figuresOf(
      { repairs: [repair({ id: "r1", costCents: 4200 })] },
      ALL_TIME,
      () => {
        throw new Error("no rate is needed for USD");
      },
    );
    expect(cards.totalSpendCents).toBe(4200);
  });

  it("counts a repair of every status (D12)", () => {
    const statuses = [
      "inbound",
      "triaged",
      "waiting_repair",
      "in_repair",
      "confirm_repair",
      "completed",
    ] as const;
    const repairs = statuses.map((status, i) =>
      repair({ id: `r${i}`, status, costCents: (i + 1) * 100 }),
    );
    expect(figuresOf({ repairs }).cards.totalSpendCents).toBe(100 + 200 + 300 + 400 + 500 + 600);
  });

  it("filters by the first four digits of the Repair from day (D12)", () => {
    const repairs = [
      repair({ id: "a", eventStart: "2025-12-31", costCents: 1000 }),
      repair({ id: "b", eventStart: "2026-01-01", costCents: 2000 }),
      repair({ id: "c", eventStart: "2026-12-31", costCents: 4000 }),
    ];
    expect(figuresOf({ repairs }, yearOf(2026)).cards.totalSpendCents).toBe(6000);
    expect(figuresOf({ repairs }, yearOf(2025)).cards.totalSpendCents).toBe(1000);
    expect(figuresOf({ repairs }, ALL_TIME).cards.totalSpendCents).toBe(7000);
    expect(figuresOf({ repairs }, yearOf(2024)).cards.totalSpendCents).toBe(0);
  });

  it("is the sum of the four amounts of the services when a repair has services, not its cost_cents", () => {
    const { cards } = figuresOf({
      repairs: [repair({ id: "r1", costCents: 9999 })],
      services: [
        service({ id: "s1", repairId: "r1", laborCents: 100, partsCents: 200 }),
        service({ id: "s2", repairId: "r1", taxCents: 30, freightCents: 20 }),
      ],
    });
    expect(cards.totalSpendCents).toBe(350);
  });

  it("is the stored cost_cents when a repair has no service (R3)", () => {
    const { cards } = figuresOf({ repairs: [repair({ id: "r1", costCents: 777 })] });
    expect(cards.totalSpendCents).toBe(777);
  });

  it("ignores a service whose repair is not in the list", () => {
    const { cards } = figuresOf({
      repairs: [repair({ id: "r1" })],
      services: [service({ id: "s1", repairId: "gone", laborCents: 5000 })],
    });
    expect(cards.totalSpendCents).toBe(0);
  });
});

describe("CAD counters (R4, D9, D10)", () => {
  it("leaves a CAD repair with no rate out of every figure and counts it in withoutRate", () => {
    const { cards, cad, zones } = figuresOf({
      repairs: [
        repair({ id: "r1", costCents: 1000 }),
        repair({ id: "r2", currency: "CAD", costCents: 5000 }),
      ],
    });
    expect(cards.totalSpendCents).toBe(1000);
    expect(zones.total.workOrders).toBe(1);
    expect(cad).toEqual({ converted: 0, withoutRate: 1 });
  });

  it("counts only the CAD repairs of the period", () => {
    const repairs = [
      repair({ id: "r1", currency: "CAD", eventStart: "2025-06-01", costCents: 100 }),
      repair({ id: "r2", currency: "CAD", eventStart: "2026-06-01", costCents: 100 }),
      repair({ id: "r3", currency: "CAD", eventStart: "2026-07-01", costCents: 100 }),
    ];
    const rateFor = (day: string) => (day >= "2026-07-01" ? 0.7 : null);
    expect(figuresOf({ repairs }, yearOf(2026), rateFor).cad).toEqual({
      converted: 1,
      withoutRate: 1,
    });
    expect(figuresOf({ repairs }, yearOf(2025), rateFor).cad).toEqual({
      converted: 0,
      withoutRate: 1,
    });
    expect(figuresOf({ repairs }, ALL_TIME, rateFor).cad).toEqual({
      converted: 1,
      withoutRate: 2,
    });
  });

  it("has no CAD repair, so both counters are 0", () => {
    expect(figuresOf({ repairs: [repair({ id: "r1" })] }).cad).toEqual({
      converted: 0,
      withoutRate: 0,
    });
  });

  it("returns the period it was given", () => {
    expect(figuresOf({}, yearOf(2025)).period).toEqual({ kind: "year", year: 2025 });
    expect(figuresOf({}, ALL_TIME).period).toEqual({ kind: "all" });
  });
});

describe("Bleachers Ready (D16 for today, spec 07 D47 and D48)", () => {
  const five = ["b1", "b2", "b3", "b4", "b5"].map((id) => bleacher({ id }));
  const major = (id: string, bleacherId: string) => damageReport(id, bleacherId, true);
  const minor = (id: string, bleacherId: string) => damageReport(id, bleacherId, false);

  it("is the request's example: 100 bleachers, 53 open reports, major on only 3 bleachers", () => {
    const bleachers = Array.from({ length: 100 }, (_, i) => bleacher({ id: `b${i}` }));
    // 53 reports in all: 3 major (one on each of b0, b1, b2) and 50 minor on b0 to b49.
    const damageReports = [
      major("m0", "b0"),
      major("m1", "b1"),
      major("m2", "b2"),
      ...Array.from({ length: 50 }, (_, i) => minor(`n${i}`, `b${i}`)),
    ];
    expect(damageReports).toHaveLength(53);
    const { ready } = figuresOf({ bleachers, damageReports }).cards;
    expect(ready).toEqual({ ready: 97, total: 100, ratio: 0.97 });
  });

  it("counts a bleacher with several major reports once", () => {
    const { ready } = figuresOf({
      bleachers: five,
      damageReports: [major("d1", "b1"), major("d2", "b1"), major("d3", "b1"), major("d4", "b2")],
    }).cards;
    expect(ready).toEqual({ ready: 3, total: 5, ratio: 3 / 5 });
  });

  it("is not blocked by a bleacher with a minor report alone, or a minor and no major", () => {
    const { ready } = figuresOf({
      bleachers: five,
      damageReports: [minor("d1", "b1"), minor("d2", "b1"), minor("d3", "b2")],
    }).cards;
    expect(ready).toEqual({ ready: 5, total: 5, ratio: 1 });
  });

  it("is blocked by a bleacher that has a major and a minor report, once", () => {
    const { ready } = figuresOf({
      bleachers: five,
      damageReports: [minor("d1", "b1"), major("d2", "b1")],
    }).cards;
    expect(ready).toEqual({ ready: 4, total: 5, ratio: 4 / 5 });
  });

  it("is blocked by a major report on a bleacher that is in no repair at all", () => {
    const { ready } = figuresOf({
      bleachers: five,
      repairs: [],
      repairBleachers: [],
      damageReports: [major("d1", "b5")],
    }).cards;
    expect(ready).toEqual({ ready: 4, total: 5, ratio: 4 / 5 });
  });

  it("never counts a major report on a bleacher that is not live", () => {
    const { ready } = figuresOf({
      bleachers: five,
      damageReports: [major("d1", "deleted-bleacher")],
    }).cards;
    expect(ready).toEqual({ ready: 5, total: 5, ratio: 1 });
  });

  it("is all ready with no report", () => {
    expect(figuresOf({ bleachers: five }).cards.ready).toEqual({ ready: 5, total: 5, ratio: 1 });
  });

  it("is 0 of 0 with ratio 0 when there is no bleacher", () => {
    expect(figuresOf({}).cards.ready).toEqual({ ready: 0, total: 0, ratio: 0 });
    expect(figuresOf({ damageReports: [major("d1", "b1")] }).cards.ready).toEqual({
      ready: 0,
      total: 0,
      ratio: 0,
    });
  });

  it("is about today: it ignores the year, All time and the rates", () => {
    const inputs = {
      bleachers: five,
      damageReports: [major("d1", "b1"), major("d2", "b2"), minor("d3", "b3")],
      repairs: [
        repair({ id: "r1", eventStart: "2020-01-01" }),
        repair({ id: "r2", eventStart: "2026-05-01", currency: "CAD" }),
      ],
    };
    const expected = { ready: 3, total: 5, ratio: 3 / 5 };
    for (const period of [ALL_TIME, yearOf(2026), yearOf(2020), yearOf(1999)]) {
      expect(figuresOf(inputs, period).cards.ready).toEqual(expected);
      expect(figuresOf(inputs, period, () => 0.7).cards.ready).toEqual(expected);
    }
  });

  it("is not changed by repairs: any status, a CAD repair with no rate, a repair holding a bleacher", () => {
    const statuses = [
      "inbound",
      "triaged",
      "waiting_repair",
      "in_repair",
      "confirm_repair",
      "completed",
    ] as const;
    const repairs = [
      ...statuses.map((status, i) => repair({ id: `r${i}`, status })),
      repair({ id: "rc", currency: "CAD" }),
    ];
    const repairBleachers = [
      ...statuses.map((_, i) => ({ repairId: `r${i}`, bleacherId: `b${(i % 5) + 1}` })),
      { repairId: "rc", bleacherId: "b5" },
    ];
    const damageReports = [major("d1", "b2")];
    expect(
      figuresOf({ bleachers: five, damageReports, repairs, repairBleachers }).cards.ready,
    ).toEqual(figuresOf({ bleachers: five, damageReports }).cards.ready);
    expect(figuresOf({ bleachers: five, repairs, repairBleachers }).cards.ready).toEqual({
      ready: 5,
      total: 5,
      ratio: 1,
    });
  });

  it("gives bleachersTotal as the number of live bleachers", () => {
    expect(figuresOf({ bleachers: five }).cards.bleachersTotal).toBe(5);
  });
});

describe("Avg Maint Spend / Bleacher and its range (D14)", () => {
  const inputs = {
    bleachers: [bleacher({ id: "b1" }), bleacher({ id: "b2" }), bleacher({ id: "b3" })],
    repairs: [repair({ id: "r1" }), repair({ id: "r2", eventStart: "2025-02-02" })],
    services: [
      service({ id: "s1", repairId: "r1", bleacherId: "b1", laborCents: 10000 }),
      service({ id: "s2", repairId: "r1", bleacherId: "b1", partsCents: 5000 }),
      service({ id: "s3", repairId: "r1", bleacherId: "b2", laborCents: 20000 }),
      service({ id: "s4", repairId: "r1", bleacherId: "deleted-bleacher", laborCents: 99999 }),
      service({ id: "s5", repairId: "r2", bleacherId: "b3", laborCents: 7000 }),
    ],
  };

  it("divides the spend by all live bleachers and rounds to a cent", () => {
    // All five services count in the spend, the one on the deleted bleacher too: 141 999 cents.
    const total = 10000 + 5000 + 20000 + 99999 + 7000;
    const { cards } = figuresOf(inputs);
    expect(cards.totalSpendCents).toBe(total);
    expect(cards.avgPerBleacherCents).toBe(Math.round(total / 3));
  });

  it("rounds a half up: 5 cents over 2 bleachers is 3 cents", () => {
    const { cards } = figuresOf({
      bleachers: [bleacher({ id: "b1" }), bleacher({ id: "b2" })],
      repairs: [repair({ id: "r1", costCents: 5 })],
    });
    expect(cards.avgPerBleacherCents).toBe(3);
  });

  it("gives the range of the spend of one bleacher: a bleacher with no service is 0", () => {
    const { rangeCents } = figuresOf(inputs, yearOf(2026)).cards;
    // b1 15000, b2 20000, b3 0 (its only service is of the year 2025). The service on the deleted
    // bleacher is in the totals but not in the range.
    expect(rangeCents).toEqual({ min: 0, max: 20000 });
  });

  it("follows the period: the 2025 service counts for b3 in All time", () => {
    const { rangeCents } = figuresOf(inputs, ALL_TIME).cards;
    expect(rangeCents).toEqual({ min: 7000, max: 20000 });
  });

  it("leaves a CAD repair with no rate out of the range", () => {
    const { rangeCents } = figuresOf({
      bleachers: [bleacher({ id: "b1" })],
      repairs: [repair({ id: "r1", currency: "CAD" })],
      services: [service({ id: "s1", repairId: "r1", bleacherId: "b1", laborCents: 5000 })],
    }).cards;
    expect(rangeCents).toEqual({ min: 0, max: 0 });
  });

  it("converts the services of a CAD repair for the range at the rate of the repair (R2)", () => {
    const { rangeCents } = figuresOf(
      {
        bleachers: [bleacher({ id: "b1" })],
        repairs: [repair({ id: "r1", currency: "CAD" })],
        services: [service({ id: "s1", repairId: "r1", bleacherId: "b1", laborCents: 10000 })],
      },
      ALL_TIME,
      () => 0.7,
    ).cards;
    expect(rangeCents).toEqual({ min: 7000, max: 7000 });
  });

  it("is 0 and 0 to 0 with no bleacher, however large the spend", () => {
    const { cards } = figuresOf({ repairs: [repair({ id: "r1", costCents: 1000 })] });
    expect(cards.totalSpendCents).toBe(1000);
    expect(cards.avgPerBleacherCents).toBe(0);
    expect(cards.rangeCents).toEqual({ min: 0, max: 0 });
  });
});

describe("Active Open Work Orders (D43 to D46)", () => {
  const live = [bleacher({ id: "b1" }), bleacher({ id: "b2" }), bleacher({ id: "b3" })];

  it("counts the different live bleachers that have an open report, and the reports", () => {
    const { openWorkOrders } = figuresOf({
      bleachers: live,
      damageReports: [damageReport("d1", "b1"), damageReport("d2", "b1"), damageReport("d3", "b2")],
    }).cards;
    expect(openWorkOrders).toEqual({ bleachers: 2, reports: 3 });
  });

  it("counts a bleacher once however many reports it has (53 reports on 37 bleachers)", () => {
    // 16 bleachers with two reports and 21 with one: 32 + 21 = 53 reports on 16 + 21 = 37 bleachers.
    const bleachers = Array.from({ length: 40 }, (_, i) => bleacher({ id: `b${i}` }));
    const damageReports = [];
    for (let i = 0; i < 37; i += 1) {
      damageReports.push(damageReport(`d${i}a`, `b${i}`));
      if (i < 16) damageReports.push(damageReport(`d${i}b`, `b${i}`));
    }
    expect(damageReports).toHaveLength(53);
    expect(figuresOf({ bleachers, damageReports }).cards.openWorkOrders).toEqual({
      bleachers: 37,
      reports: 53,
    });
  });

  it("leaves a report on a bleacher that is not live out of both numbers (D45)", () => {
    const { openWorkOrders } = figuresOf({
      bleachers: live,
      damageReports: [
        damageReport("d1", "b1"),
        damageReport("d2", "deleted-bleacher"),
        damageReport("d3", "deleted-bleacher"),
      ],
    }).cards;
    expect(openWorkOrders).toEqual({ bleachers: 1, reports: 1 });
  });

  it("is 0 and 0 with no report", () => {
    expect(figuresOf({ bleachers: live }).cards.openWorkOrders).toEqual({
      bleachers: 0,
      reports: 0,
    });
    expect(figuresOf({}).cards.openWorkOrders).toEqual({ bleachers: 0, reports: 0 });
  });

  it("does not move with the year, All time or the rates (D43)", () => {
    const inputs = {
      bleachers: live,
      damageReports: [damageReport("d1", "b1"), damageReport("d2", "b2"), damageReport("d3", "b2")],
      repairs: [
        repair({ id: "r1", eventStart: "2025-01-01" }),
        repair({ id: "r2", currency: "CAD", eventStart: "2026-02-02" }),
      ],
    };
    const expected = { bleachers: 2, reports: 3 };
    expect(figuresOf(inputs, ALL_TIME).cards.openWorkOrders).toEqual(expected);
    expect(figuresOf(inputs, yearOf(2026)).cards.openWorkOrders).toEqual(expected);
    expect(figuresOf(inputs, yearOf(2024)).cards.openWorkOrders).toEqual(expected);
    expect(figuresOf(inputs, yearOf(2026), () => 0.7).cards.openWorkOrders).toEqual(expected);
  });

  it("is not changed by repairs of any status", () => {
    const statuses = [
      "inbound",
      "triaged",
      "waiting_repair",
      "in_repair",
      "confirm_repair",
      "completed",
    ] as const;
    const repairs = statuses.map((status, i) => repair({ id: `r${i}`, status }));
    const damageReports = [damageReport("d1", "b1")];
    expect(figuresOf({ bleachers: live, damageReports, repairs }).cards.openWorkOrders).toEqual(
      figuresOf({ bleachers: live, damageReports }).cards.openWorkOrders,
    );
  });
});

describe("Annual Budget Utilization (D18, D40)", () => {
  const spending = [repair({ id: "r1", costCents: 250000 })];

  it("reads the USD row of the chosen year", () => {
    const { budget: b } = figuresOf(
      { repairs: spending, budgets: [budget(2026, 1000000)] },
      yearOf(2026),
    ).cards;
    expect(b).toEqual({
      setCents: 1000000,
      spentCents: 250000,
      remainingCents: 750000,
      usedRatio: 0.25,
      isOver: false,
    });
  });

  it("is not set for a year with no row", () => {
    const { budget: b } = figuresOf(
      {
        repairs: [repair({ id: "r1", eventStart: "2025-03-03", costCents: 900 })],
        budgets: [budget(2026, 1000000)],
      },
      yearOf(2025),
    ).cards;
    expect(b).toEqual({
      setCents: null,
      spentCents: 900,
      remainingCents: null,
      usedRatio: null,
      isOver: false,
    });
  });

  it("counts a budget of exactly $0 as not set (D40)", () => {
    const { budget: b } = figuresOf(
      { repairs: spending, budgets: [budget(2026, 0)] },
      yearOf(2026),
    ).cards;
    expect(b.setCents).toBeNull();
    expect(b.usedRatio).toBeNull();
    expect(b.isOver).toBe(false);
  });

  it("reads a lone CAD row, converted at 1.37 to the nearest cent", () => {
    const { budget: b } = figuresOf(
      { repairs: spending, budgets: [budget(2026, 500000, "CAD")] },
      yearOf(2026),
    ).cards;
    expect(b).toEqual({
      setCents: 364964,
      spentCents: 250000,
      remainingCents: 114964,
      usedRatio: 250000 / 364964,
      isOver: false,
    });
  });

  it("joins a USD and a CAD row of the same year into one budget: USD plus CAD divided by 1.37", () => {
    const { budget: b } = figuresOf(
      {
        repairs: spending,
        budgets: [budget(2026, 1000000), budget(2026, 1370000, "CAD")],
      },
      yearOf(2026),
    ).cards;
    expect(b).toEqual({
      setCents: 2000000,
      spentCents: 250000,
      remainingCents: 1750000,
      usedRatio: 0.125,
      isOver: false,
    });
  });

  it("uses only the USD row when the other currency is a row of 0 (D40)", () => {
    const { budget: b } = figuresOf(
      { repairs: spending, budgets: [budget(2026, 1000000), budget(2026, 0, "CAD")] },
      yearOf(2026),
    ).cards;
    expect(b.setCents).toBe(1000000);
  });

  it("ignores a row in a currency that is neither USD nor CAD", () => {
    const { budget: b } = figuresOf(
      { repairs: spending, budgets: [budget(2026, 500000, "EUR")] },
      yearOf(2026),
    ).cards;
    expect(b.setCents).toBeNull();
  });

  it("is not set with no row at all", () => {
    expect(figuresOf({ repairs: spending }, yearOf(2026)).cards.budget.setCents).toBeNull();
    expect(figuresOf({ repairs: spending }, ALL_TIME).cards.budget.setCents).toBeNull();
  });

  it("is, for All time, the sum of every year's budget (USD and CAD joined) against all the spend of all time", () => {
    const { budget: b } = figuresOf(
      {
        repairs: [
          repair({ id: "r1", eventStart: "2025-01-01", costCents: 100000 }),
          repair({ id: "r2", eventStart: "2026-01-01", costCents: 200000 }),
        ],
        budgets: [
          budget(2024, 0),
          budget(2025, 1000000),
          budget(2026, 2000000),
          budget(2026, 1370000, "CAD"),
        ],
      },
      ALL_TIME,
    ).cards;
    expect(b).toEqual({
      setCents: 4000000, // 1,000,000 (2025) + 2,000,000 + 1,000,000 (2026, CAD joined)
      spentCents: 300000,
      remainingCents: 3700000,
      usedRatio: 0.075,
      isOver: false,
    });
  });

  it("is not set for All time when the sum is 0", () => {
    const { budget: b } = figuresOf({ repairs: spending, budgets: [budget(2026, 0)] }).cards;
    expect(b.setCents).toBeNull();
  });

  it("is over the budget: the remainder is negative and the ratio is above 1", () => {
    const { budget: b } = figuresOf(
      { repairs: [repair({ id: "r1", costCents: 150000 })], budgets: [budget(2026, 100000)] },
      yearOf(2026),
    ).cards;
    expect(b).toEqual({
      setCents: 100000,
      spentCents: 150000,
      remainingCents: -50000,
      usedRatio: 1.5,
      isOver: true,
    });
  });

  it("is not over when the spend equals the budget", () => {
    const { budget: b } = figuresOf(
      { repairs: [repair({ id: "r1", costCents: 100000 })], budgets: [budget(2026, 100000)] },
      yearOf(2026),
    ).cards;
    expect(b.isOver).toBe(false);
    expect(b.remainingCents).toBe(0);
    expect(b.usedRatio).toBe(1);
  });
});
