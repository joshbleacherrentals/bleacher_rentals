import { describe, expect, it } from "vitest";
import {
  billNeedsUpdate,
  billedWeekDragBlock,
  billedWeekKey,
  hasQuickBooksBill,
  mondayOf,
  movesIntoBilledWeek,
  workTrackerLockState,
} from "./workTrackerBilledWeek";

describe("mondayOf", () => {
  it("is the Monday of the week of any day, Monday to Sunday", () => {
    expect(mondayOf("2026-09-21")).toBe("2026-09-21");
    expect(mondayOf("2026-09-22")).toBe("2026-09-21");
    expect(mondayOf("2026-09-27")).toBe("2026-09-21");
    expect(mondayOf("2026-09-28")).toBe("2026-09-28");
  });

  it("is null for a missing or unreadable date", () => {
    expect(mondayOf(null)).toBeNull();
    expect(mondayOf("")).toBeNull();
    expect(mondayOf("not a date")).toBeNull();
  });
});

describe("hasQuickBooksBill", () => {
  it("is true for a non-empty bill id, whatever the status", () => {
    expect(hasQuickBooksBill("QBO-1")).toBe(true);
  });

  it("is false for no bill", () => {
    expect(hasQuickBooksBill(null)).toBe(false);
    expect(hasQuickBooksBill(undefined)).toBe(false);
    expect(hasQuickBooksBill("")).toBe(false);
    expect(hasQuickBooksBill("   ")).toBe(false);
  });
});

describe("workTrackerLockState", () => {
  it("is open when the week has no bill", () => {
    expect(workTrackerLockState({ billed: false, isAdmin: false, unlocked: false })).toBe("open");
    expect(workTrackerLockState({ billed: false, isAdmin: true, unlocked: false })).toBe("open");
  });

  it("is locked for everyone but an administrator when the week has a bill", () => {
    expect(workTrackerLockState({ billed: true, isAdmin: false, unlocked: false })).toBe("locked");
  });

  it("is unlockable for an administrator, and open once he has unlocked it", () => {
    expect(workTrackerLockState({ billed: true, isAdmin: true, unlocked: false })).toBe(
      "unlockable",
    );
    expect(workTrackerLockState({ billed: true, isAdmin: true, unlocked: true })).toBe("open");
  });

  it("ignores an unlock held by someone who is not an administrator", () => {
    expect(workTrackerLockState({ billed: true, isAdmin: false, unlocked: true })).toBe("locked");
  });
});

describe("movesIntoBilledWeek", () => {
  const stored = { driverUuid: "d1", date: "2026-09-22" };

  it("is false when the new week has no bill", () => {
    expect(
      movesIntoBilledWeek({
        stored,
        next: { driverUuid: "d1", date: "2026-09-30" },
        nextBilled: false,
      }),
    ).toBe(false);
  });

  it("is true for a new tracker in a billed week", () => {
    expect(
      movesIntoBilledWeek({
        stored: null,
        next: { driverUuid: "d1", date: "2026-09-23" },
        nextBilled: true,
      }),
    ).toBe(true);
  });

  it("is false for another day of the tracker's own billed week", () => {
    expect(
      movesIntoBilledWeek({
        stored,
        next: { driverUuid: "d1", date: "2026-09-25" },
        nextBilled: true,
      }),
    ).toBe(false);
  });

  it("is true for a billed week of another driver or another week", () => {
    expect(
      movesIntoBilledWeek({
        stored,
        next: { driverUuid: "d2", date: "2026-09-22" },
        nextBilled: true,
      }),
    ).toBe(true);
    expect(
      movesIntoBilledWeek({
        stored,
        next: { driverUuid: "d1", date: "2026-09-29" },
        nextBilled: true,
      }),
    ).toBe(true);
  });

  it("is false while the driver or the date is not chosen yet", () => {
    expect(
      movesIntoBilledWeek({
        stored: null,
        next: { driverUuid: null, date: "2026-09-23" },
        nextBilled: true,
      }),
    ).toBe(false);
    expect(
      movesIntoBilledWeek({
        stored: null,
        next: { driverUuid: "d1", date: null },
        nextBilled: true,
      }),
    ).toBe(false);
  });
});

describe("billedWeekKey", () => {
  it("is the same for every day of a driver's week, and differs by driver and week", () => {
    expect(billedWeekKey("d1", "2026-09-22")).toBe(billedWeekKey("d1", "2026-09-27"));
    expect(billedWeekKey("d1", "2026-09-22")).not.toBe(billedWeekKey("d2", "2026-09-22"));
    expect(billedWeekKey("d1", "2026-09-22")).not.toBe(billedWeekKey("d1", "2026-09-29"));
  });

  it("is null for an unreadable date", () => {
    expect(billedWeekKey("d1", "x")).toBeNull();
  });
});

describe("billedWeekDragBlock", () => {
  const base = {
    driverUuid: "d1",
    sourceDate: "2026-09-22",
    targetDate: "2026-09-30",
    sourceBilled: false,
    targetBilled: false,
  };

  it("lets a drag between weeks with no bill through", () => {
    expect(billedWeekDragBlock(base)).toBeNull();
  });

  it("refuses to drag a tracker of a billed week, wherever it is dropped", () => {
    expect(billedWeekDragBlock({ ...base, sourceBilled: true })).toBe("locked");
    expect(billedWeekDragBlock({ ...base, sourceBilled: true, targetDate: "2026-09-23" })).toBe(
      "locked",
    );
  });

  it("refuses a drop into another week of the driver that has a bill", () => {
    expect(billedWeekDragBlock({ ...base, targetBilled: true })).toBe("into_billed");
  });

  it("does not block a tracker with no driver, which belongs to no week", () => {
    expect(billedWeekDragBlock({ ...base, driverUuid: null, targetBilled: true })).toBeNull();
  });
});

describe("billNeedsUpdate", () => {
  it("stays until the bill is updated, whatever the week's status is changed to", () => {
    // Mark as Draft, Ready for Payment and a failed update all leave the bill as it was.
    for (const status of ["qbo_bill_created", "draft", "no_bill_ready_for_payment"]) {
      expect(billNeedsUpdate(status, true)).toBe(true);
    }
    expect(billNeedsUpdate("qbo_bill_error", true)).toBe(true);
    expect(billNeedsUpdate(null, true)).toBe(true);
  });

  it("is not shown without the flag, or while the bill is being written", () => {
    expect(billNeedsUpdate("qbo_bill_created", false)).toBe(false);
    expect(billNeedsUpdate("qbo_bill_created", undefined)).toBe(false);
    expect(billNeedsUpdate("qbo_bill_creating", true)).toBe(false);
  });
});
