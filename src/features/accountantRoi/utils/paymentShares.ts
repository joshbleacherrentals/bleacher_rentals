import { torontoDay } from "@/features/accountantKpi/utils/collectionDays";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import type { ReceivablePaymentRow } from "@/features/quotesAndBookings/utils/accountsReceivable";
import {
  allocatePayments,
  type AllocatablePayment,
} from "@/features/quotesAndBookings/utils/allocatePayments";

/**
 * How much of an event's total each payment earned, as a share of it.
 * docs/specs/accountant-roi-02-revenue.md §1 (R5, R6) and §2.1; D1 and D5 of the plan.
 *
 * Which payments count is not decided here: `allocatePayments` is "the one place that decides"
 * (deleted, not `succeeded`, another currency). Called with an empty schedule it only sorts the
 * payments in the order they arrived and marks each one counted or excluded. The share is the
 * running sum of the counted payments over the event total, limited to 0..1, and a payment earns
 * the change in that share. So the money earned stops at 100% and a refund first takes an
 * overpayment back. Pure: no clock, no I/O, no mutation of the caller's rows.
 */

export type RoiPaymentRow = ReceivablePaymentRow;

export type PaymentShare = {
  paymentId: string;
  day: string; // YYYY-MM-DD, Toronto
  /** share(i) − share(i−1): positive for money in, negative for a refund (R6). */
  deltaShare: number;
};

/** The fourth private copy of this mapping: the other three are in files outside this series. */
function toAllocatablePayment(p: RoiPaymentRow): AllocatablePayment {
  return {
    id: p.id,
    installmentId: p.installment_id,
    amountCents: p.amount_cents ?? 0,
    currency: p.currency ?? "",
    status: p.status ?? "",
    paidAt: p.paid_at,
    createdAt: p.created_at ?? "",
    deletedAt: p.deleted_at,
  };
}

export function paymentShares(
  payments: readonly RoiPaymentRow[],
  totalCents: number, // G
  currency: Currency,
): PaymentShare[] {
  const amountById = new Map<string, number>();
  // D5, R6: the day a payment counts on is its `paid_at`, else its `created_at`, as Toronto time.
  const dayById = new Map<string, string | null>();
  for (const p of payments) {
    amountById.set(p.id, p.amount_cents ?? 0);
    dayById.set(p.id, torontoDay(p.paid_at) ?? torontoDay(p.created_at));
  }

  const { byPayment } = allocatePayments([], payments.map(toAllocatablePayment), currency);

  const shares: PaymentShare[] = [];
  let paidCents = 0;
  let previousShare = 0;
  for (const entry of byPayment) {
    if (entry.excluded !== null) continue;
    // R5: a payment whose day cannot be read is dropped, and it adds nothing to the running sum.
    const day = dayById.get(entry.paymentId);
    if (!day) continue;

    paidCents += amountById.get(entry.paymentId) ?? 0;
    // With no total there is nothing to share: the payment is returned, earning 0.
    const share = totalCents > 0 ? Math.min(1, Math.max(0, paidCents / totalCents)) : 0;
    shares.push({ paymentId: entry.paymentId, day, deltaShare: share - previousShare });
    previousShare = share;
  }
  return shares;
}
