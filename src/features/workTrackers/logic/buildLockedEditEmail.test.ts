import { describe, expect, it } from "vitest";
import {
  buildLockedEditEmail,
  type LockedChange,
  type LockedEditEmailInput,
} from "./buildLockedEditEmail";

const base: LockedEditEmailInput = {
  editor: { name: "Ada Admin", email: "ada@bleacherrentals.com" },
  editedAtIso: "2026-12-21T15:05:00.000Z",
  driverName: "Dan Driver",
  weekStart: "2026-09-21",
  reason: "The pay was entered wrong",
  billChanged: true,
  changes: [],
  names: {
    drivers: { d1: "Dan Driver", d2: "Eve Other" },
    types: { ty1: "Trip", ty2: "Site Visit" },
    bleachers: { b1: "#101", b2: "#202" },
  },
};

const update = (fields: Record<string, { from: unknown; to: unknown }>): LockedChange => ({
  table: "WorkTrackers",
  op: "update",
  fields,
});

describe("buildLockedEditEmail", () => {
  it("names who, when (Toronto time), the driver, the week and the reason in the subject and body", () => {
    const { subject, text } = buildLockedEditEmail(base);
    expect(subject).toBe("Work tracker changed after billing: Dan Driver, week of 2026-09-21");
    expect(text).toContain("Ada Admin (ada@bleacherrentals.com)");
    expect(text).toContain("Dec 21, 2026, 10:05 AM");
    expect(text).toContain("America/Toronto");
    expect(text).toContain("Driver: Dan Driver");
    expect(text).toContain("Week: 2026-09-21 to 2026-09-27");
    expect(text).toContain("Reason: The pay was entered wrong");
  });

  it("shows each changed field as was → now, in words", () => {
    const { text } = buildLockedEditEmail({
      ...base,
      changes: [
        update({
          pay_cents: { from: 10000, to: 12050 },
          driver_uuid: { from: "d1", to: "d2" },
          work_tracker_type_uuid: { from: "ty1", to: "ty2" },
          bleacher_uuid: { from: "b1", to: "b2" },
          pickup_address: { from: "1 Main St, Toronto, ON", to: "2 Side St, Ottawa, ON" },
          date: { from: "2026-09-22", to: "2026-09-29" },
          notes: { from: null, to: "late fee" },
        }),
      ],
    });
    expect(text).toContain("- Pay: 100.00 → 120.50");
    expect(text).toContain("- Driver: Dan Driver → Eve Other");
    expect(text).toContain("- Type: Trip → Site Visit");
    expect(text).toContain("- Bleacher: #101 → #202");
    expect(text).toContain("- Pickup address: 1 Main St, Toronto, ON → 2 Side St, Ottawa, ON");
    expect(text).toContain("- Date: 2026-09-22 → 2026-09-29");
    expect(text).toContain("- Notes: (empty) → late fee");
  });

  it("falls back to the raw value when a name could not be looked up", () => {
    const { text } = buildLockedEditEmail({
      ...base,
      changes: [update({ driver_uuid: { from: "d1", to: "unknown-uuid" } })],
    });
    expect(text).toContain("- Driver: Dan Driver → unknown-uuid");
  });

  it("lists the line items removed and added, which is how a Save rewrites them", () => {
    const { text } = buildLockedEditEmail({
      ...base,
      changes: [
        {
          table: "WorkTrackerLineItems",
          op: "delete",
          row: { type: "hauling", qty_decimal: 1, unit_amt_cents: 10000, description: "old haul" },
        },
        {
          table: "WorkTrackerLineItems",
          op: "insert",
          row: { type: "hauling", qty_decimal: 1, unit_amt_cents: 12000, description: "new haul" },
        },
        {
          table: "WorkTrackerLineItems",
          op: "insert",
          row: { type: "setup", qty_decimal: 2, unit_amt_cents: 2500, description: null },
        },
      ],
    });
    expect(text).toContain("Line items before:");
    expect(text).toContain("- hauling: 1 × 100.00 (old haul)");
    expect(text).toContain("Line items after:");
    expect(text).toContain("- hauling: 1 × 120.00 (new haul)");
    expect(text).toContain("- setup: 2 × 25.00");
  });

  it("counts an updated line item as before and after", () => {
    const { text } = buildLockedEditEmail({
      ...base,
      changes: [
        {
          table: "WorkTrackerLineItems",
          op: "update",
          row: { type: "hauling", qty_decimal: 1, unit_amt_cents: 11000, description: null },
          was: { type: "hauling", qty_decimal: 1, unit_amt_cents: 10000, description: null },
        },
      ],
    });
    expect(text).toMatch(/Line items before:\n- hauling: 1 × 100.00/);
    expect(text).toMatch(/Line items after:\n- hauling: 1 × 110.00/);
  });

  it("says a deleted tracker was deleted, and what it was", () => {
    const { text } = buildLockedEditEmail({
      ...base,
      changes: [
        {
          table: "WorkTrackers",
          op: "delete",
          row: {
            date: "2026-09-22",
            driver_uuid: "d1",
            pay_cents: 10000,
            work_tracker_type_uuid: "ty1",
            status: "draft",
            bleacher_uuid: "b1",
          },
        },
      ],
    });
    expect(text).toContain("The work tracker was deleted.");
    expect(text).toContain("Date: 2026-09-22");
    expect(text).toContain("Pay: 100.00");
    expect(text).toContain("Bleacher: #101");
  });

  it("says an address that was added or removed is (empty) on that side", () => {
    const { text } = buildLockedEditEmail({
      ...base,
      changes: [
        update({
          pickup_address: { from: "", to: "2 Side St, Ottawa, ON" },
          dropoff_address: { from: "1 Main St, Toronto, ON", to: "" },
        }),
      ],
    });
    expect(text).toContain("- Pickup address: (empty) → 2 Side St, Ottawa, ON");
    expect(text).toContain("- Drop-off address: 1 Main St, Toronto, ON → (empty)");
  });

  it("says when no change to the tracker was recorded", () => {
    const { text } = buildLockedEditEmail({ ...base, billChanged: false, changes: [] });
    expect(text).toContain("No change to the work tracker was recorded.");
    expect(text).not.toContain("not recorded.");
  });

  it("closes with Bill needs update when the change touches the bill, and with its opposite when not", () => {
    expect(buildLockedEditEmail({ ...base, billChanged: true }).text).toContain(
      'The week is marked "Bill needs update".',
    );
    expect(buildLockedEditEmail({ ...base, billChanged: false }).text).toContain(
      "This change does not alter the bill.",
    );
  });

  it("copes with a missing driver name", () => {
    const { subject, text } = buildLockedEditEmail({ ...base, driverName: null });
    expect(subject).toBe("Work tracker changed after billing: unknown driver, week of 2026-09-21");
    expect(text).toContain("Driver: unknown driver");
  });
});
