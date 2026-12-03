import type { Currency, PaymentInstallment } from "../types/quoteTypes";
import { syncPaymentInstallments } from "./paymentInstallments";

/**
 * The Billing tab's save of the payment schedule: what the Edit Payment Schedule window hands over
 * is written at once, with one Log row for every installment added, removed or changed and one for
 * a moved first date, all in the same local transaction as the schedule
 * (docs/specs/payment-schedule-admin-accountant-edit.md §3.3 and §3.5).
 *
 * It is only for an admin or an accountant: the database refuses the rest, and the tab draws the
 * button for these two roles alone. The first date may be moved here, so a date typed on the first
 * row is written; an empty one never is.
 *
 * @throws {ScheduleBlockedError} when a removal would orphan recorded money; the message is for the
 *   person saving and the window shows it as it is. Any other error is a failed write.
 */
export async function saveScheduleFromBilling(params: {
  eventId: string;
  installments: PaymentInstallment[];
  currency: Currency;
  changedByUserUuid: string | null;
}): Promise<void> {
  await syncPaymentInstallments(params.eventId, params.installments, params.currency, {
    firstDateEditable: true,
    log: { changedByUserUuid: params.changedByUserUuid, rows: "all" },
  });
}
