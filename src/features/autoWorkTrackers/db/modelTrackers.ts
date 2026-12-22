import type { CompiledQuery, ExpressionBuilder } from "kysely";
import { db } from "@/components/providers/SystemProvider";
import { weekEndOf } from "../utils/week";
import { OFF_STATUSES } from "./tripsNeeded";

/**
 * The work trackers counted on the Auto Work Trackers panel: the ones the model made for this zone
 * and week (by key), and the live ones on the zone's bleachers dated in the week.
 */
export function weekTrackersQuery(zoneId: string, weekStart: string, key: string) {
  const weekEnd = weekEndOf(weekStart);
  return db
    .selectFrom("WorkTrackers as w")
    .leftJoin("Bleachers as b", "b.id", "w.bleacher_uuid")
    .leftJoin("WorkTrackerGroups as g", "g.id", "w.worktracker_group_uuid")
    .select([
      "w.id as id",
      "w.auto_work_tracker_id as auto_work_tracker_id",
      "w.status as status",
      "w.created_at as created_at",
      "g.qbo_bill_id as qbo_bill_id",
    ])
    .where((eb) =>
      eb.or([
        eb("w.auto_work_tracker_id", "=", key),
        eb.and([
          eb("b.zone_uuid", "=", zoneId),
          eb("b.deleted", "=", 0),
          eb("w.date", ">=", weekStart),
          eb("w.date", "<=", weekEnd),
          eb.or([eb("w.status", "is", null), eb("w.status", "not in", OFF_STATUSES)]),
        ]),
      ]),
    )
    .compile();
}

/**
 * Deletes the model's drafts for a zone and week: their line items, then the work trackers. Only
 * drafts still carrying the key, so released trackers and any tracker saved in the modal are kept.
 * A draft in a driver's week that has a QuickBooks bill is kept too: that week is locked, and the
 * database refuses its deletion (docs/specs/work-tracker-billed-week-lock.md).
 */
export function deleteModelDraftsStatements(key: string): CompiledQuery[] {
  const billedGroups = db
    .selectFrom("WorkTrackerGroups")
    .select("id")
    .where("qbo_bill_id", "is not", null)
    .where("qbo_bill_id", "<>", "");
  const notBilled = (eb: ExpressionBuilder<any, any>) =>
    eb.or([
      eb("worktracker_group_uuid", "is", null),
      eb("worktracker_group_uuid", "not in", billedGroups),
    ]);
  const ids = db
    .selectFrom("WorkTrackers")
    .select("id")
    .where("auto_work_tracker_id", "=", key)
    .where("status", "=", "draft")
    .where(notBilled);
  return [
    db.deleteFrom("WorkTrackerLineItems").where("work_tracker_uuid", "in", ids).compile(),
    db
      .deleteFrom("WorkTrackers")
      .where("auto_work_tracker_id", "=", key)
      .where("status", "=", "draft")
      .where(notBilled)
      .compile(),
  ];
}
