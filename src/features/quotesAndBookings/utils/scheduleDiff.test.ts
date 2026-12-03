import { describe, it, expect } from "vitest";
import { diffSchedule, describeBlockedRemovals } from "./scheduleDiff";
import type { PaymentInstallment } from "../types/quoteTypes";

const inst = (
  id: string,
  dueDate: string,
  percentageBps: number,
  dueOnSigning = false,
): PaymentInstallment => ({
  id,
  dueDate,
  percentageBps,
  dueOnSigning,
});

const existing = (
  id: string,
  dueDate: string,
  percentageBps: number,
  currency = "USD",
  dueOnSigning = false,
) => ({
  id,
  dueDate,
  percentageBps,
  currency,
  dueOnSigning,
});

const paid = (installmentId: string, amountCents: number, status = "succeeded") => ({
  installmentId,
  amountCents,
  status,
});

describe("diffSchedule: the installment that is due on signing", () => {
  const marked = (dueDate: string, bps = 5000) => existing("a", dueDate, bps, "USD", true);

  it("leaves an unchanged marked row alone", () => {
    const diff = diffSchedule([marked("2026-11-26")], [inst("a", "2026-11-26", 5000, true)], "USD");
    expect(diff).toEqual({ toInsert: [], toUpdate: [], toDelete: [] });
  });

  it("never counts the date of a marked row as a change: only the database writes it", () => {
    // A stale editor holds an empty date; the database already wrote the day.
    expect(diffSchedule([marked("2026-11-26")], [inst("a", "", 5000, true)], "USD")).toEqual({
      toInsert: [],
      toUpdate: [],
      toDelete: [],
    });
    expect(
      diffSchedule([marked("")], [inst("a", "2026-11-26", 5000, true)], "USD").toUpdate,
    ).toEqual([]);
  });

  it("updates a marked row whose percentage changed", () => {
    const next = [inst("a", "2026-11-26", 6000, true)];
    expect(diffSchedule([marked("2026-11-26")], next, "USD").toUpdate).toEqual(next);
  });

  it("updates a row whose mark changed, in either direction", () => {
    const set = [inst("a", "", 5000, true)];
    expect(diffSchedule([existing("a", "2026-10-01", 5000)], set, "USD").toUpdate).toEqual(set);
    const cleared = [inst("a", "2026-10-01", 5000, false)];
    expect(diffSchedule([marked("")], cleared, "USD").toUpdate).toEqual(cleared);
  });

  it("inserts a new marked row", () => {
    const next = [inst("a", "", 10000, true)];
    expect(diffSchedule([], next, "USD").toInsert).toEqual(next);
  });
});

// docs/specs/payment-schedule-admin-accountant-edit.md §3.3: an admin or an accountant may move the
// date of the marked row; the caller says so with `firstDateEditable`.
describe("diffSchedule: firstDateEditable", () => {
  const marked = (dueDate: string, bps = 5000) => existing("a", dueDate, bps, "USD", true);
  const editable = { firstDateEditable: true };

  it("counts a changed, non-empty date of the marked row as an update", () => {
    const next = [inst("a", "2026-12-15", 5000, true)];
    expect(diffSchedule([marked("2026-11-26")], next, "USD", editable).toUpdate).toEqual(next);
  });

  it("counts the first date of a marked row that had none (a quote never booked)", () => {
    const next = [inst("a", "2026-12-15", 5000, true)];
    expect(diffSchedule([marked("")], next, "USD", editable).toUpdate).toEqual(next);
  });

  it("never counts an empty date as a change: clearing the field writes nothing", () => {
    expect(
      diffSchedule([marked("2026-11-26")], [inst("a", "", 5000, true)], "USD", editable),
    ).toEqual({ toInsert: [], toUpdate: [], toDelete: [] });
  });

  it("leaves an unchanged date alone", () => {
    expect(
      diffSchedule([marked("2026-11-26")], [inst("a", "2026-11-26", 5000, true)], "USD", editable),
    ).toEqual({ toInsert: [], toUpdate: [], toDelete: [] });
  });

  it("without the option a changed date of the marked row is still no change", () => {
    const next = [inst("a", "2026-12-15", 5000, true)];
    expect(diffSchedule([marked("2026-11-26")], next, "USD").toUpdate).toEqual([]);
    expect(
      diffSchedule([marked("2026-11-26")], next, "USD", { firstDateEditable: false }).toUpdate,
    ).toEqual([]);
  });

  it("does not change what the option means for the other rows", () => {
    const before = [existing("b", "2026-12-01", 5000)];
    const next = [inst("b", "2026-12-09", 5000)];
    expect(diffSchedule(before, next, "USD", editable).toUpdate).toEqual(next);
    expect(diffSchedule(before, next, "USD").toUpdate).toEqual(next);
  });
});

