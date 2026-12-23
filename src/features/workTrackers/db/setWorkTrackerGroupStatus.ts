import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../../../database.types";

/**
 * Sets the status of a driver's week. A role that may not change it gets no error from the
 * database, only no changed row, so the row is asked back and its absence is the refusal.
 */
export async function setWorkTrackerGroupStatus(
  supabase: SupabaseClient<Database>,
  groupId: string,
  status: Database["public"]["Enums"]["worktracker_group_status"],
): Promise<void> {
  const { data, error } = await supabase
    .from("WorkTrackerGroups")
    .update({ status })
    .eq("id", groupId)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("You do not have permission to change this week's status.");
}
