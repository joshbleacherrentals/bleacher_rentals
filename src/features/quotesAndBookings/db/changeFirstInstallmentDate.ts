import { DateTime } from "luxon";
import { db } from "@/components/providers/SystemProvider";
import { typedExecuteBatch } from "@/lib/powersync/typedQuery";
import { eventLogInsert } from "./eventLogInsert";
import { buildFirstDateRow } from "../utils/scheduleLog";

/**
 * Sets the date of the first installment from the button on the Billing tab: an admin or an
 * accountant may move it to any date, at any time (docs/specs/payment-schedule-admin-accountant-edit.md
 * D1, D2). The picked day (`YYYY-MM-DD`) is written as it is, because `due_date` is a date and not a
 * moment. The update and its "First Installment Date" Log row travel in one transaction.
 *
 * Picking the day the row already has writes nothing and logs nothing; it would only leave a
 * "Nov 26 → Nov 26" row in the Log. Returns whether it wrote.
 */
export async function changeFirstInstallmentDate(params: {
  eventId: string;
  /** The marked row, the one with `due_on_signing`. */
  installmentId: string;
  /** Its stored date, or null when it has none yet. */
  from: string | null;
  /** The picked day, `YYYY-MM-DD`. */
  day: string;
  changedByUserUuid: string | null;
}): Promise<boolean> {
  const { eventId, installmentId, from, day, changedByUserUuid } = params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !DateTime.fromISO(day, { zone: "utc" }).isValid) {
    throw new Error("Pick a valid date.");
  }
  if (from === day) return false;

  await typedExecuteBatch([
    db
      .updateTable("PaymentInstallments")
      .set({ due_date: day })
      .where("id", "=", installmentId)
      .where("due_on_signing", "=", 1)
      .compile(),
    eventLogInsert(buildFirstDateRow({ eventId, changedByUserUuid, from, to: day })),
  ]);
  return true;
}