describe("diffSchedule", () => {
  it("inserts everything for a brand-new schedule", () => {
    const next = [inst("a", "2026-08-31", 100000)];
    expect(diffSchedule([], next, "USD")).toEqual({ toInsert: next, toUpdate: [], toDelete: [] });
  });

  it("updates a row whose date or percentage changed, without deleting it", () => {
    // The whole point: editing a date must not delete and re-insert the row,
    // which would break the payments pointing at it.
    const next = [inst("a", "2026-09-15", 120000)];
    const diff = diffSchedule([existing("a", "2026-08-31", 100000)], next, "USD");

    expect(diff.toDelete).toEqual([]);
    expect(diff.toInsert).toEqual([]);
    expect(diff.toUpdate).toEqual(next);
  });

  it("leaves an untouched row alone entirely", () => {
    const diff = diffSchedule(
      [existing("a", "2026-08-31", 100000)],
      [inst("a", "2026-08-31", 100000)],
      "USD",
    );

    expect(diff).toEqual({ toInsert: [], toUpdate: [], toDelete: [] });
  });

  it("separates additions, edits and removals in one pass", () => {
    const diff = diffSchedule(
      [existing("a", "2026-08-31", 100000), existing("b", "2026-09-16", 100000)],
      [inst("a", "2026-08-31", 100000), inst("c", "2026-10-01", 50000)],
      "USD",
    );

    expect(diff.toInsert.map((i) => i.id)).toEqual(["c"]);
    expect(diff.toUpdate).toEqual([]);
    expect(diff.toDelete).toEqual(["b"]);
  });

  it("rewrites rows when the quote currency changes, even if nothing else did", () => {
    const next = [inst("a", "2026-08-31", 100000)];
    const diff = diffSchedule([existing("a", "2026-08-31", 100000, "USD")], next, "CAD");

    expect(diff.toUpdate).toEqual(next);
    expect(diff.toDelete).toEqual([]);
  });

  it("deletes every row when the schedule is cleared", () => {
    const diff = diffSchedule([existing("a", "2026-08-31", 100000)], [], "USD");
    expect(diff.toDelete).toEqual(["a"]);
  });
});

describe("describeBlockedRemovals", () => {
  const rows = [existing("a", "2026-08-31", 100000), existing("b", "2026-09-16", 100000)];

  it("allows removing an installment nothing was paid against", () => {
    expect(describeBlockedRemovals(["b"], rows, [paid("a", 50000)], "USD")).toBeNull();
  });

  it("refuses to remove an installment that has money against it", () => {
    const message = describeBlockedRemovals(["a"], rows, [paid("a", 100000)], "USD");

    expect(message).toContain("Aug 31, 2026");
    expect(message).toContain("$1,000.00");
    expect(message).toMatch(/cannot be removed/i);
  });

  it("sums several payments made against the same installment", () => {
    const message = describeBlockedRemovals(
      ["a"],
      rows,
      [paid("a", 40000), paid("a", 60000)],
      "USD",
    );

    expect(message).toContain("$1,000.00");
  });

  it("ignores payments that never succeeded", () => {
    expect(describeBlockedRemovals(["a"], rows, [paid("a", 100000, "failed")], "USD")).toBeNull();
  });

  it("names every blocked installment, not just the first", () => {
    const message = describeBlockedRemovals(
      ["a", "b"],
      rows,
      [paid("a", 100000), paid("b", 25000)],
      "USD",
    );

    expect(message).toContain("Aug 31, 2026");
    expect(message).toContain("Sep 16, 2026");
    expect(message).toContain("$250.00");
  });

  it("says nothing when nothing is being removed", () => {
    expect(describeBlockedRemovals([], rows, [paid("a", 100000)], "USD")).toBeNull();
  });
});
