import type { EventLogRow } from "../db/eventLogInsert";
import { formatDate } from "./formatDate";
import { installmentDueLabel } from "./formatInstallmentDue";
import type { ExistingInstallment, ScheduleDiff } from "./scheduleDiff";

/**
 * The Log rows (`EventChangeLog`) of a change to the payment schedule, built from what a save
 * decided to write (docs/specs/payment-schedule-admin-accountant-edit.md §3.5). Pure: the callers
 * decide how the rows travel, with the schedule in one write.
 *
 * One row per fact that changed, in two families:
 *   - the date of the first installment ("Updated: First Installment Date"), from the first-date
 *     button, the Billing schedule window and the edit page;
 *   - the rest of the schedule, from the Billing window only: Installment Added, Removed, Changed.
 * A change of only the first row's date is the first kind and nothing else; a change of its
 * percentage is the second kind; both changes make both rows.
 */

export const PAYMENT_SCHEDULE_FIELD = "payment_schedule";
export const FIRST_INSTALLMENT_DATE_FIELD = "first_installment_date";

/** "50%", "33.33%": whole percentages without decimals, up to two decimals otherwise. */
export function formatPercentBps(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`;
}

/** "Due Aug 31, 2026 · 50%", or "Due on signing · 50%" when the installment has no date. */
export function describeInstallmentForLog(i: { dueDate: string; percentageBps: number }): string {
  return `${installmentDueLabel(i.dueDate || null)} · ${formatPercentBps(i.percentageBps)}`;
}

type Input = {
  eventId: string;
  changedByUserUuid: string | null;
  existing: readonly ExistingInstallment[];
  diff: ScheduleDiff;
  /** Whether the caller may move the first date; the same flag the diff was made with. */
  firstDateEditable: boolean;
};

/** The row of a first-date change: the old day (or "On signing") and the new day. */
export function buildFirstDateRow(p: {
  eventId: string;
  changedByUserUuid: string | null;
  from: string | null;
  to: string;
}): EventLogRow {
  return {
    eventId: p.eventId,
    changedByUserUuid: p.changedByUserUuid,
    fieldName: FIRST_INSTALLMENT_DATE_FIELD,
    prevValue: p.from ? formatDate(p.from) : "On signing",
    nextValue: formatDate(p.to),
    actionType: "update",
  };
}

/** True when the diff moved the date of a marked row to a new, non-empty date. */
function movedFirstDate(
  before: ExistingInstallment,
  row: { dueDate: string; dueOnSigning?: boolean },
  firstDateEditable: boolean,
): boolean {
  return (
    firstDateEditable &&
    before.dueOnSigning &&
    !!row.dueOnSigning &&
    !!row.dueDate &&
    before.dueDate !== row.dueDate
  );
}

/** The first-date rows of a save: one for each marked row whose date was moved. */
export function buildFirstDateRows(p: Input): EventLogRow[] {
  const byId = new Map(p.existing.map((row) => [row.id, row]));
  const rows: EventLogRow[] = [];
  for (const row of p.diff.toUpdate) {
    const before = byId.get(row.id);
    if (!before || !movedFirstDate(before, row, p.firstDateEditable)) continue;
    rows.push(
      buildFirstDateRow({
        eventId: p.eventId,
        changedByUserUuid: p.changedByUserUuid,
        from: before.dueDate || null,
        to: row.dueDate,
      }),
    );
  }
  return rows;
}

/** The rows for the rest of the schedule: changed, then added, then removed installments. */
export function buildScheduleRows(p: Input): EventLogRow[] {
  const byId = new Map(p.existing.map((row) => [row.id, row]));
  const base = {
    eventId: p.eventId,
    changedByUserUuid: p.changedByUserUuid,
    fieldName: PAYMENT_SCHEDULE_FIELD,
  };
  const rows: EventLogRow[] = [];

  for (const row of p.diff.toUpdate) {
    const before = byId.get(row.id);
    if (!before) continue;
    const bothMarked = before.dueOnSigning && !!row.dueOnSigning;
    const dateAfter = movedFirstDate(before, row, p.firstDateEditable)
      ? row.dueDate
      : before.dueDate;
    const prevText = describeInstallmentForLog(before);
    const nextText = describeInstallmentForLog({
      dueDate: bothMarked ? dateAfter : row.dueDate,
      percentageBps: row.percentageBps,
    });
    // A marked row's date is its own kind of row, so only its percentage counts here; the text of
    // any other row changing is the change (a currency-only change leaves the text as it was).
    const changed = bothMarked ? before.percentageBps !== row.percentageBps : prevText !== nextText;
    if (!changed) continue;
    rows.push({ ...base, prevValue: prevText, nextValue: nextText, actionType: "schedule_change" });
  }

  for (const row of p.diff.toInsert) {
    rows.push({
      ...base,
      prevValue: null,
      nextValue: describeInstallmentForLog(row),
      actionType: "schedule_add",
    });
  }

  for (const id of p.diff.toDelete) {
    const before = byId.get(id);
    if (!before) continue;
    rows.push({
      ...base,
      prevValue: describeInstallmentForLog(before),
      nextValue: null,
      actionType: "schedule_remove",
    });
  }

  return rows;
}
