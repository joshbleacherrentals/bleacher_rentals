import { expect, typedGetAll } from "@/lib/powersync/typedQuery";
import { businessToday } from "@/features/alerts/util/pastAlerts";
import { transportationWindowEnd } from "@/features/alerts/util/transportationWindow";
import type { AlertTarget } from "../../../util/alertTooltip";
import { gridAlertsQuery } from "./gridAlertsQuery";

type AlertDetailsRow = {
  id: string;
  title: string | null;
  message: string | null;
};

/**
 * The alerts behind one badge, with their title and message, under the same rules the badge counts
 * by (`gridAlertsQuery`). An event tile counts the alerts of its event and of its place on the
 * bleacher; a work tracker, its own. Null when the target names nothing to look up.
 */
export function compileAlertDetailsQuery(today: string, windowEnd: string, target: AlertTarget) {
  const { eventUuid, bleacherEventUuid, workTrackerUuid } = target;
  if (!eventUuid && !bleacherEventUuid && !workTrackerUuid) return null;

  return gridAlertsQuery(today, windowEnd)
    .select(["a.id", "a.title", "a.message"])
    .where((eb) =>
      eb.or([
        ...(eventUuid
          ? [eb.and([eb("a.entity_type", "=", "event"), eb("a.entity_uuid", "=", eventUuid)])]
          : []),
        ...(bleacherEventUuid
          ? [
              eb.and([
                eb("a.entity_type", "=", "bleacher_event"),
                eb("a.entity_uuid", "=", bleacherEventUuid),
              ]),
            ]
          : []),
        ...(workTrackerUuid
          ? [
              eb.and([
                eb("a.entity_type", "=", "work_tracker"),
                eb("a.entity_uuid", "=", workTrackerUuid),
              ]),
            ]
          : []),
      ]),
    )
    .orderBy("a.title")
    .orderBy("a.id")
    .compile();
}

/** Reads the alerts behind a badge from the local database (offline, no network). */
export async function loadAlertDetails(target: AlertTarget): Promise<AlertDetailsRow[]> {
  const compiled = compileAlertDetailsQuery(businessToday(), transportationWindowEnd(), target);
  if (!compiled) return [];
  return typedGetAll(compiled, expect<AlertDetailsRow>());
}
