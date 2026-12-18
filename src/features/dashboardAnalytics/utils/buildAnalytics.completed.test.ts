import { describe, expect, it } from "vitest";
import { ALL_TIME, figuresOf, repair, service, yearOf } from "./analyticsFixture";
import type { RepairStatus } from "./analyticsTypes";

// docs/specs/dashboard-analytics-08-completed-repairs-cost-breakdown.md §3, §4 and §7: the block
// "Completed Repairs Cost Breakdown" (D49 to D55). The sums are of the live line items of the
// Completed repairs of the period, in USD; every expected number is worked out by hand in cents.

/** The example of §3: two completed USD repairs of 2026, three line items. */
const USD_REPAIRS = [
  repair({ id: "u1", status: "completed", eventStart: "2026-03-10" }),
  repair({ id: "u2", status: "completed", eventStart: "2026-04-11" }),
];
const USD_SERVICES = [
  service({
    id: "u1a",
    repairId: "u1",
    laborCents: 45000,
    partsCents: 12000,
    taxCents: 0,
    freightCents: 1500,
  }),
  service({
    id: "u1b",
    repairId: "u1",
    laborCents: 20000,
    partsCents: 8050,
    taxCents: 1800,
    freightCents: 0,
  }),
  service({
    id: "u2a",
    repairId: "u2",
    laborCents: 30000,
    partsCents: 100000,
    taxCents: 13000,
    freightCents: 4500,
    creditCardFeeCents: 580,
  }),
];
const USD_SUMS = {
  laborCents: 95000,
  partsCents: 120050,
  taxCents: 14800,
  freightCents: 6000,
  creditCardFeeCents: 580,
};

/** The CAD repair of §3: item 1 and item 2, summed whole and converted at 0.7. */
const CAD_REPAIR = repair({
  id: "c1",
  status: "completed",
  eventStart: "2026-05-05",
  currency: "CAD",
});
const CAD_SERVICES = [
  service({
    id: "c1a",
    repairId: "c1",
    laborCents: 10005,
    partsCents: 5025,
    taxCents: 650,
    freightCents: 1235,
    creditCardFeeCents: 100,
  }),
  service({ id: "c1b", repairId: "c1", laborCents: 20005, taxCents: 433 }),
];
const CAD_SUMS_AT_0_7 = {
  laborCents: 21007,
  partsCents: 3518,
  taxCents: 758,
  freightCents: 865,
  creditCardFeeCents: 70,
};
const ZEROS = {
  laborCents: 0,
  partsCents: 0,
  taxCents: 0,
  freightCents: 0,
  creditCardFeeCents: 0,
};

