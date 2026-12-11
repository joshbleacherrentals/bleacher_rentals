import { describe, expect, it } from "vitest";
import { ALL_TIME, figuresOf, repair, service, yearOf } from "./analyticsFixture";

// The card Welding Spend: the sum of the four amounts of the services marked welding, in USD, of the
// repairs the page counts (the same period and the same CAD rule as Total Fleet Maintenance Spend).

describe("Welding Spend", () => {
  it("adds the four amounts of the welding services only", () => {
    const { cards } = figuresOf({
      repairs: [repair({ id: "r1" })],
      services: [
        service({ id: "s1", repairId: "r1", welding: true, laborCents: 1000, partsCents: 500 }),
        service({ id: "s2", repairId: "r1", welding: true, taxCents: 130, freightCents: 70 }),
        service({ id: "s3", repairId: "r1", welding: false, laborCents: 99999 }),
      ],
    });
    expect(cards.weldingSpendCents).toBe(1000 + 500 + 130 + 70);
    expect(cards.totalSpendCents).toBe(1700 + 99999);
  });

  it("is 0 when no service is welding", () => {
    const { cards } = figuresOf({
      repairs: [repair({ id: "r1" })],
      services: [service({ id: "s1", repairId: "r1", laborCents: 500 })],
    });
    expect(cards.weldingSpendCents).toBe(0);
  });

  it("converts a CAD repair at its rate (C$100.00 at 0.7 is $70.00)", () => {
    const { cards } = figuresOf(
      {
        repairs: [repair({ id: "r1" }), repair({ id: "r2", currency: "CAD" })],
        services: [
          service({ id: "s1", repairId: "r1", welding: true, laborCents: 10000 }),
          service({ id: "s2", repairId: "r2", welding: true, laborCents: 10000 }),
        ],
      },
      ALL_TIME,
      () => 0.7,
    );
    expect(cards.weldingSpendCents).toBe(10000 + 7000);
  });

  it("leaves out a CAD repair with no rate, as the total does", () => {
    const { cards } = figuresOf(
      {
        repairs: [repair({ id: "r1", currency: "CAD" })],
        services: [service({ id: "s1", repairId: "r1", welding: true, laborCents: 10000 })],
      },
      ALL_TIME,
      () => null,
    );
    expect(cards.weldingSpendCents).toBe(0);
  });

  it("follows the period: a repair of another year is not counted", () => {
    const inputs = {
      repairs: [
        repair({ id: "r1", eventStart: "2026-03-10" }),
        repair({ id: "r2", eventStart: "2025-03-10" }),
      ],
      services: [
        service({ id: "s1", repairId: "r1", welding: true, laborCents: 1000 }),
        service({ id: "s2", repairId: "r2", welding: true, laborCents: 400 }),
      ],
    };
    expect(figuresOf(inputs, yearOf(2026)).cards.weldingSpendCents).toBe(1000);
    expect(figuresOf(inputs, ALL_TIME).cards.weldingSpendCents).toBe(1400);
  });
});
