"use client";

import { Lock, LockOpen } from "lucide-react";
import type { WorkTrackerLockState } from "../logic/workTrackerBilledWeek";

/**
 * Shown on a work tracker whose week has a QuickBooks bill
 * (docs/specs/work-tracker-billed-week-lock.md §3.3). `locked`: read-only for this person.
 * `unlockable`: read-only, and an administrator can unlock it. `open`: the administrator has
 * unlocked it for one Save, and the reason is shown.
 */
export function WorkTrackerLockBanner({
  state,
  reason,
  onUnlockClick,
}: {
  state: WorkTrackerLockState;
  reason: string | null;
  onUnlockClick: () => void;
}) {
  if (state === "open") {
    return (
      <div
        className="mb-2 flex items-start gap-2 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        data-testid="work-tracker-unlocked-banner"
      >
        <LockOpen className="mt-0.5 h-4 w-4 shrink-0" />
        <span>Unlocked by you for one Save. Reason: {reason}</span>
      </div>
    );
  }

  return (
    <div
      className="mb-2 flex items-center gap-2 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-sm text-yellow-800"
      data-testid="work-tracker-locked-banner"
    >
      <Lock className="h-4 w-4 shrink-0" />
      <span className="flex-1">
        This week has a QuickBooks bill, so this work tracker is locked.
      </span>
      {state === "unlockable" && (
        <button
          type="button"
          onClick={onUnlockClick}
          className="shrink-0 cursor-pointer rounded border border-yellow-400 bg-white px-2 py-1 text-xs font-medium hover:bg-yellow-100"
          data-testid="work-tracker-unlock-button"
        >
          Unlock to edit
        </button>
      )}
    </div>
  );
}
