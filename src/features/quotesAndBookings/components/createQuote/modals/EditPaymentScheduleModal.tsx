"use client";

import { useMemo } from "react";
import { useCreateQuoteStore } from "../../../state/useCreateQuoteStore";
import { calculateTotals } from "../../../utils/calculateTotals";
import { useQuotesBookingsCapabilities } from "../../../hooks/useQuotesBookingsCapabilities";
import { PaymentScheduleEditorDialog } from "./PaymentScheduleEditorDialog";

/**
 * The Edit Payment Schedule window of the quote form (`/new` and `/edit`): the editor, bound to the
 * create-quote store. What Save returns stays in the store and is written with the quote. The
 * first row has a date field for an admin or an accountant
 * (docs/specs/payment-schedule-admin-accountant-edit.md D1).
 */
export function EditPaymentScheduleModal() {
  const isOpen = useCreateQuoteStore((s) => s.isEditPaymentScheduleModalOpen);
  const storeInstallments = useCreateQuoteStore((s) => s.paymentInstallments);
  const lineItems = useCreateQuoteStore((s) => s.lineItems);
  const eventStart = useCreateQuoteStore((s) => s.eventStart);
  const currency = useCreateQuoteStore((s) => s.currency);
  const taxPercent = useCreateQuoteStore((s) => s.taxPercent);
  const taxOverrideCents = useCreateQuoteStore((s) => s.taxOverrideCents);
  const setField = useCreateQuoteStore((s) => s.setField);
  const setPaymentInstallments = useCreateQuoteStore((s) => s.setPaymentInstallments);
  const { editPaymentSchedule } = useQuotesBookingsCapabilities();

  const totalCents = useMemo(() => {
    const { subtotal, discountTotal, taxAmount } = calculateTotals(lineItems, taxPercent);
    const effectiveTaxCents = taxOverrideCents ?? taxAmount;
    return subtotal + discountTotal + effectiveTaxCents;
  }, [lineItems, taxPercent, taxOverrideCents]);

  return (
    <PaymentScheduleEditorDialog
      open={isOpen}
      onClose={() => setField("isEditPaymentScheduleModalOpen", false)}
      installments={storeInstallments}
      totalCents={totalCents}
      currency={currency}
      eventStart={eventStart}
      firstDateEditable={editPaymentSchedule}
      onSave={(rows) => setPaymentInstallments(rows)}
    />
  );
}
