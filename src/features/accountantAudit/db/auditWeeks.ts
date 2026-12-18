import { db } from "@/components/providers/SystemProvider";
import type { AuditRange } from "../utils/auditRange";

/**
 * The local queries behind the weeks of the Audit tab. docs/specs/accountant-audit-06-weeks-under-
 * driver.md §2.3 (D2, D3, D4).
 *
 * A week is one `WorkTrackerGroups` row (one driver, Monday to Sunday); its trips are the trackers
 * whose `worktracker_group_uuid` is that group, whatever their status and their own date (D2). A
 * week is listed when at least one of its seven days is inside the range, and then it counts whole
 * (D3): `week_end >= from` and `week_start <= to`, each only when that end is set, both ends
 * included. The dates are `YYYY-MM-DD` text, so the comparison is a comparison of dates.
 */

/** Sentinel that matches no driver (inert query for "no driver"). */
const NO_DRIVER = "__none__";

/**
 * One row per week of any driver, with the sums of its trips, unordered (the caller folds and
 * sorts). The inner joins to `WorkTrackers`, `Drivers` and `Users` leave out a week with no trips
 * and a week whose driver or user row is missing (the scorecard's own joins). The aggregates use
 * the callback form: the app's `db` proxy strips the methods off `db.fn`.
 */
export function buildAuditWeeksQuery(range: AuditRange) {
  return db
    .selectFrom("WorkTrackerGroups as g")
    .innerJoin("WorkTrackers as wt", "wt.worktracker_group_uuid", "g.id")
    .innerJoin("Drivers as d", "d.id", "g.driver_uuid")
    .innerJoin("Users as u", "u.id", "d.user_uuid")
    .select(({ fn }) => [
      "g.id as group_id",
      "g.driver_uuid as driver_uuid",
      "u.id as user_uuid",
      "u.first_name as first_name",
      "u.last_name as last_name",
      "d.pay_currency as pay_currency",
      "d.tax_dec as tax_dec",
      "g.week_start as week_start",
      "g.week_end as week_end",
      "g.is_paid as is_paid",
      fn.sum<number | null>("wt.pay_cents").as("subtotal_cents"),
      fn.sum<number | null>("wt.distance_meters").as("distance_meters"),
      fn.sum<number | null>("wt.drive_minutes").as("drive_minutes"),
      fn.countAll<number>().as("trip_count"),
    ])
    .where("g.driver_uuid", "is not", null)
    .where("g.week_start", "is not", null)
    .where("g.week_end", "is not", null)
    .$if(range.from !== null, (qb) => qb.where("g.week_end", ">=", range.from!))
    .$if(range.to !== null, (qb) => qb.where("g.week_start", "<=", range.to!))
    .groupBy([
      "g.id",
      "g.driver_uuid",
      "u.id",
      "u.first_name",
      "u.last_name",
      "d.pay_currency",
      "d.tax_dec",
      "g.week_start",
      "g.week_end",
      "g.is_paid",
    ]);
}

/**
 * The ids of one driver's groups (weeks) that the range lists (D3): the same test as the weeks
 * query, used as a sub-select by the driver page, so its trips are exactly those of the weeks
 * under the driver's row (D11).
 */
export function auditDriverWeekIdsQuery(driverUuid: string | null, range: AuditRange) {
  return db
    .selectFrom("WorkTrackerGroups as wg")
    .select("wg.id")
    .where("wg.driver_uuid", "=", driverUuid ?? NO_DRIVER)
    .$if(range.from !== null, (qb) => qb.where("wg.week_end", ">=", range.from!))
    .$if(range.to !== null, (qb) => qb.where("wg.week_start", "<=", range.to!));
}
