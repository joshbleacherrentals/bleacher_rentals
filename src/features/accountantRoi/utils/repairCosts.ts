import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import type { RoiCost } from "./trackerCosts";

/**
 * What the repairs cost each bleacher. docs/specs/accountant-roi-03-costs.md §1 (R9) and §2.1; D11
 * of the plan.
 *
 * Every repair that is not deleted counts, whatever its status. The cost is one per service (line)
 * of the repair: labor + parts + tax + freight, in the currency of the repair, on the repair's
 * `event_start`. The caller hands over only the lines and repairs that are not deleted, so a line
 * whose repair is not in the list is the line of a deleted repair. Pure: no clock, no I/O, no
 * mutation of the caller's rows.
 */

export type RoiRepairRow = { id: string; event_start: string | null; currency: string | null };

export type RoiRepairLineRow = {
  maintenance_event_uuid: string | null;
  bleacher_uuid: string | null;
  labor_cents: number | null;
  parts_cents: number | null;
  tax_cents: number | null;
  freight_cents: number | null;
};

function toCurrency(value: string | null): Currency | null {
  return value === "USD" || value === "CAD" ? value : null;
}

export function repairCosts(
  repairs: readonly RoiRepairRow[],
  lines: readonly RoiRepairLineRow[],
): RoiCost[] {
  const repairById = new Map(repairs.map((repair) => [repair.id, repair]));

  const costs: RoiCost[] = [];
  for (const line of lines) {
    if (!line.bleacher_uuid || !line.maintenance_event_uuid) continue;

    const repair = repairById.get(line.maintenance_event_uuid);
    if (!repair || !repair.event_start) continue;

    const currency = toCurrency(repair.currency);
    if (currency === null) continue;

    costs.push({
      bleacherId: line.bleacher_uuid,
      day: repair.event_start,
      currency,
      cents:
        (line.labor_cents ?? 0) +
        (line.parts_cents ?? 0) +
        (line.tax_cents ?? 0) +
        (line.freight_cents ?? 0),
    });
  }
  return costs;
}
