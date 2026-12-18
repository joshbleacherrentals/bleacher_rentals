import { describe, expect, it } from "vitest";
import { filterAuditDriverRows, toggleOpenDriver, type AuditDriverRow } from "./auditDriverRows";

// docs/specs/accountant-audit-05-drivers-table.md §2.1, §4 (R6). The folding of the weeks into rows
// is tested in auditWeeks.test.ts (spec 06).

describe("filterAuditDriverRows (R6)", () => {
  const row = (id: string, first: string | null, last: string | null): AuditDriverRow => ({
    driverUuid: id,
    firstName: first,
    lastName: last,
    distanceMeters: 0,
    driveMinutes: 0,
    payCurrency: "USD",
    tripCount: 0,
    subtotalCents: 0,
    paidCents: 0,
    weeks: [],
  });
  const rows = [
    row("1", "Ann", "Lee"),
    row("2", "Bob", "Stone"),
    row("3", "Annabel", "Gray"),
    row("4", null, null),
  ];
  const ids = (s: string) => filterAuditDriverRows(rows, s).map((r) => r.driverUuid);

  it("keeps every row for empty text or spaces", () => {
    expect(ids("")).toEqual(["1", "2", "3", "4"]);
    expect(ids("   ")).toEqual(["1", "2", "3", "4"]);
  });
  it("matches the first name, the last name and the full name", () => {
    expect(ids("ann")).toEqual(["1", "3"]);
    expect(ids("stone")).toEqual(["2"]);
    expect(ids("ann lee")).toEqual(["1"]);
  });
  it("ignores case and surrounding spaces", () => {
    expect(ids("  BOB ")).toEqual(["2"]);
  });
  it("matches on a part of a name", () => {
    expect(ids("nab")).toEqual(["3"]);
  });
  it("shows nobody when nothing matches", () => {
    expect(ids("zzz")).toEqual([]);
  });
});

describe("toggleOpenDriver (spec 06 D7)", () => {
  it("opens a closed driver", () => {
    expect([...toggleOpenDriver(new Set(), "a")]).toEqual(["a"]);
  });
  it("closes an open driver", () => {
    expect([...toggleOpenDriver(new Set(["a"]), "a")]).toEqual([]);
  });
  it("lets any number of drivers be open at once", () => {
    const open = toggleOpenDriver(toggleOpenDriver(new Set(), "a"), "b");
    expect([...open].sort()).toEqual(["a", "b"]);
    expect([...toggleOpenDriver(open, "a")]).toEqual(["b"]);
  });
  it("does not change the set it is given", () => {
    const open = new Set(["a"]);
    toggleOpenDriver(open, "b");
    expect([...open]).toEqual(["a"]);
  });
});
