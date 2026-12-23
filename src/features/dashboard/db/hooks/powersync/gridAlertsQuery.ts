import { db } from "@/components/providers/SystemProvider";
import { TRANSPORTATION_TITLE } from "@/features/alerts/util/transportationWindow";

/**
 * The alerts the grid shows, before anything is selected from them: the one place that decides
 * which alerts count. The badge counts them (`compileAlertCountsQuery`) and its tooltip lists them
 * (`compileAlertDetailsQuery`), so the two can never disagree.
 *
 * The same two rules the alerts dropdown applies, pushed into SQL because this feeds the PixiJS
 * grid and the table runs to tens of thousands of rows:
 *
 *  - nothing whose entity is already past (docs/specs/no-past-alerts.md), and
 *  - "No Transportation" only for events starting inside the booking window.
 *
 * An entity with no date is kept: it may simply not be synced to this user, and the server
 * cleanup decides those.
 */
export function gridAlertsQuery(today: string, windowEnd: string) {
  return db
    .selectFrom("Alerts as a")
    .leftJoin("Events as ev", (join) =>
      join.onRef("ev.id", "=", "a.entity_uuid").on("a.entity_type", "=", "event"),
    )
    .leftJoin("BleacherEvents as be", (join) =>
      join.onRef("be.id", "=", "a.entity_uuid").on("a.entity_type", "=", "bleacher_event"),
    )
    .leftJoin("Events as bev", "bev.id", "be.event_uuid")
    .leftJoin("WorkTrackers as wt", (join) =>
      join.onRef("wt.id", "=", "a.entity_uuid").on("a.entity_type", "=", "work_tracker"),
    )
    .where((eb) =>
      eb.or([
        eb(eb.fn.coalesce("ev.event_end", "bev.event_end", "wt.date"), "is", null),
        eb(eb.fn.coalesce("ev.event_end", "bev.event_end", "wt.date"), ">=", today),
      ]),
    )
    .where((eb) =>
      eb.or([
        eb("a.title", "!=", TRANSPORTATION_TITLE),
        eb(eb.fn.coalesce("ev.event_start", "bev.event_start", "wt.date"), "is", null),
        eb.and([
          eb(eb.fn.coalesce("ev.event_start", "bev.event_start", "wt.date"), ">=", today),
          eb(eb.fn.coalesce("ev.event_start", "bev.event_start", "wt.date"), "<=", windowEnd),
        ]),
      ]),
    );
}
