import type { PayCurrency } from "@/features/workTrackers/util/payCurrencyFilter";
import type { AuditWeek } from "./auditWeeks";

/**
 * One row of the drivers table of the Audit tab, and what turns the query result into rows.
 * docs/specs/accountant-audit-05-drivers-table.md §2.1 (D17, R6, R23, R24), changed by
 * accountant-audit-06-weeks-under-driver.md §2.2 (the weeks, Trips Subtotal and Paid).
 */

export type AuditDriverRow = {
  driverUuid: string;
  firstName: string | null;
  lastName: string | null;
  /** The driver's own currency (R24); an empty one counts as USD, as on /work-trackers. */
  payCurrency: PayCurrency;
  /** Sums over the driver's whole weeks (spec 06 D4). */
  distanceMeters: number;
  driveMinutes: number;
  tripCount: number;
  /** Trips Subtotal: the sum of the weeks' subtotals, before tax (D6). */
  subtotalCents: number;
  /** Paid: the subtotals of the weeks whose group is paid, before tax (D6). */
  paidCents: number;
  /** The driver's weeks, newest first (D8). */
  weeks: AuditWeek[];
};

/** R6: a case-insensitive "contains" on "first last", on the trimmed text; empty text keeps all. */
export function filterAuditDriverRows(rows: AuditDriverRow[], search: string): AuditDriverRow[] {
  const needle = search.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((r) =>
    [r.firstName, r.lastName].filter(Boolean).join(" ").toLowerCase().includes(needle),
  );
}

/**
 * Spec 06 D7: opens a closed driver and closes an open one, in a new set. Any number can be open
 * at once; which ones are open is plain state, not in the URL.
 */
export function toggleOpenDriver(open: ReadonlySet<string>, driverUuid: string): Set<string> {
  const next = new Set(open);
  if (!next.delete(driverUuid)) next.add(driverUuid);
  return next;
}
