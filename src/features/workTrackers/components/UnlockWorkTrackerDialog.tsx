"use client";

import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * Asks an administrator why a work tracker of a week with a QuickBooks bill is to be changed
 * (docs/specs/work-tracker-billed-week-lock.md §3.3). Unlock writes nothing: the reason is kept in
 * the window, and the Save is what opens the database for that one write.
 */
export function UnlockWorkTrackerDialog({
  open,
  onUnlock,
  onCancel,
}: {
  open: boolean;
  onUnlock: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (open) setReason("");
  }, [open]);
  const trimmed = reason.trim();

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      {/* Above the work tracker modal, like its own save confirmation (z-[2101]). */}
      <AlertDialogContent className="z-[2101]" overlayClassName="z-[2100]">
        <AlertDialogHeader>
          <AlertDialogTitle>Unlock this work tracker</AlertDialogTitle>
          <AlertDialogDescription>
            Its week already has a QuickBooks bill. Your change will be recorded with your reason
            and emailed to finance@bleacherrentals.com. The unlock lasts for one Save.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <label className="text-sm font-medium" htmlFor="unlock-work-tracker-reason">
          Reason
        </label>
        <textarea
          id="unlock-work-tracker-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          autoFocus
          placeholder="e.g. The pay on this trip was entered wrong"
          className="rounded-md border border-gray-300 px-2 py-1 text-sm"
          data-testid="unlock-work-tracker-reason"
        />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <button
            type="button"
            disabled={trimmed === ""}
            onClick={() => onUnlock(trimmed)}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md bg-darkBlue px-4 text-sm font-medium text-white transition hover:bg-lightBlue disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-darkBlue"
            data-testid="unlock-work-tracker-confirm"
          >
            Unlock
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
