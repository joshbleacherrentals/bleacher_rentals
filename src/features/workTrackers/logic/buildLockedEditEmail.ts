import { DateTime } from "luxon";

/**
 * The email to finance about a change an administrator made to a work tracker of a week that has a
 * QuickBooks bill (docs/specs/work-tracker-billed-week-lock.md §3.4): who changed what (was → now)
 * and why. Pure: the route reads the names and passes them in.
 */

export type LockedChange =
  | {
      table: "WorkTrackers";
      op: "update";
      fields: Record<string, { from: unknown; to: unknown }>;
    }
  | { table: "WorkTrackers"; op: "delete"; row: Record<string, unknown> }
  | {
      table: "WorkTrackerLineItems";
      op: "insert" | "update" | "delete";
      row: LineItemRow;
      was?: LineItemRow;
    };

type LineItemRow = {
  type: string | null;
  qty_decimal: number | null;
  unit_amt_cents: number | null;
  description: string | null;
};

export type LockedEditEmailInput = {
  editor: { name: string; email: string };
  editedAtIso: string;
  driverName: string | null;
  /** The Monday of the billed week. */
  weekStart: string;
  reason: string;
  /** WorkTrackerLockedEdits.bill_changed: the change touches what the bill holds. */
  billChanged: boolean;
  changes: LockedChange[];
  /** Names for the ids that appear in the changes; an id with no name is printed as it is. */
  names: {
    drivers: Record<string, string>;
    types: Record<string, string>;
    bleachers: Record<string, string>;
  };
};

const ZONE = "America/Toronto";

const money = (cents: unknown) =>
  typeof cents === "number" ? (cents / 100).toFixed(2) : String(cents);

const FIELD_LABELS: Record<string, string> = {
  pay_cents: "Pay",
  driver_uuid: "Driver",
  work_tracker_type_uuid: "Type",
  bleacher_uuid: "Bleacher",
  actual_bleacher_uuid: "Bleacher taken",
  // The database records an address as its line of text, never as an id.
  pickup_address: "Pickup address",
  dropoff_address: "Drop-off address",
  date: "Date",
  status: "Status",
};

function label(column: string): string {
  if (FIELD_LABELS[column]) return FIELD_LABELS[column];
  const words = column.replace(/_uuid$/, "").replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function show(column: string, value: unknown, names: LockedEditEmailInput["names"]): string {
  if (value === null || value === undefined || value === "") return "(empty)";
  const lookup = (map: Record<string, string>) =>
    typeof value === "string" ? (map[value] ?? value) : String(value);
  switch (column) {
    case "pay_cents":
      return money(value);
    case "driver_uuid":
      return lookup(names.drivers);
    case "work_tracker_type_uuid":
      return lookup(names.types);
    case "bleacher_uuid":
    case "actual_bleacher_uuid":
      return lookup(names.bleachers);
    default:
      return typeof value === "object" ? JSON.stringify(value) : String(value);
  }
}

function lineText(row: LineItemRow): string {
  const qty = row.qty_decimal ?? 0;
  const base = `- ${row.type ?? "line"}: ${qty} × ${money(row.unit_amt_cents ?? 0)}`;
  return row.description ? `${base} (${row.description})` : base;
}

function weekEnd(weekStart: string): string {
  return DateTime.fromISO(weekStart).plus({ days: 6 }).toISODate() ?? weekStart;
}

export function buildLockedEditEmail(input: LockedEditEmailInput): {
  subject: string;
  text: string;
} {
  const driver = input.driverName ?? "unknown driver";
  const subject = `Work tracker changed after billing: ${driver}, week of ${input.weekStart}`;

  const when = DateTime.fromISO(input.editedAtIso, { zone: "utc" })
    .setZone(ZONE)
    .toFormat("LLL d, yyyy, h:mm a");

  const lines: string[] = [
    `${input.editor.name} (${input.editor.email}) changed a work tracker after its week was billed in QuickBooks.`,
    "",
    `When: ${when} (${ZONE})`,
    `Driver: ${driver}`,
    `Week: ${input.weekStart} to ${weekEnd(input.weekStart)}`,
    `Reason: ${input.reason}`,
    "",
  ];

  const fieldLines: string[] = [];
  const deleted: Record<string, unknown>[] = [];
  const before: string[] = [];
  const after: string[] = [];

  for (const change of input.changes) {
    if (change.table === "WorkTrackers" && change.op === "update") {
      for (const [column, { from, to }] of Object.entries(change.fields)) {
        fieldLines.push(
          `- ${label(column)}: ${show(column, from, input.names)} → ${show(column, to, input.names)}`,
        );
      }
    } else if (change.table === "WorkTrackers" && change.op === "delete") {
      deleted.push(change.row);
    } else if (change.table === "WorkTrackerLineItems") {
      if (change.op === "delete") before.push(lineText(change.row));
      else if (change.op === "insert") after.push(lineText(change.row));
      else {
        if (change.was) before.push(lineText(change.was));
        after.push(lineText(change.row));
      }
    }
  }

  if (deleted.length > 0) {
    lines.push("The work tracker was deleted.");
    for (const row of deleted) {
      for (const column of [
        "date",
        "pay_cents",
        "work_tracker_type_uuid",
        "bleacher_uuid",
        "status",
      ]) {
        lines.push(`${label(column)}: ${show(column, row[column], input.names)}`);
      }
    }
    lines.push("");
  }

  if (fieldLines.length > 0) {
    lines.push("What changed:", ...fieldLines, "");
  } else if (deleted.length === 0 && before.length === 0 && after.length === 0) {
    lines.push("No change to the work tracker was recorded.", "");
  }

  if (before.length > 0) lines.push("Line items before:", ...before, "");
  if (after.length > 0) lines.push("Line items after:", ...after, "");

  lines.push(
    input.billChanged
      ? 'The week is marked "Bill needs update". Press Update Bill on the driver\'s week to bring the bill in line.'
      : "This change does not alter the bill.",
  );

  return { subject, text: lines.join("\n") };
}
