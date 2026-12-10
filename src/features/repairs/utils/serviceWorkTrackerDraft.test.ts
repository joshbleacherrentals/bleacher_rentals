import { describe, expect, it } from "vitest";
import { repairService } from "./repairRowFixture";
import { serviceWorkTrackerDraft } from "./serviceWorkTrackerDraft";

// docs/specs/repair-work-tracker.md 4.6 (D22): the Work Tracker button of the service window opens a
// new tracker with the bleacher of the service already chosen, and nothing else filled in.
describe("serviceWorkTrackerDraft", () => {
  it("opens a new tracker on the bleacher of the service, with no date", () => {
    const draft = serviceWorkTrackerDraft(repairService({ id: "s1", bleacherUuid: "bleacher-26" }));

    expect(draft.id).toBe("-1");
    expect(draft.bleacher_uuid).toBe("bleacher-26");
    expect(draft.date).toBeNull();
    expect(draft.status).toBe("draft");
    expect(draft.work_tracker_type_uuid).toBeNull();
  });

  it("opens with no bleacher when the service has none", () => {
    const draft = serviceWorkTrackerDraft(repairService({ id: "s1", bleacherUuid: "" }));

    expect(draft.id).toBe("-1");
    expect(draft.bleacher_uuid).toBeNull();
  });
});
