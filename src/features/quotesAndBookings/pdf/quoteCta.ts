/**
 * The one next step the customer's page puts in front of them:
 *   approve — the quote is not signed yet, so the next step is the Approve & Sign tab
 *   pay     — signed, and something is still owed, so the next step is the Pay Invoice tab
 *   upToDate — signed, something was paid, and the rest is not due yet: a note, so a customer who just
 *              paid the deposit is not asked for money again
 *   paid    — signed and every installment is covered: nothing to click, just a note
 *   null    — nothing to ask for (no contract to sign, or nothing to pay)
 *
 * Everything here is known on the server before the page paints, so the right button is there on
 * first paint. `paymentSchedule[].status` is derived from the money received, never the stored flag
 * (docs/specs/payment-accounting-truth.md). With no schedule the balance is only known to the Pay
 * tab, so a signed quote still asks for payment.
 */
export type QuoteCta = "approve" | "pay" | "upToDate" | "paid" | null;

/** YYYY-MM-DD, as the due dates are written. */
export function todayDate(): string {
  return new Date().toISOString().split("T")[0];
}

type Installment = { status: "unpaid" | "partial" | "paid"; dueDate: string };

/** The earliest installment that is not fully paid; the schedule is in order of due date. */
export const nextOwed = <T extends Installment>(schedule: readonly T[]): T | undefined =>
  schedule.find((i) => i.status !== "paid");

export function determineQuoteCta({
  signed,
  hasContract,
  paymentSchedule,
  totalCents,
  paidCents,
  today,
}: {
  signed: boolean;
  /** A terms and conditions template is assigned, so there is something to sign. */
  hasContract: boolean;
  paymentSchedule: readonly Installment[];
  totalCents: number;
  paidCents: number;
  /** YYYY-MM-DD */
  today: string;
}): QuoteCta {
  if (!signed) return hasContract ? "approve" : null;
  if (totalCents <= 0) return null;
  if (paymentSchedule.length > 0 && paymentSchedule.every((i) => i.status === "paid")) {
    return "paid";
  }
  const next = nextOwed(paymentSchedule);
  if (paidCents > 0 && next && next.dueDate > today) return "upToDate";
  return "pay";
}
