import { describe, it, expect } from "vitest";
import { autoWorkTrackerKey, countModelTrackers } from "./autoWorkTrackerKey";

describe("autoWorkTrackerKey", () => {
  it("joins the zone and the week start", () => {
    expect(autoWorkTrackerKey("zone-1", "2026-09-14")).toBe("zone-1|2026-09-14");
  });
});

describe("countModelTrackers", () => {
  const key = "zone-1|2026-09-14";

  it("counts the model's trackers, its drafts, and everyone else's", () => {
    expect(
      countModelTrackers(
        [
          { auto_work_tracker_id: key, status: "draft" },
          { auto_work_tracker_id: key, status: "draft" },
          { auto_work_tracker_id: key, status: "released" },
          { auto_work_tracker_id: null, status: "draft" },
          { auto_work_tracker_id: "zone-1|2026-09-07", status: "draft" },
        ],
        key,
      ),
    ).toEqual({ model: 3, modelDrafts: 2, billedDrafts: 0, manual: 2 });
  });

  it("does not offer to delete a draft of a week that has a QuickBooks bill", () => {
    expect(
      countModelTrackers(
        [
          { auto_work_tracker_id: key, status: "draft", qbo_bill_id: "208" },
          { auto_work_tracker_id: key, status: "draft", qbo_bill_id: "" },
        ],
        key,
      ),
    ).toEqual({ model: 2, modelDrafts: 1, billedDrafts: 1, manual: 0 });
  });

  it("is all zeros for an empty week", () => {
    expect(countModelTrackers([], key)).toEqual({
      model: 0,
      modelDrafts: 0,
      billedDrafts: 0,
      manual: 0,
    });
  });
});
