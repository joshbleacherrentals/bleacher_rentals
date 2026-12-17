import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import type {
  EventLineTotalRow,
  ReceivableInstallmentRow,
  ReceivablePaymentRow,
} from "@/features/quotesAndBookings/utils/accountsReceivable";
import { computeCollectionsBalances, type CollectionsBalancesInput } from "./collectionsBalances";
import { amountTypeOf } from "./collectionsSort";

/**
 * Whether an event's deposit is overdue, for the coin on the Dashboard.
 *
 * This is not a rule of its own. "Deposit" means exactly what it means on the Collections tab:
 * the event is in the Deposits list, that is, something is overdue but less than what is still to
 * be paid (`amountTypeOf` === "deposits"). An event whose whole remaining balance is overdue is in
 * the Collections list instead, and so has no coin. The figures come from
 * `computeCollectionsBalances`, the same function the Collections list reads.
 */

/** Days overdue (0 on the due day itself) when the event is in the Deposits list, else null. */
export function depositOverdueDays(input: CollectionsBalancesInput): number | null {
  const balances = computeCollectionsBalances(input);
  if (amountTypeOf(balances) !== "deposits") return null;
  return balances.daysOverdue;
}

/** One event of the Dashboard, with the columns the balance needs. */
export type DepositOverdueEventRow = {
  event_uuid: string;
  event_start: string | null;
  booked_at: string | null;
  tax_percent: number | null;
  tax_amount_cents: number | null;
  sales_office_uuid: string | null;
};

export type DepositOverdueSources = {
  events: readonly DepositOverdueEventRow[];
  lineTotals: readonly EventLineTotalRow[];
  installments: readonly ReceivableInstallmentRow[];
  payments: readonly ReceivablePaymentRow[];
};

function groupByEvent<T extends { event_uuid: string | null }>(rows: readonly T[]) {
  const byEvent = new Map<string, T[]>();
  for (const row of rows) {
    if (!row.event_uuid) continue;
    const group = byEvent.get(row.event_uuid);
    if (group) group.push(row);
    else byEvent.set(row.event_uuid, [row]);
  }
  return byEvent;
}

/**
 * Every event in one pass: event id → days overdue, for the events whose deposit is overdue.
 * The events that are not in the Deposits list are left out of the map.
 */
export function buildDepositOverdueDays(
  sources: DepositOverdueSources,
  today: string,
  currencyOf: (event: DepositOverdueEventRow) => Currency,
): Map<string, number> {
  const lineTotalByEvent = new Map<string, number>();
  for (const row of sources.lineTotals) {
    if (row.event_uuid) lineTotalByEvent.set(row.event_uuid, row.line_total_cents);
  }
  const installmentsByEvent = groupByEvent(sources.installments);
  const paymentsByEvent = groupByEvent(sources.payments);

  const result = new Map<string, number>();
  for (const event of sources.events) {
    const days = depositOverdueDays({
      event: {
        event_start: event.event_start,
        booked_at: event.booked_at,
        tax_percent: event.tax_percent,
        tax_amount_cents: event.tax_amount_cents,
      },
      lineTotalCents: lineTotalByEvent.get(event.event_uuid) ?? 0,
      installments: installmentsByEvent.get(event.event_uuid) ?? [],
      payments: paymentsByEvent.get(event.event_uuid) ?? [],
      currency: currencyOf(event),
      today,
    });
    if (days !== null) result.set(event.event_uuid, days);
  }
  return result;
}
