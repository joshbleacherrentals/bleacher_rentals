import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import { serviceCostCents } from "@/features/repairs/utils/serviceCost";
import type { RoiCost } from "./trackerCosts";

/**
 * What the repairs cost each bleacher. docs/specs/accountant-roi-03-costs.md §1 (R9) and §2.1; D11
 * of the plan.
 *
 * Every repair that is not deleted counts, whatever its status. The cost is one per service (line)
 * of the repair: labor + parts + tax + freight + credit card fee (`serviceCostCents`), in the currency of the repair, on the repair's
 * `event_start`. The caller hands over only the lines and repairs that are not deleted, so a line
 * whose repair is not in the list is the line of a deleted repair. Every cost carries the id of its
 * repair, so the modal can add the services of one repair into one row (D44; spec 07 §2.1). Pure: no
 * clock, no I/O, no mutation of the caller's rows.
 */

export type RoiRepairRow = {
  id: string;
  event_start: string | null;
  currency: string | null;
  event_name: string | null; // the modal names a repair by it and by its vendor (spec 07, D38)
  vendor_uuid: string | null;
};

export type RoiRepairLineRow = {
  maintenance_event_uuid: string | null;
  bleacher_uuid: string | null;
  labor_cents: number | null;
  parts_cents: number | null;
  tax_cents: number | null;
  freight_cents: number | null;
  credit_card_fee_cents: number | null;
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
      kind: "repair",
      sourceId: repair.id,
      cents: serviceCostCents({
        laborCents: line.labor_cents,
        partsCents: line.parts_cents,
        taxCents: line.tax_cents,
        freightCents: line.freight_cents,
        creditCardFeeCents: line.credit_card_fee_cents,
      }),
    });
  }
  return costs;
}
