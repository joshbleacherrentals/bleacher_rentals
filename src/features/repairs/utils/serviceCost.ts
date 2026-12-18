/**
 * The cost of one repair service: labor + parts + tax + freight + credit card fee. An empty amount
 * is 0. The one place where the sum is written in TypeScript (docs/specs/maintenance-credit-card-fee.md
 * §4.1); the form, the repair rows, ROI and Dashboard & Analytics all call it. The SQL trigger
 * `maintenance_line_items_sync_cost` keeps its own copy for `MaintenanceEvents.cost_cents`.
 */
export type ServiceAmounts = {
  laborCents: number | null;
  partsCents: number | null;
  taxCents: number | null;
  freightCents: number | null;
  creditCardFeeCents: number | null;
};

export function serviceCostCents(amounts: ServiceAmounts): number {
  return (
    (amounts.laborCents ?? 0) +
    (amounts.partsCents ?? 0) +
    (amounts.taxCents ?? 0) +
    (amounts.freightCents ?? 0) +
    (amounts.creditCardFeeCents ?? 0)
  );
}