describe("the completed repairs cost block", () => {
  it("adds the five amounts of every line item of the completed repairs (the example of §3)", () => {
    const { completedRepairCosts } = figuresOf(
      { repairs: USD_REPAIRS, services: USD_SERVICES },
      yearOf(2026),
    );
    expect(completedRepairCosts).toEqual(USD_SUMS);
  });

  it.each<RepairStatus>(["inbound", "triaged", "waiting_repair", "in_repair", "confirm_repair"])(
    "does not count a repair with status %s, even with line items",
    (status) => {
      const { completedRepairCosts } = figuresOf({
        repairs: [...USD_REPAIRS, repair({ id: "x", status })],
        services: [
          ...USD_SERVICES,
          service({
            id: "xa",
            repairId: "x",
            laborCents: 7,
            partsCents: 70,
            taxCents: 700,
            freightCents: 7000,
          }),
        ],
      });
      expect(completedRepairCosts).toEqual(USD_SUMS);
    },
  );

  it("puts a completed repair in the year of its Repair from, and in All time", () => {
    const inputs = {
      repairs: [
        repair({ id: "a", status: "completed", eventStart: "2025-06-01" }),
        repair({ id: "b", status: "completed", eventStart: "2026-06-01" }),
      ],
      services: [
        service({ id: "sa", repairId: "a", laborCents: 100, taxCents: 1 }),
        service({ id: "sb", repairId: "b", laborCents: 900, taxCents: 9 }),
      ],
    };
    expect(figuresOf(inputs, yearOf(2026)).completedRepairCosts).toEqual({
      ...ZEROS,
      laborCents: 900,
      taxCents: 9,
    });
    expect(figuresOf(inputs, yearOf(2025)).completedRepairCosts).toEqual({
      ...ZEROS,
      laborCents: 100,
      taxCents: 1,
    });
    expect(figuresOf(inputs, ALL_TIME).completedRepairCosts).toEqual({
      ...ZEROS,
      laborCents: 1000,
      taxCents: 10,
    });
  });

  it("uses the year of the Repair from day, not of the end of the repair (D50)", () => {
    // A repair that starts on 28 December is in that year; the input carries no other date.
    const inputs = {
      repairs: [repair({ id: "a", status: "completed", eventStart: "2025-12-28" })],
      services: [service({ id: "sa", repairId: "a", laborCents: 500 })],
    };
    expect(figuresOf(inputs, yearOf(2025)).completedRepairCosts.laborCents).toBe(500);
    expect(figuresOf(inputs, yearOf(2026)).completedRepairCosts.laborCents).toBe(0);
  });

  it("adds nothing for a completed repair with no line items, even with a stored cost", () => {
    const { completedRepairCosts } = figuresOf({
      repairs: [repair({ id: "a", status: "completed", costCents: 99900 }), ...USD_REPAIRS],
      services: USD_SERVICES,
    });
    expect(completedRepairCosts).toEqual(USD_SUMS);
  });

  it("converts a completed CAD repair whole, each of the five sums once (D37)", () => {
    const { completedRepairCosts } = figuresOf(
      { repairs: [CAD_REPAIR], services: CAD_SERVICES },
      yearOf(2026),
      () => 0.7,
    );
    // Item by item the labor would be 10005 x 0.7 + 20005 x 0.7 = 7004 + 14004 = 21008.
    expect(completedRepairCosts).toEqual(CAD_SUMS_AT_0_7);
  });

  it("adds a USD repair as it is next to a converted CAD repair", () => {
    const { completedRepairCosts } = figuresOf(
      {
        repairs: [...USD_REPAIRS, CAD_REPAIR],
        services: [...USD_SERVICES, ...CAD_SERVICES],
      },
      yearOf(2026),
      () => 0.7,
    );
    expect(completedRepairCosts).toEqual({
      laborCents: 116007,
      partsCents: 123568,
      taxCents: 15558,
      freightCents: 6865,
      creditCardFeeCents: 650,
    });
  });

  it("converts each CAD repair at the rate of its own Repair from day", () => {
    const rateFor = (day: string) => (day < "2026-06-01" ? 0.5 : 0.25);
    const { completedRepairCosts } = figuresOf(
      {
        repairs: [
          repair({ id: "a", status: "completed", currency: "CAD", eventStart: "2026-05-01" }),
          repair({ id: "b", status: "completed", currency: "CAD", eventStart: "2026-07-01" }),
        ],
        services: [
          service({ id: "sa", repairId: "a", freightCents: 1000 }),
          service({ id: "sb", repairId: "b", freightCents: 1000 }),
        ],
      },
      yearOf(2026),
      rateFor,
    );
    expect(completedRepairCosts.freightCents).toBe(500 + 250);
  });

  it("leaves a completed CAD repair with no rate out, and the amber count still counts it", () => {
    const figures = figuresOf(
      { repairs: [...USD_REPAIRS, CAD_REPAIR], services: [...USD_SERVICES, ...CAD_SERVICES] },
      yearOf(2026),
      () => null,
    );
    expect(figures.completedRepairCosts).toEqual(USD_SUMS);
    expect(figures.cad).toEqual({ converted: 0, withoutRate: 1 });
  });

  it("counts an open CAD repair with no rate in the amber count but not in the block", () => {
    const figures = figuresOf(
      {
        repairs: [repair({ id: "o", currency: "CAD", status: "in_repair" })],
        services: [service({ id: "so", repairId: "o", laborCents: 100 })],
      },
      ALL_TIME,
      () => null,
    );
    expect(figures.completedRepairCosts).toEqual(ZEROS);
    expect(figures.cad.withoutRate).toBe(1);
  });

  it("is five zeros when there is no completed repair", () => {
    expect(figuresOf({}).completedRepairCosts).toEqual(ZEROS);
    expect(
      figuresOf({
        repairs: [repair({ id: "a", status: "inbound" })],
        services: [service({ id: "sa", repairId: "a", laborCents: 100 })],
      }).completedRepairCosts,
    ).toEqual(ZEROS);
  });

  it("does not change when the same repairs and services come in another order", () => {
    const forward = figuresOf(
      { repairs: [...USD_REPAIRS, CAD_REPAIR], services: [...USD_SERVICES, ...CAD_SERVICES] },
      yearOf(2026),
      () => 0.7,
    );
    const backward = figuresOf(
      {
        repairs: [CAD_REPAIR, ...[...USD_REPAIRS].reverse()],
        services: [...CAD_SERVICES, ...[...USD_SERVICES].reverse()],
      },
      yearOf(2026),
      () => 0.7,
    );
    expect(backward.completedRepairCosts).toEqual(forward.completedRepairCosts);
  });

  it("changes none of the other figures", () => {
    // The block only adds a member: the total of the card is still every repair of every status.
    const figures = figuresOf(
      {
        repairs: [...USD_REPAIRS, repair({ id: "open", status: "inbound", costCents: 5000 })],
        services: USD_SERVICES,
      },
      yearOf(2026),
    );
    expect(figures.cards.totalSpendCents).toBe(95000 + 120050 + 14800 + 6000 + 580 + 5000);
  });
});
