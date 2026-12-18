import { DateTime } from "luxon";
import { normalizePayCurrency } from "@/features/workTrackers/util/payCurrencyFilter";
import type { AuditDriverRow } from "./auditDriverRows";

/**
 * The weeks under a driver on the Audit tab: what one pay group (one driver, one Monday-Sunday
 * week) is worth, and how the groups fold into the drivers table.
 * docs/specs/accountant-audit-06-weeks-under-driver.md §2.2 (D2-D6, D8, D10).
 */

/** What the weeks query returns for one pay group: its trips' sums. */
export type AuditWeekResultRow = {
  group_id: string;
  /** Nullable like the columns; the query leaves out a group with no driver or no dates. */
  driver_uuid: string | null;
  /** The driver's user: the Work Trackers page is `/work-trackers/{week}/{user}` (D10). */
  user_uuid: string;
  first_name: string | null;
  last_name: string | null;
  pay_currency: string | null;
  tax_dec: number | null;
  week_start: string | null; // YYYY-MM-DD
  week_end: string | null; // YYYY-MM-DD
  is_paid: number | null; // 0 / 1 in the local table
  subtotal_cents: number | null;
  distance_meters: number | null;
  drive_minutes: number | null;
  trip_count: number;
};

export type AuditWeek = {
  groupId: string;
  weekStart: string;
  weekEnd: string;
  billNumber: string; // "12/07-12/13"
  tripCount: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  isPaid: boolean;
  workTrackersHref: string; // /work-trackers/2026-12-07/<user id>
};

/**
 * D5: the tax of a week is `round(subtotal x rate / 100)` and the total is the two added: the rule
 * of the Work Tracker Group window (`calculateFinancialTotals`, with the same expressions, so the
 * two never differ by a cent). An empty rate is no tax.
 */
export function auditWeekAmounts(
  subtotalCents: number,
  taxDec: number | null,
): { taxCents: number; totalCents: number } {
  const taxCents = Math.round(subtotalCents * ((taxDec ?? 0) / 100));
  return { taxCents, totalCents: Math.round(subtotalCents + taxCents) };
}

/** `12/07-12/13`: the Bill # the Work Tracker Group window gives the QuickBooks bill. */
export function weekBillNumber(weekStart: string, weekEnd: string): string {
  return `${DateTime.fromISO(weekStart).toFormat("MM/dd")}-${DateTime.fromISO(weekEnd).toFormat("MM/dd")}`;
}

/** `Dec 07 - Dec 13, 2026`: the week as the Work Tracker Group window prints it. */
export function formatWeekLabel(weekStart: string, weekEnd: string): string {
  return `${DateTime.fromISO(weekStart).toFormat("MMM dd")} - ${DateTime.fromISO(weekEnd).toFormat("MMM dd, yyyy")}`;
}

/** D10: the Work Trackers page of the driver for that week (`weekStart` is the Monday). */
export function weekWorkTrackersHref(weekStart: string, userUuid: string): string {
  return `/work-trackers/${weekStart}/${userUuid}`;
}

/**
 * D4, D6, D8: folds the groups into one row per driver. A driver's distance, drive time, trips,
 * Trips Subtotal and Paid are sums over the driver's weeks, so a row always equals its list. The
 * weeks go newest first; the drivers keep the order of the query (sorting is a separate step).
 */
export function foldAuditWeeks(rows: AuditWeekResultRow[]): AuditDriverRow[] {
  const byDriver = new Map<string, AuditDriverRow>();
  for (const r of rows) {
    // The SQL already leaves these out; the type cannot say so.
    if (r.driver_uuid === null || r.week_start === null || r.week_end === null) continue;
    const subtotalCents = r.subtotal_cents ?? 0;
    const { taxCents, totalCents } = auditWeekAmounts(subtotalCents, r.tax_dec);
    const isPaid = !!r.is_paid;
    const week: AuditWeek = {
      groupId: r.group_id,
      weekStart: r.week_start,
      weekEnd: r.week_end,
      billNumber: weekBillNumber(r.week_start, r.week_end),
      tripCount: r.trip_count,
      subtotalCents,
      taxCents,
      totalCents,
      isPaid,
      workTrackersHref: weekWorkTrackersHref(r.week_start, r.user_uuid),
    };
    let driver = byDriver.get(r.driver_uuid);
    if (!driver) {
      driver = {
        driverUuid: r.driver_uuid,
        firstName: r.first_name,
        lastName: r.last_name,
        payCurrency: normalizePayCurrency(r.pay_currency),
        distanceMeters: 0,
        driveMinutes: 0,
        tripCount: 0,
        subtotalCents: 0,
        paidCents: 0,
        weeks: [],
      };
      byDriver.set(r.driver_uuid, driver);
    }
    driver.distanceMeters += r.distance_meters ?? 0;
    driver.driveMinutes += r.drive_minutes ?? 0;
    driver.tripCount += r.trip_count;
    driver.subtotalCents += subtotalCents;
    if (isPaid) driver.paidCents += subtotalCents;
    driver.weeks.push(week);
  }
  const drivers = [...byDriver.values()];
  for (const d of drivers) {
    d.weeks.sort((a, b) =>
      a.weekStart === b.weekStart
        ? a.groupId < b.groupId
          ? -1
          : 1
        : a.weekStart < b.weekStart
          ? 1
          : -1,
    );
  }
  return drivers;
}
