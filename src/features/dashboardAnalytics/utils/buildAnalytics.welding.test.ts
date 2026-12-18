import { describe, expect, it } from "vitest";
import { ALL_TIME, category, figuresOf, repair, service, yearOf } from "./analyticsFixture";

// The card Welding Spend: the sum of the five amounts of the services marked welding, in USD, of the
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

  it("includes the credit card fee: the whole total of the service (spec D5, E3)", () => {
    const { cards } = figuresOf({
      repairs: [repair({ id: "r1" })],
      services: [
        service({
          id: "s1",
          repairId: "r1",
          welding: true,
          laborCents: 10_000,
          partsCents: 8_000,
          taxCents: 1_300,
          freightCents: 700,
          creditCardFeeCents: 580,
        }),
      ],
    });
    expect(cards.weldingSpendCents).toBe(20_580);
    expect(cards.totalSpendCents).toBe(20_580);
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

// Show statistics: the welding services by damage category. The share is of the number of welding
// services, the sum is their four amounts in USD; a category with no welding service has no row.

describe("Welding by category", () => {
  const categories = [category("c1", "Tires"), category("c2", "Frames"), category("c3", "Unused")];

  it("lists each category with welding services: count share and sum, biggest sum first", () => {
    const { weldingByCategory } = figuresOf({
      categories,
      repairs: [repair({ id: "r1" })],
      services: [
        service({ id: "s1", repairId: "r1", categoryId: "c1", welding: true, laborCents: 10000 }),
        service({ id: "s2", repairId: "r1", categoryId: "c2", welding: true, laborCents: 3000 }),
        service({ id: "s3", repairId: "r1", categoryId: "c2", welding: true, partsCents: 3000 }),
        service({ id: "s4", repairId: "r1", categoryId: "c2", welding: true, taxCents: 3000 }),
        service({ id: "s5", repairId: "r1", categoryId: "c1", welding: false, laborCents: 777 }),
      ],
    });
    expect(weldingByCategory).toEqual([
      { categoryId: "c1", name: "Tires", count: 1, share: 0.25, spendCents: 10000 },
      { categoryId: "c2", name: "Frames", count: 3, share: 0.75, spendCents: 9000 },
    ]);
  });

  it("does not list a category with no welding service", () => {
    const { weldingByCategory } = figuresOf({
      categories,
      repairs: [repair({ id: "r1" })],
      services: [service({ id: "s1", repairId: "r1", categoryId: "c3", laborCents: 500 })],
    });
    expect(weldingByCategory).toEqual([]);
  });

  it("puts a welding service with no category, or a category that is not listed, in No category", () => {
    const { weldingByCategory } = figuresOf({
      categories,
      repairs: [repair({ id: "r1" })],
      services: [
        service({ id: "s1", repairId: "r1", categoryId: null, welding: true, laborCents: 100 }),
        service({ id: "s2", repairId: "r1", categoryId: "gone", welding: true, laborCents: 200 }),
      ],
    });
    expect(weldingByCategory).toEqual([
      { categoryId: null, name: "No category", count: 2, share: 1, spendCents: 300 },
    ]);
  });

  it("converts CAD at the rate and follows the period", () => {
    const inputs = {
      categories,
      repairs: [
        repair({ id: "r1", currency: "CAD" }),
        repair({ id: "r2", eventStart: "2025-03-10" }),
      ],
      services: [
        service({ id: "s1", repairId: "r1", categoryId: "c1", welding: true, laborCents: 10000 }),
        service({ id: "s2", repairId: "r2", categoryId: "c1", welding: true, laborCents: 400 }),
      ],
    };
    expect(figuresOf(inputs, yearOf(2026), () => 0.7).weldingByCategory).toEqual([
      { categoryId: "c1", name: "Tires", count: 1, share: 1, spendCents: 7000 },
    ]);
    expect(figuresOf(inputs, ALL_TIME, () => 0.7).weldingByCategory[0]).toMatchObject({
      count: 2,
      spendCents: 7400,
    });
  });

  it("is empty when nothing is welding", () => {
    expect(figuresOf({}).weldingByCategory).toEqual([]);
  });
});
