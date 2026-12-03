"use client";

import type { Currency, PaymentInstallment } from "../../../types/quoteTypes";
import { saveScheduleFromBilling } from "../../../db/saveScheduleFromBilling";
import { PaymentScheduleEditorDialog } from "../../createQuote/modals/PaymentScheduleEditorDialog";

/**
 * The Edit Payment Schedule window as the Billing tab opens it: the same editor as the quote form,
 * fed with the stored rows and writing what Save returns at once, with the Log rows of the change
 * in the same transaction (docs/specs/payment-schedule-admin-accountant-edit.md D5, D7). Only an
 * admin or an accountant is shown the button that mounts it, and the first row has its date field.
 * Mounted only while it is open.
 */
export function BillingScheduleDialog({
  eventId,
  installments,
  totalCents,
  currency,
  eventStart,
  userId,
  onClose,
}: {
  eventId: string;
  installments: PaymentInstallment[];
  totalCents: number;
  currency: Currency;
  eventStart: string | null;
  userId: string | null;
  onClose: () => void;
}) {
  return (
    <PaymentScheduleEditorDialog
      open
      onClose={onClose}
      installments={installments}
      totalCents={totalCents}
      currency={currency}
      eventStart={eventStart}
      firstDateEditable
      onSave={(rows) =>
        saveScheduleFromBilling({
          eventId,
          installments: rows,
          currency,
          changedByUserUuid: userId,
        })
      }
    />
  );
}
