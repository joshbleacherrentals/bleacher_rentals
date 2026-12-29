import { describe, it, expect } from "vitest";
import {
  canEditWorkTracker,
  canMaintainerEditWorkTracker,
  canMaintainerReleaseWorkTracker,
  canReleaseWorkTracker,
} from "./canEditWorkTracker";

describe("canEditWorkTracker", () => {
  it("admin can always edit", () => {
    expect(canEditWorkTracker({ isAdmin: true, isAccountManager: false, isNew: false })).toBe(true);
  });

  it("admin can create", () => {
    expect(canEditWorkTracker({ isAdmin: true, isAccountManager: false, isNew: true })).toBe(true);
  });

  it("AM can create (canCreate defaults true)", () => {
    expect(canEditWorkTracker({ isAdmin: false, isAccountManager: true, isNew: true })).toBe(true);
  });

  it("viewer cannot create (canCreate=false)", () => {
    expect(
      canEditWorkTracker({
        isAdmin: false,
        isAccountManager: false,
        isNew: true,
        canCreate: false,
      }),
    ).toBe(false);
  });

  it("non-AM non-admin cannot edit existing", () => {
    expect(canEditWorkTracker({ isAdmin: false, isAccountManager: false, isNew: false })).toBe(
      false,
    );
  });

  describe("Lead AM", () => {
    const base = {
      isAdmin: false,
      isAccountManager: true,
      isNew: false,
      zoneUuid: "zone-a",
      leadZoneIds: ["zone-a"],
      accountManagerZoneIds: ["zone-a", "zone-b"],
    };

    it("can edit any WT in their lead zone", () => {
      expect(canEditWorkTracker({ ...base, createdByUserId: "other-user", userId: "me" })).toBe(
        true,
      );
    });

    it("can edit own WT in lead zone", () => {
      expect(canEditWorkTracker({ ...base, createdByUserId: "me", userId: "me" })).toBe(true);
    });
  });

  describe("Junior AM", () => {
    const base = {
      isAdmin: false,
      isAccountManager: true,
      isNew: false,
      zoneUuid: "zone-b",
      leadZoneIds: ["zone-a"],
      accountManagerZoneIds: ["zone-a", "zone-b"],
    };

    it("can edit own WT", () => {
      expect(canEditWorkTracker({ ...base, createdByUserId: "me", userId: "me" })).toBe(true);
    });

    it("cannot edit WT created by someone else", () => {
      expect(canEditWorkTracker({ ...base, createdByUserId: "other-user", userId: "me" })).toBe(
        false,
      );
    });

    it("cannot edit when userId is null", () => {
      expect(canEditWorkTracker({ ...base, createdByUserId: "me", userId: null })).toBe(false);
    });
  });
});

describe("canReleaseWorkTracker", () => {
  it("admin can always release", () => {
    expect(
      canReleaseWorkTracker({
        isAdmin: true,
        zoneUuid: "zone-a",
        leadZoneIds: [],
        accountManagerZoneIds: [],
      }),
    ).toBe(true);
  });

  it("lead AM can release in their lead zone", () => {
    expect(
      canReleaseWorkTracker({
        isAdmin: false,
        zoneUuid: "zone-a",
        leadZoneIds: ["zone-a"],
        accountManagerZoneIds: ["zone-a", "zone-b"],
      }),
    ).toBe(true);
  });

  it("junior AM cannot release", () => {
    expect(
      canReleaseWorkTracker({
        isAdmin: false,
        zoneUuid: "zone-b",
        leadZoneIds: ["zone-a"],
        accountManagerZoneIds: ["zone-a", "zone-b"],
      }),
    ).toBe(false);
  });

  it("non-AM cannot release", () => {
    expect(
      canReleaseWorkTracker({
        isAdmin: false,
        zoneUuid: "zone-a",
        leadZoneIds: [],
        accountManagerZoneIds: [],
      }),
    ).toBe(false);
  });

  // The bleacher of zone-a is lent to zone-b on the tracker's date.
  const lentToB = { isAdmin: false, zoneUuid: "zone-a", borrowingZoneIds: ["zone-b"] };

  it("lead of the zone that borrows the bleacher can release", () => {
    expect(
      canReleaseWorkTracker({
        ...lentToB,
        leadZoneIds: ["zone-b"],
        accountManagerZoneIds: ["zone-a", "zone-b"],
      }),
    ).toBe(true);
  });

  it("junior of the borrowing zone cannot release", () => {
    expect(
      canReleaseWorkTracker({
        ...lentToB,
        leadZoneIds: [],
        accountManagerZoneIds: ["zone-b"],
      }),
    ).toBe(false);
  });

  it("lead of a zone that does not borrow the bleacher cannot release", () => {
    expect(
      canReleaseWorkTracker({
        ...lentToB,
        leadZoneIds: ["zone-c"],
        accountManagerZoneIds: ["zone-c"],
      }),
    ).toBe(false);
  });

  it("lead of the bleacher's own zone can still release while it is lent out", () => {
    expect(
      canReleaseWorkTracker({
        ...lentToB,
        leadZoneIds: ["zone-a"],
        accountManagerZoneIds: ["zone-a"],
      }),
    ).toBe(true);
  });
});

// docs/specs/repair-work-tracker.md §4.4 (D4, D8, D12, D16): what the maintainer is shown.
describe("canMaintainerEditWorkTracker", () => {
  it("lets a maintainer create a tracker (its type is fixed to Repair / Maintenance)", () => {
    expect(
      canMaintainerEditWorkTracker({ isMaintainer: true, isNew: true, isRepairType: false }),
    ).toBe(true);
  });

  it("lets a maintainer edit any tracker of the type, whoever made it and whatever its status", () => {
    expect(
      canMaintainerEditWorkTracker({ isMaintainer: true, isNew: false, isRepairType: true }),
    ).toBe(true);
  });

  it("keeps a Trip or a Site Visit read-only for a maintainer (D12)", () => {
    expect(
      canMaintainerEditWorkTracker({ isMaintainer: true, isNew: false, isRepairType: false }),
    ).toBe(false);
  });

  it("gives nothing to a user who is not a maintainer", () => {
    expect(
      canMaintainerEditWorkTracker({ isMaintainer: false, isNew: true, isRepairType: true }),
    ).toBe(false);
    expect(
      canMaintainerEditWorkTracker({ isMaintainer: false, isNew: false, isRepairType: true }),
    ).toBe(false);
  });
});

describe("canMaintainerReleaseWorkTracker", () => {
  it("lets a maintainer release a tracker of the type (D4)", () => {
    expect(canMaintainerReleaseWorkTracker({ isMaintainer: true, isRepairType: true })).toBe(true);
  });

  it("does not let a maintainer release another type", () => {
    expect(canMaintainerReleaseWorkTracker({ isMaintainer: true, isRepairType: false })).toBe(
      false,
    );
  });

  it("does not let anyone else release through this rule", () => {
    expect(canMaintainerReleaseWorkTracker({ isMaintainer: false, isRepairType: true })).toBe(
      false,
    );
  });
});
