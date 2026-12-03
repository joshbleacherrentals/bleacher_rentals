import { inferCategory } from "./lineCategory";

/**
 * What one bleacher of each type is worth in one event.
 * docs/specs/accountant-roi-02-revenue.md §1 (R2, R3) and §2.1; D2 and D3 of the plan.
 *
 * Pure: no I/O, no clock, no mutation of the caller's rows. Everything is a plain number; cents are
 * fractional and nothing is rounded.
 */

export type RoiLineRow = {
  event_uuid: string | null;
  bleacher_type_uuid: string | null;
  quantity: number | null;
  value_cents: number | null;
};

export type EventPrices = {
  /** N(type) in cents, fractional, for every type that has a priced bleacher line (R3). */
  priceByType: ReadonlyMap<string, number>;
  /** The sum of quantity × value of every line, discounts included (R3, input of R4). */
  lineTotalCents: number;
};

/** A line's total: a missing quantity counts as 1 and a missing value as 0 (R3). */
function lineTotal(line: RoiLineRow): number {
  return (line.quantity ?? 1) * (line.value_cents ?? 0);
}

function categoryOf(line: RoiLineRow) {
  // `inferCategory` reads only the type and the value; the other two fields are never used.
  return inferCategory({
    id: "",
    header: null,
    bleacher_type_uuid: line.bleacher_type_uuid,
    quantity: line.quantity,
    value_cents: line.value_cents,
  });
}

export function eventPrices(lines: readonly RoiLineRow[]): EventPrices {
  let lineTotalCents = 0;
  // The lines the discount comes off (D2): bleachers and services together.
  let baseCents = 0;
  // D, a positive number.
  let discountCents = 0;
  const byType = new Map<string, { totalCents: number; quantity: number }>();

  for (const line of lines) {
    const total = lineTotal(line);
    lineTotalCents += total;

    const category = categoryOf(line);
    if (category === "discounts") {
      discountCents -= total;
      continue;
    }
    baseCents += total;

    if (category === "bleachers" && line.bleacher_type_uuid) {
      const sums = byType.get(line.bleacher_type_uuid) ?? { totalCents: 0, quantity: 0 };
      sums.totalCents += total;
      sums.quantity += line.quantity ?? 1;
      byType.set(line.bleacher_type_uuid, sums);
    }
  }

  // The share of the discount: 0 when there is nothing to take it from, never above 100% (§4).
  const d = baseCents > 0 ? Math.min(1, Math.max(0, discountCents / baseCents)) : 0;

  const priceByType = new Map<string, number>();
  for (const [type, { totalCents, quantity }] of byType) {
    // D3: the average price of the type. A type whose quantities add up to 0 has no price.
    if (quantity === 0) continue;
    priceByType.set(type, (totalCents / quantity) * (1 - d));
  }

  return { priceByType, lineTotalCents };
}
