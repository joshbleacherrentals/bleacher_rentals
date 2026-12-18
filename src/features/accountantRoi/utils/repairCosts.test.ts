import { describe, expect, it } from "vitest";
import { repairCosts, type RoiRepairLineRow, type RoiRepairRow } from "./repairCosts";

// docs/specs/accountant-roi-03-costs.md §1 (R9), §3 (E9) and §5. A deleted service never reaches
// this function: the query leaves it out (tested with the hook), so what is tested here is a repair
// that is not in the list, which is how a deleted repair arrives.

const repair = (overrides: Partial<RoiRepairRow> = {}): RoiRepairRow => ({
  id: "R1",
  event_start: "2026-11-03",
  currency: "USD",
  event_name: "Brake repair",
  vendor_uuid: "V1",
  ...overrides,
});

/**
 * The service of E9: labor 10,000, parts 8,000, tax 1,300 and freight 700 cents, and no credit card
 * fee (docs/specs/maintenance-credit-card-fee.md E1 adds the fee).
 */
const line = (overrides: Partial<RoiRepairLineRow> = {}): RoiRepairLineRow => ({
  maintenance_event_uuid: "R1",
  bleacher_uuid: "B1",
  labor_cents: 10_000,
  parts_cents: 8_000,
  tax_cents: 1_300,
  freight_cents: 700,
  credit_card_fee_cents: 0,
  ...overrides,
});

describe("E9 (D11): what a service costs", () => {
  it("labor + parts + tax + freight: 20,000 cents on the repair's event_start", () => {
    expect(repairCosts([repair()], [line()])).toEqual([
      {
        bleacherId: "B1",
        day: "2026-11-03",
        currency: "USD",
        cents: 20_000,
        kind: "repair",
        sourceId: "R1",
      },
    ]);
  });

  it("the credit card fee is part of the cost: 20,580 cents (spec E1)", () => {
    expect(repairCosts([repair()], [line({ credit_card_fee_cents: 580 })])[0].cents).toBe(20_580);
  });

  it("an empty fee counts as 0", () => {
    expect(repairCosts([repair()], [line({ credit_card_fee_cents: null })])[0].cents).toBe(20_000);
  });

  it("an empty part counts as 0", () => {
    const partial = line({
      labor_cents: 5_000,
      parts_cents: null,
      tax_cents: null,
      freight_cents: 250,
    });
    expect(repairCosts([repair()], [partial])).toEqual([
      {
        bleacherId: "B1",
        day: "2026-11-03",
        currency: "USD",
        cents: 5_250,
        kind: "repair",
        sourceId: "R1",
      },
    ]);
  });

  it("is in the currency of the repair", () => {
    expect(repairCosts([repair({ currency: "CAD" })], [line()])).toEqual([
      {
        bleacherId: "B1",
        day: "2026-11-03",
        currency: "CAD",
        cents: 20_000,
        kind: "repair",
        sourceId: "R1",
      },
    ]);
  });

  it("is on the day of the repair's event_start, which is a date", () => {
    const result = repairCosts([repair({ event_start: "2026-02-28" })], [line()]);
    expect(result.map((c) => c.day)).toEqual(["2026-02-28"]);
  });

  it("a service with every part empty costs nothing", () => {
    const empty = line({
      labor_cents: null,
      parts_cents: null,
      tax_cents: null,
      freight_cents: null,
    });
    const result = repairCosts([repair()], [empty]);
    expect(result.reduce((sum, c) => sum + c.cents, 0)).toBe(0);
  });
});

