import { DateTime } from "luxon";

/**
 * A driver's week that has a QuickBooks bill locks its work trackers
 * (docs/specs/work-tracker-billed-week-lock.md). The database is the gate
 * (guard_work_tracker_billed_week); this is the same rule for the screens, which only show it.
 */

/** The Monday of the week of an ISO date, or null when there is no readable date. */
export function mondayOf(date: string | null | undefined): string | null {
  if (!date) return null;
  const parsed = DateTime.fromISO(date);
  if (!parsed.isValid) return null;
  // Luxon weeks start on Monday.
  return parsed.startOf("week").toISODate();
}

/**
 * Whether a week's group has a bill. The key is the bill id, never the group's status: after a
 * failed Update Bill the status is qbo_bill_error but the bill exists in QuickBooks (spec D2).
 */
export function hasQuickBooksBill(qboBillId: string | null | undefined): boolean {
  return !!qboBillId && qboBillId.trim() !== "";
}

/**
 * Whether a week shows "Bill needs update": an administrator changed a locked work tracker in a way
 * that touches what the bill holds, and Update Bill has not run since. The database sets the flag
 * only on a week with a bill, so the week's status does not matter; while the bill is being written
 * the button says so instead.
 */
export function billNeedsUpdate(
  status: string | null | undefined,
  flag: boolean | null | undefined,
) {
  return !!flag && status !== "qbo_bill_creating";
}

export type WorkTrackerLockState = "open" | "locked" | "unlockable";

/**
 * `open`: the tracker can be edited (no bill, or an administrator has unlocked it for this Save).
 * `locked`: read-only for this person. `unlockable`: read-only, but an administrator can unlock it.
 * Unlocking is the administrator's alone (spec D1).
 */
export function workTrackerLockState(input: {
  billed: boolean;
  isAdmin: boolean;
  unlocked: boolean;
}): WorkTrackerLockState {
  if (!input.billed) return "open";
  if (!input.isAdmin) return "locked";
  return input.unlocked ? "open" : "unlockable";
}

type WeekKey = { driverUuid: string | null; date: string | null };

/**
 * Whether a Save would add the tracker to a billed week or move it into one (spec D9): refused
 * to everyone, an unlocked administrator included. Another day of the tracker's own billed week
 * is not a move. Nothing is refused while the driver or the date is still empty.
 */
export function movesIntoBilledWeek(input: {
  stored: WeekKey | null;
  next: WeekKey;
  nextBilled: boolean;
}): boolean {
  if (!input.nextBilled) return false;
  if (!input.next.driverUuid || !input.next.date) return false;
  const { stored, next } = input;
  if (!stored) return true;
  const sameWeek =
    stored.driverUuid === next.driverUuid && mondayOf(stored.date) === mondayOf(next.date);
  return !sameWeek;
}

/** The key of one driver's week in a set of billed weeks: the driver and the Monday of the date. */
export function billedWeekKey(driverUuid: string, date: string): string | null {
  const monday = mondayOf(date);
  return monday ? `${driverUuid}|${monday}` : null;
}

export type BilledWeekDragBlock = "locked" | "into_billed";

export const BILLED_WEEK_DRAG_MESSAGES: Record<BilledWeekDragBlock, string> = {
  locked: "This work tracker is locked: its week has a QuickBooks bill.",
  into_billed:
    "This driver's week already has a QuickBooks bill, so a work tracker cannot be moved into it.",
};

/**
 * Why a drag on the Dashboard is refused, or null when it is not. A tracker of a billed week cannot
 * be dragged, an administrator's included, because a drag carries no reason (spec D9); a drop on a
 * day that falls in another billed week of the same driver is refused too.
 */
export function billedWeekDragBlock(input: {
  driverUuid: string | null;
  sourceDate: string | null;
  targetDate: string | null;
  sourceBilled: boolean;
  targetBilled: boolean;
}): BilledWeekDragBlock | null {
  if (input.sourceBilled) return "locked";
  if (!input.driverUuid || !input.targetDate) return null;
  const sameWeek = mondayOf(input.sourceDate) === mondayOf(input.targetDate);
  if (input.targetBilled && !sameWeek) return "into_billed";
  return null;
}

/** Shown when a work tracker changed while its week's bill was being made or updated (spec D20). */
export const BILL_BEHIND_MESSAGE =
  "A work tracker changed while the bill was being saved. Press Update Bill.";
