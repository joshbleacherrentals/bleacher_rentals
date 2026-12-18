import { sql } from "kysely";
import { db } from "@/components/providers/SystemProvider";
import type { AuditRange } from "../utils/auditRange";
import { auditDriverWeekIdsQuery } from "./auditWeeks";

/**
 * The local queries behind the Audit tab: one driver's work trackers, a page at a time, with
 * Paid / Not paid read through the tracker's own group link.
 * docs/specs/accountant-audit-03-tracker-data.md §3. Which trackers are listed is changed by
 * accountant-audit-06-weeks-under-driver.md D11: those of the driver's whole weeks that the range
 * lists (D3), taken by the tracker's group, so the pager total equals the Trips of the drivers
 * table. (Spec 05's rule "a tracker with no date is never listed" no longer applies: a tracker is
 * listed by its group, not by its own date.)
 */

/**
 * A driver's trackers, newest date first (D5), every status (D1), before any paging. The group is
 * joined on `wt.worktracker_group_uuid` (A1, R1): no date comparison, no week arithmetic, at most
 * one group per tracker. Left joins throughout, so a missing type, bleacher or address row leaves
 * the tracker listed with nulls (R6). The last tie-break on `wt.id` keeps a row from moving between
 * pages (R3). One query behind both the pages and the Export to CSV button, so the file lists what
 * the pages list, in the same order.
 */
function auditTrackersQuery(driverUuid: string | null, range: AuditRange) {
  return (
    db
      .selectFrom("WorkTrackers as wt")
      .leftJoin("Bleachers as b", "b.id", "wt.bleacher_uuid")
      .leftJoin("WorkTrackerTypes as t", "t.id", "wt.work_tracker_type_uuid")
      .leftJoin("Addresses as pu", "pu.id", "wt.pickup_address_uuid")
      .leftJoin("Addresses as dof", "dof.id", "wt.dropoff_address_uuid")
      .leftJoin("WorkTrackerGroups as g", "g.id", "wt.worktracker_group_uuid")
      .select([
        "wt.id as id",
        "wt.status as status",
        "wt.date as date",
        "b.bleacher_number as bleacher_number",
        "t.code as type_code",
        "t.display_name as type_name",
        "pu.id as pickup_id",
        "pu.street as pickup_street",
        "pu.city as pickup_city",
        "pu.state_province as pickup_state_province",
        "pu.zip_postal as pickup_zip_postal",
        "dof.id as dropoff_id",
        "dof.street as dropoff_street",
        "dof.city as dropoff_city",
        "dof.state_province as dropoff_state_province",
        "dof.zip_postal as dropoff_zip_postal",
        "wt.drive_minutes as drive_minutes",
        "wt.distance_meters as distance_meters",
        "g.id as group_id",
        "g.is_paid as group_is_paid",
      ])
      // Spec 06 D11: the trackers of the driver's weeks that the range lists (D3), whole weeks.
      .where("wt.worktracker_group_uuid", "in", auditDriverWeekIdsQuery(driverUuid, range))
      .orderBy("wt.date", "desc")
      // Same-day trackers go by pickup time ("HH:MM:SS" text); Any Time (null) last in the day.
      .orderBy(sql<string>`wt.pickup_time_start is null`, "asc")
      .orderBy("wt.pickup_time_start", "asc")
      .orderBy("wt.id", "asc")
  );
}

/** One page of a driver's trackers (see `auditTrackersQuery`). */
export function buildAuditTrackersQuery(
  driverUuid: string | null,
  range: AuditRange,
  page: number,
  pageSize: number,
) {
  return auditTrackersQuery(driverUuid, range)
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .compile();
}

/** Every tracker of the driver's listed weeks, for the Export to CSV button: no paging. */
export function buildAuditTrackersExportQuery(driverUuid: string | null, range: AuditRange) {
  return auditTrackersQuery(driverUuid, range).compile();
}

/** How many trackers the driver's listed weeks hold: the total behind the pager (D11). */
export function buildAuditTrackerCountQuery(driverUuid: string | null, range: AuditRange) {
  return (
    db
      .selectFrom("WorkTrackers")
      // The callback form: `db` is the app's bound lazy proxy, which strips the methods off `db.fn`.
      .select(({ fn }) => fn.countAll<number>().as("total"))
      .where("worktracker_group_uuid", "in", auditDriverWeekIdsQuery(driverUuid, range))
      .compile()
  );
}