describe("a line gives one cost", () => {
  it("two services of one repair for two bleachers give two costs", () => {
    const result = repairCosts(
      [repair()],
      [
        line({ bleacher_uuid: "B1" }),
        line({
          bleacher_uuid: "B2",
          labor_cents: 1_000,
          parts_cents: 0,
          tax_cents: 0,
          freight_cents: 0,
        }),
      ],
    );
    expect(result.toSorted((a, b) => a.bleacherId.localeCompare(b.bleacherId))).toEqual([
      {
        bleacherId: "B1",
        day: "2026-11-03",
        currency: "USD",
        cents: 20_000,
        kind: "repair",
        sourceId: "R1",
      },
      {
        bleacherId: "B2",
        day: "2026-11-03",
        currency: "USD",
        cents: 1_000,
        kind: "repair",
        sourceId: "R1",
      },
    ]);
  });

  it("two services for one bleacher in one repair give two costs that add up", () => {
    const result = repairCosts(
      [repair()],
      [line(), line({ labor_cents: 3_000, parts_cents: 0, tax_cents: 0, freight_cents: 0 })],
    );
    expect(result).toHaveLength(2);
    expect(result.reduce((sum, c) => sum + c.cents, 0)).toBe(23_000);
  });

  it("services of different repairs are on their own repair's day and currency", () => {
    const result = repairCosts(
      [
        repair({ id: "R1", event_start: "2026-11-03", currency: "USD" }),
        repair({ id: "R2", event_start: "2026-10-01", currency: "CAD" }),
      ],
      [
        line({ maintenance_event_uuid: "R1", bleacher_uuid: "B1" }),
        line({
          maintenance_event_uuid: "R2",
          bleacher_uuid: "B1",
          labor_cents: 700,
          parts_cents: 0,
          tax_cents: 0,
          freight_cents: 0,
        }),
      ],
    );
    expect(result.toSorted((a, b) => a.day.localeCompare(b.day))).toEqual([
      {
        bleacherId: "B1",
        day: "2026-10-01",
        currency: "CAD",
        cents: 700,
        kind: "repair",
        sourceId: "R2",
      },
      {
        bleacherId: "B1",
        day: "2026-11-03",
        currency: "USD",
        cents: 20_000,
        kind: "repair",
        sourceId: "R1",
      },
    ]);
  });
});

describe("spec 07 (R16): every cost says what it is and where it came from", () => {
  it("is a repair cost, with the id of its repair (not of the service)", () => {
    const [cost] = repairCosts(
      [repair({ id: "R-42" })],
      [line({ maintenance_event_uuid: "R-42" })],
    );
    expect(cost.kind).toBe("repair");
    expect(cost.sourceId).toBe("R-42");
  });

  it("two services of one repair carry the same repair id, so a list can add them into one row (D44)", () => {
    const result = repairCosts(
      [repair({ id: "R-42" })],
      [
        line({ maintenance_event_uuid: "R-42", labor_cents: 10_000 }),
        line({ maintenance_event_uuid: "R-42", labor_cents: 5_000 }),
      ],
    );
    expect(result.map((c) => c.sourceId)).toEqual(["R-42", "R-42"]);
  });

  it("the name and the vendor of a repair are not part of a cost: they reach the list through the labels", () => {
    const [cost] = repairCosts([repair({ event_name: "Welding", vendor_uuid: "V9" })], [line()]);
    expect(Object.keys(cost).sort()).toEqual(
      ["bleacherId", "cents", "currency", "day", "kind", "sourceId"].sort(),
    );
  });
});

describe("what is skipped", () => {
  it("a service with no bleacher", () => {
    expect(repairCosts([repair()], [line({ bleacher_uuid: null })])).toEqual([]);
  });

  it("a service with no repair id", () => {
    expect(repairCosts([repair()], [line({ maintenance_event_uuid: null })])).toEqual([]);
  });

  it("the service of a repair that is not in the list: a deleted repair", () => {
    expect(repairCosts([], [line()])).toEqual([]);
    expect(repairCosts([repair({ id: "R-other" })], [line()])).toEqual([]);
  });

  it("a repair with no event_start", () => {
    expect(repairCosts([repair({ event_start: null })], [line()])).toEqual([]);
    expect(repairCosts([repair({ event_start: "" })], [line()])).toEqual([]);
  });

  it.each(["EUR", "usd", "", null])("a repair whose currency is %j", (currency) => {
    expect(repairCosts([repair({ currency })], [line()])).toEqual([]);
  });

  it("gives nothing for nothing", () => {
    expect(repairCosts([], [])).toEqual([]);
    expect(repairCosts([repair()], [])).toEqual([]);
  });

  it("skips one service without losing the others", () => {
    const result = repairCosts(
      [repair()],
      [line({ bleacher_uuid: "B1" }), line({ bleacher_uuid: null }), line({ bleacher_uuid: "B3" })],
    );
    expect(result.map((c) => c.bleacherId).sort()).toEqual(["B1", "B3"]);
  });

  it("does not change the rows it is given", () => {
    const repairs = Object.freeze([Object.freeze(repair())]);
    const lines = Object.freeze([Object.freeze(line())]);
    expect(() => repairCosts(repairs, lines)).not.toThrow();
  });
});
