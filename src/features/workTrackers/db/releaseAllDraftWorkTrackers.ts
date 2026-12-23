import { Database } from "../../../../database.types";
import { SupabaseClient } from "@supabase/supabase-js";
import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";
import { fetchWorkTrackersForUserUuidAndStartDate } from "./db";
import { buildReleaseAllNotification, insertDriverNotification } from "./notifications";
import { fetchBilledWeekKeys } from "./workTrackerBilledWeek";
import { billedWeekKey } from "../logic/workTrackerBilledWeek";

/**
 * The drafts of the week that can be released, using the same query as TripList. A tracker of a
 * week that has a QuickBooks bill is locked: the database would refuse its release and the refusal
 * would discard the rest of the transaction, so those are left out.
 */
export async function fetchReleasableDrafts(
  supabase: SupabaseClient<Database>,
  userUuid: string,
  startDate: string,
) {
  const { workTrackers } = await fetchWorkTrackersForUserUuidAndStartDate(
    supabase,
    userUuid,
    startDate,
    false,
  );

  const drafts = workTrackers.filter((row) => row.workTracker.status === "draft");

  const billed = await fetchBilledWeekKeys(
    drafts.map((row) => ({ driverUuid: row.workTracker.driver_uuid, date: row.workTracker.date })),
  );
  return drafts.filter((row) => {
    const { driver_uuid, date } = row.workTracker;
    const key = driver_uuid && date ? billedWeekKey(driver_uuid, date) : null;
    return key === null || !billed.has(key);
  });
}

/**
 * Releases every draft of the week that can be released.
 *
 * Returns the count of released work trackers, or throws on error.
 */
export async function releaseAllDraftWorkTrackers(
  supabase: SupabaseClient<Database>,
  userUuid: string,
  startDate: string,
): Promise<number> {
  const drafts = await fetchReleasableDrafts(supabase, userUuid, startDate);
  const draftIds = drafts.map((row) => row.workTracker.id);

  if (draftIds.length === 0) return 0;

  // Local-first writes: mutate the PowerSync DB; BackendConnector syncs both
  // the status PATCH and the notification INSERT back to Supabase.
  const compiled = db
    .updateTable("WorkTrackers")
    .set({ status: "released" })
    .where("id", "in", draftIds)
    .compile();
  await typedExecute(compiled);

  await insertDriverNotification(userUuid, buildReleaseAllNotification(draftIds.length, startDate));

  return draftIds.length;
}
