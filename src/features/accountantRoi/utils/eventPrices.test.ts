import { describe, expect, it } from "vitest";
import { eventTotalCents } from "@/features/quotesAndBookings/utils/accountsReceivable";
import { eventPrices, type RoiLineRow } from "./eventPrices";

// docs/specs/accountant-roi-02-revenue.md §1 (R2, R3) and §3 (E1 to E4). Cents everywhere; the
// request's dollar examples are written x 100. Nothing is rounded, so a fractional price is
// compared with a tolerance of half a thousandth of a cent.

const T15 = "type-15-row";
const T10 = "type-10-row";
const T7 = "type-7-row";

function line(
  bleacherTypeUuid: string | null,
  quantity: number | null,
  valueCents: number | null,
): RoiLineRow {
  return {
    event_uuid: "E",
    bleacher_type_uuid: bleacherTypeUuid,
    quantity,
    value_cents: valueCents,
  };
}

/** The bleacher lines of the request's example: 4,100 x 2, 3,100 x 5, 2,200 x 4 (sum 3,250,000). */
const E1_BLEACHERS = [line(T15, 2, 410_000), line(T10, 5, 310_000), line(T7, 4, 220_000)];

function expectPrices(
  priceByType: ReadonlyMap<string, number>,
  expected: Record<string, number>,
  digits = 6,
) {
  expect([...priceByType.keys()].sort()).toEqual(Object.keys(expected).sort());
  for (const [type, cents] of Object.entries(expected)) {
    expect(priceByType.get(type)).toBeCloseTo(cents, digits);
  }
}

describe("eventPrices", () => {
  it("E1: a discount line of 5% gives d = 0.05 and the three prices of the request", () => {
    const { priceByType, lineTotalCents } = eventPrices([...E1_BLEACHERS, line(null, 1, -162_500)]);
    expectPrices(priceByType, { [T15]: 389_500, [T10]: 294_500, [T7]: 209_000 });
    // The sum of every line, discounts included: with 8% tax it is the G of the request.
    expect(lineTotalCents).toBe(3_087_500);
    expect(eventTotalCents(lineTotalCents, { tax_percent: 8, tax_amount_cents: null })).toBe(
      3_334_500,
    );
  });

  it("E2: a discount of 900 dollars gives d = 0.02769231 and the prices of the request", () => {
    const { priceByType } = eventPrices([...E1_BLEACHERS, line(null, 1, -90_000)]);
    expectPrices(priceByType, { [T15]: 398_646.15, [T10]: 301_415.38, [T7]: 213_907.69 }, 2);
  });

  it("E3 (D2): the discount comes off bleachers and services together", () => {
    const { priceByType, lineTotalCents } = eventPrices([
      ...E1_BLEACHERS,
      line(null, 1, 100_000), // a service line
      line(null, 1, -167_500),
    ]);
    // d = 167,500 / 3,350,000 = 0.05, not 167,500 / 3,250,000 = 0.0515.
    expectPrices(priceByType, { [T15]: 389_500, [T10]: 294_500, [T7]: 209_000 });
    expect(lineTotalCents).toBe(3_250_000 + 100_000 - 167_500);
  });

  it("E4 (D3): two lines of one type with different prices give the average", () => {
    const { priceByType } = eventPrices([line(T10, 2, 310_000), line(T10, 1, 280_000)]);
    // (3,100 x 2 + 2,800 x 1) / 3 = 3,000 dollars.
    expectPrices(priceByType, { [T10]: 300_000 });
  });

  it("a service line never gets a price of its own", () => {
    const { priceByType } = eventPrices([line(T10, 1, 310_000), line(null, 1, 100_000)]);
    expectPrices(priceByType, { [T10]: 310_000 });
  });

  it("a discount larger than the lines is limited to 100%: the prices are 0, never negative", () => {
    const { priceByType, lineTotalCents } = eventPrices([
      ...E1_BLEACHERS,
      line(null, 1, -5_000_000),
    ]);
    // d would be 5,000,000 / 3,250,000 = 1.538.
    expectPrices(priceByType, { [T15]: 0, [T10]: 0, [T7]: 0 });
    expect(lineTotalCents).toBe(3_250_000 - 5_000_000);
  });

  it("a base that is not above 0 gives d = 0 (a negative bleacher line keeps its price)", () => {
    const { priceByType, lineTotalCents } = eventPrices([
      line(T10, 1, -100_000),
      line(null, 1, -50_000),
    ]);
    // The bleacher line is a bleacher line with a negative price; nothing special is done.
    expectPrices(priceByType, { [T10]: -100_000 });
    expect(lineTotalCents).toBe(-150_000);
  });

  it("a type whose quantities add up to 0 has no price", () => {
    const { priceByType, lineTotalCents } = eventPrices([
      line(T10, 0, 310_000),
      line(T7, 1, 220_000),
    ]);
    expectPrices(priceByType, { [T7]: 220_000 });
    expect(lineTotalCents).toBe(220_000);
  });

  it("a line with no quantity counts as 1", () => {
    const { priceByType, lineTotalCents } = eventPrices([line(T10, null, 250_000)]);
    expectPrices(priceByType, { [T10]: 250_000 });
    expect(lineTotalCents).toBe(250_000);
  });

  it("a line with no value counts as 0", () => {
    const { priceByType, lineTotalCents } = eventPrices([line(T10, 2, null), line(T7, 1, 220_000)]);
    expectPrices(priceByType, { [T10]: 0, [T7]: 220_000 });
    expect(lineTotalCents).toBe(220_000);
  });

  it("gives no price and a total of 0 for an event with no lines", () => {
    const { priceByType, lineTotalCents } = eventPrices([]);
    expect(priceByType.size).toBe(0);
    expect(lineTotalCents).toBe(0);
  });

  it("does not change the rows it is given", () => {
    const lines = [...E1_BLEACHERS, line(null, 1, -162_500)];
    const before = JSON.stringify(lines);
    eventPrices(lines);
    expect(JSON.stringify(lines)).toBe(before);
  });
});
