"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { DateTime } from "luxon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { TaskMonthGrid } from "@/features/accountantCollections/components/TaskDatePicker";
import { useTimezoneStore } from "@/lib/useTimezoneStore";
import { changeFirstInstallmentDate } from "../../db/changeFirstInstallmentDate";

/**
 * Saves the day picked in the calendar. Shows only an error toast, when it fails; a pick of the day
 * the row already has writes nothing and is not an error. Returns whether the popover may close.
 */
export async function saveFirstInstallmentDay(params: {
  eventId: string;
  installmentId: string;
  from: string | null;
  day: string;
  userId: string | null;
}): Promise<boolean> {
  try {
    await changeFirstInstallmentDate({
      eventId: params.eventId,
      installmentId: params.installmentId,
      from: params.from,
      day: params.day,
      changedByUserUuid: params.userId,
    });
    return true;
  } catch (error) {
    createErrorToastNoThrow([
      (error as Error).message || "Could not change the date of the first installment.",
    ]);
    return false;
  }
}

/**
 * The pencil beside the first installment's date on the Billing tab. It opens a month calendar; a
 * click on a day saves it at once and closes the popover, to any date, at any time, even before the
 * quote is booked. The page draws it only for whoever may change that date: an admin or an
 * accountant (`editPaymentSchedule`; the database refuses every other role). Written like the Booked
 * date button (docs/specs/payment-schedule-admin-accountant-edit.md D1, D2, D3).
 */
export function FirstInstallmentDateButton({
  eventId,
  installmentId,
  dueDate,
  userId,
}: {
  eventId: string;
  /** The marked row, the installment due on signing. */
  installmentId: string;
  /** Its stored date, `YYYY-MM-DD`, or an empty string before the quote is booked. */
  dueDate: string;
  userId: string | null;
}) {
  const timezone = useTimezoneStore((state) => state.timezone);
  const today = DateTime.now().setZone(timezone).toFormat("yyyy-MM-dd");

  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState((dueDate || today).slice(0, 7));
  const [saving, setSaving] = useState(false);

  const onOpenChange = (next: boolean) => {
    // Open on the month of the date, not wherever the arrows last left it.
    if (next) setMonth((dueDate || today).slice(0, 7));
    setOpen(next);
  };

  const pick = async (picked: string) => {
    if (saving) return;
    setSaving(true);
    const done = await saveFirstInstallmentDay({
      eventId,
      installmentId,
      from: dueDate || null,
      day: picked,
      userId,
    });
    setSaving(false);
    if (done) setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={saving}
          aria-label="Change the date of the first installment"
          title="Change the date of the first installment"
          className="ml-2 inline-flex items-center rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition cursor-pointer disabled:opacity-50"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Choose the date of the first installment"
        className="w-auto p-3"
      >
        <TaskMonthGrid
          month={month}
          today={today}
          selected={dueDate}
          allowPast
          onMonthChange={setMonth}
          onPick={pick}
        />
      </PopoverContent>
    </Popover>
  );
}
