import { describe, expect, it } from "vitest";
import {
  getSelectableWorkTrackerTypes,
  isSingleFieldSetType,
  lockedWorkTrackerTypeCode,
  showsBleacherSwap,
} from "./workTrackerTypeDisplay";

const ALL_TYPES = [
  { id: "trip-1", display_name: "Trip", code: "trip" },
  { id: "repair-1", display_name: "Repair / Maintenance", code: "repair_maintenance" },
  {
    id: "other-1",
    display_name: "Site Visit / Cleaning / Other",
    code: "site_visit_cleaning_other",
  },
  { id: "site-visit-1", display_name: "Site Visit", code: null },
  { id: "setup-1", display_name: "Set up", code: null },
  { id: "hotel-1", display_name: "Hotel/ Per Diem", code: null },
  { id: "teardown-1", display_name: "Tear down", code: null },
  { id: "deadhead-1", display_name: "Deadhead", code: null },
];

describe("getSelectableWorkTrackerTypes", () => {
  it("returns only the rows with a canonical code, regardless of extra DB rows", () => {
    const result = getSelectableWorkTrackerTypes(ALL_TYPES);
    expect(result.map((t) => t.id)).toEqual(["trip-1", "repair-1", "other-1"]);
  });

  it("keeps each type's real display_name as-is (no relabeling)", () => {
    const result = getSelectableWorkTrackerTypes(ALL_TYPES);
    expect(result.map((t) => t.display_name)).toEqual([
      "Trip",
      "Repair / Maintenance",
      "Site Visit / Cleaning / Other",
    ]);
  });

  it("orders trip, repair_maintenance, site_visit_cleaning_other regardless of the DB's row/sort order", () => {
    // Shuffled and reversed relative to ALL_TYPES / the DB's sort_order.
    const shuffled = [
      { id: "deadhead-1", display_name: "Deadhead", code: null },
      {
        id: "other-1",
        display_name: "Site Visit / Cleaning / Other",
        code: "site_visit_cleaning_other",
      },
      { id: "repair-1", display_name: "Repair / Maintenance", code: "repair_maintenance" },
      { id: "trip-1", display_name: "Trip", code: "trip" },
    ];
    const result = getSelectableWorkTrackerTypes(shuffled);
    expect(result.map((t) => t.id)).toEqual(["trip-1", "repair-1", "other-1"]);
  });

  it("keeps a currently-selected type with no code in the list so it isn't dropped from an open work tracker", () => {
    const result = getSelectableWorkTrackerTypes(ALL_TYPES, "deadhead-1");
    expect(result.map((t) => t.id)).toEqual(["trip-1", "repair-1", "other-1", "deadhead-1"]);
    expect(result.find((t) => t.id === "deadhead-1")?.display_name).toBe("Deadhead");
  });

  it("does not duplicate a canonical type when it is the current selection", () => {
    const result = getSelectableWorkTrackerTypes(ALL_TYPES, "repair-1");
    expect(result.map((t) => t.id)).toEqual(["trip-1", "repair-1", "other-1"]);
  });

  it("skips a canonical code that is missing entirely from the DB rather than breaking", () => {
    const missingOther = ALL_TYPES.filter((t) => t.code !== "site_visit_cleaning_other");
    const result = getSelectableWorkTrackerTypes(missingOther);
    expect(result.map((t) => t.id)).toEqual(["trip-1", "repair-1"]);
  });

  it("handles an empty or unmatched type list", () => {
    expect(getSelectableWorkTrackerTypes([])).toEqual([]);
    expect(
      getSelectableWorkTrackerTypes([{ id: "x", display_name: "Random", code: null }]),
    ).toEqual([]);
  });
});

describe("isSingleFieldSetType", () => {
  it("is false for trip", () => {
    expect(isSingleFieldSetType("trip")).toBe(false);
  });

  it("is true for repair_maintenance and site_visit_cleaning_other", () => {
    expect(isSingleFieldSetType("repair_maintenance")).toBe(true);
    expect(isSingleFieldSetType("site_visit_cleaning_other")).toBe(true);
  });

  it("defaults to false (the full Trip-style layout) when there is no code at all", () => {
    expect(isSingleFieldSetType(null)).toBe(false);
    expect(isSingleFieldSetType(undefined)).toBe(false);
  });

  it("treats any non-null code other than trip as single-field-set", () => {
    expect(isSingleFieldSetType("some_future_code")).toBe(true);
  });
});

// docs/specs/repair-work-tracker.md §4.4 (D7, D11).
describe("lockedWorkTrackerTypeCode", () => {
  it("fixes a maintainer who is neither admin nor account manager to Repair / Maintenance", () => {
    expect(
      lockedWorkTrackerTypeCode({ isAdmin: false, isAccountManager: false, isMaintainer: true }),
    ).toBe("repair_maintenance");
  });

  it("leaves the choice free for an administrator, also one who is a maintainer", () => {
    expect(
      lockedWorkTrackerTypeCode({ isAdmin: true, isAccountManager: false, isMaintainer: true }),
    ).toBeNull();
  });

  it("leaves the choice free for an account manager who is also a maintainer (the union of the roles)", () => {
    expect(
      lockedWorkTrackerTypeCode({ isAdmin: false, isAccountManager: true, isMaintainer: true }),
    ).toBeNull();
  });

  it("locks nothing for a user who is not a maintainer", () => {
    expect(
      lockedWorkTrackerTypeCode({ isAdmin: false, isAccountManager: false, isMaintainer: false }),
    ).toBeNull();
  });
});

describe("getSelectableWorkTrackerTypes with a locked code", () => {
  it("lists that type only", () => {
    const result = getSelectableWorkTrackerTypes(ALL_TYPES, "repair-1", "repair_maintenance");
    expect(result.map((t) => t.id)).toEqual(["repair-1"]);
  });

  it("still lists that type only when the open tracker is on another one", () => {
    const result = getSelectableWorkTrackerTypes(ALL_TYPES, "trip-1", "repair_maintenance");
    expect(result.map((t) => t.id)).toEqual(["repair-1"]);
  });

  it("lists nothing while the type has not synced yet", () => {
    const result = getSelectableWorkTrackerTypes(
      [{ id: "trip-1", display_name: "Trip", code: "trip" }],
      null,
      "repair_maintenance",
    );
    expect(result).toEqual([]);
  });

  it("is unchanged without a locked code", () => {
    expect(getSelectableWorkTrackerTypes(ALL_TYPES, null, null).map((t) => t.id)).toEqual([
      "trip-1",
      "repair-1",
      "other-1",
    ]);
  });
});

describe("showsBleacherSwap", () => {
  it("hides the swap only for Repair / Maintenance (D11)", () => {
    expect(showsBleacherSwap("repair_maintenance")).toBe(false);
  });

  it("keeps it for Trip, Site Visit, a legacy type with no code and an unknown tracker", () => {
    expect(showsBleacherSwap("trip")).toBe(true);
    expect(showsBleacherSwap("site_visit_cleaning_other")).toBe(true);
    expect(showsBleacherSwap(null)).toBe(true);
    expect(showsBleacherSwap(undefined)).toBe(true);
  });
});
