import type { Tables } from "../../../../database.types";
import { buildWorkTrackerDraft } from "@/features/workTrackers/util/createWorkTrackerDraft";
import type { RepairService } from "./repairRows";

/**
 * The new work tracker the Work Tracker button of a service window opens
 * (docs/specs/repair-work-tracker.md 4.6, D22). The service knows its bleacher, so the tracker starts
 * with it chosen; the date is left for the user, as in the repair window. A service with no bleacher
 * (an empty id) gives a tracker with none. Pure, so it is tested without React.
 */
export function serviceWorkTrackerDraft(
  service: Pick<RepairService, "bleacherUuid">,
): Tables<"WorkTrackers"> {
  return buildWorkTrackerDraft({ bleacherUuid: service.bleacherUuid || null, date: null });
}
