import { describe, it, expect } from "vitest";

import {
  buildRemoveFixedMarkUpdate,
  canCreateRepairForReport,
  buildResolveWithoutMaintenanceUpdate,
  canResolveWithoutMaintenance,
  describeFixedMark,
} from "./fixedMark";

/**
 * "Fixed by driver" — the manager's half.
 *
 * Spec: br_driver/docs/specs/driver-fixed-damage-reports.md
 *
 * A driver marking a report fixed is a claim, not a closure. What this module
 * decides is when that claim earns the one-click close — the shortcut that
 * skips creating a maintenance event, and the only thing that finally drops the
 * report off every driver's phone.
 */

describe("when the one-click resolve is offered", () => {
  it("is offered on an open report a driver says is fixed", () => {
    expect(canResolveWithoutMaintenance({ fixed_by_driver: true, resolved_at: null }, false)).toBe(
      true,
    );
  });

  it("is not offered on a report nobody has marked to someone who is not a manager", () => {
    // Without a driver vouching for it and without a manager's say-so, closing
    // a report with no repair behind it would lose the damage silently.
    expect(canResolveWithoutMaintenance({ fixed_by_driver: false, resolved_at: null }, false)).toBe(
      false,
    );
  });

  it("is offered to a manager on an open report nobody has marked", () => {
    // A manager (administrator or maintainer) may close a report without a repair.
    expect(canResolveWithoutMaintenance({ fixed_by_driver: false, resolved_at: null }, true)).toBe(
      true,
    );
  });

  it("is offered to a manager when the flag is missing", () => {
    expect(canResolveWithoutMaintenance({ fixed_by_driver: null, resolved_at: null }, true)).toBe(
      true,
    );
  });

  it("is not offered on an already-resolved report, even to a manager", () => {
    const resolved = { fixed_by_driver: true, resolved_at: "2026-09-01T00:00:00.000Z" };

    expect(canResolveWithoutMaintenance(resolved, false)).toBe(false);
    expect(canResolveWithoutMaintenance(resolved, true)).toBe(false);
  });

  it("treats a missing flag as unmarked", () => {
    expect(canResolveWithoutMaintenance({ fixed_by_driver: null, resolved_at: null }, false)).toBe(
      false,
    );
  });
});

describe("the resolve itself", () => {
  it("sets resolved_at and nothing else", () => {
    const update = buildResolveWithoutMaintenanceUpdate("2026-09-09T10:00:00.000Z");

    // No maintenance_event_uuid: there was no repair event, and inventing one
    // would put a phantom job in the maintenance history.
    expect(update).toEqual({ resolved_at: "2026-09-09T10:00:00.000Z" });
  });
});

describe("removing the mark", () => {
  it("clears all three columns together", () => {
    // Postgres rejects any other combination (CHECK constraint), so a partial
    // clear here would surface as a failed save, not a wrong row.
    expect(buildRemoveFixedMarkUpdate()).toEqual({
      fixed_by_driver: false,
      fixed_at: null,
      fixed_by_user_uuid: null,
    });
  });
});

describe("what the panel says", () => {
  it("names the driver and the date", () => {
    expect(
      describeFixedMark({
        fixed_at: "2026-09-09T10:00:00.000Z",
        first_name: "Sam",
        last_name: "Rivera",
      }),
    ).toContain("Sam Rivera");
  });

  it("still reads as a sentence when the name is missing", () => {
    const text = describeFixedMark({
      fixed_at: "2026-09-09T10:00:00.000Z",
      first_name: null,
      last_name: null,
    });

    expect(text).toContain("Fixed by a driver");
    expect(text).not.toContain("null");
  });
});

/**
 * docs/specs/repairs-11-dashboard.md §2.5 and §7 (D217, D235): "Create Maintenance to Resolve" opens
 * the New repair window. It is drawn for an administrator and a maintainer, for a report that is not
 * resolved and not yet linked to a repair.
 */
describe("when Create Maintenance to Resolve is offered", () => {
  const open = { resolved_at: null, maintenance_event_uuid: null };

  it("is offered to a manager on a report that is open and not linked", () => {
    expect(canCreateRepairForReport(open, true)).toBe(true);
  });

  it("is not offered to anyone who is not a manager", () => {
    expect(canCreateRepairForReport(open, false)).toBe(false);
  });

  it("is not offered on a resolved report", () => {
    expect(
      canCreateRepairForReport(
        { resolved_at: "2026-11-01T10:00:00Z", maintenance_event_uuid: null },
        true,
      ),
    ).toBe(false);
  });

  it("is not offered on a report that is already linked to a repair, even an open one (D235)", () => {
    expect(
      canCreateRepairForReport({ resolved_at: null, maintenance_event_uuid: "m-1" }, true),
    ).toBe(false);
  });
});
