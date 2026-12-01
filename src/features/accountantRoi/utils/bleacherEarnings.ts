import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import { eventTotalCents } from "@/features/quotesAndBookings/utils/accountsReceivable";
import { eventPrices, type RoiLineRow } from "./eventPrices";
import { paymentShares, type RoiPaymentRow } from "./paymentShares";

/**
 * What each bleacher earned, payment by payment: the money of the request's revenue rules.
 * docs/specs/accountant-roi-02-revenue.md §1 (R1, R4, R7) and §2.1; D1 to D5 of the plan.
 *
 * Per event: the price of each bleacher type (`eventPrices`), the total with tax (`eventTotalCents`,
 * as the receivables list does it), and what share of that total each payment earned
 * (`paymentShares`). A payment earns each bleacher of the event its price times that share, on the
 * payment's own day, in the event's currency. Nothing is stored and nothing is rounded. Pure: no
 * clock, no I/O, no mutation of the caller's rows.
 */

export type RoiEarning = {
  bleacherId: string;
  day: string; // YYYY-MM-DD, Toronto
  currency: Currency; // the event's currency
  cents: number; // fractional, negative for a refund
};

export type RoiEventRow = {
  id: string;
  sales_office_uuid: string | null;
  tax_percent: number | null;
  tax_amount_cents: number | null;
};

export type RoiAssignedBleacherRow = {
  event_uuid: string | null;
  bleacher_uuid: string;
  bleacher_type_uuid: string | null;
};

export type RevenueSources = {
  events: readonly RoiEventRow[]; // R1 already applied by the query
  lines: readonly RoiLineRow[];
  assigned: readonly RoiAssignedBleacherRow[]; // live bleachers only
  payments: readonly RoiPaymentRow[];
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

export function bleacherEarnings(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarning[] {
  const linesByEvent = groupByEvent(sources.lines);
  const assignedByEvent = groupByEvent(sources.assigned);
  const paymentsByEvent = groupByEvent(sources.payments);

  const earnings: RoiEarning[] = [];

  for (const event of sources.events) {
    const { priceByType, lineTotalCents } = eventPrices(linesByEvent.get(event.id) ?? []);

    // R4: never below 0; with no total the event earns nothing.
    const totalCents = Math.max(0, eventTotalCents(lineTotalCents, event));
    if (!(totalCents > 0) || priceByType.size === 0) continue;

    // R7, D4: each live bleacher once per event; it earns the price of its type, or nothing when
    // it has no type or the event has no line of its type.
    const earners: { bleacherId: string; priceCents: number }[] = [];
    const seen = new Set<string>();
    for (const row of assignedByEvent.get(event.id) ?? []) {
      if (seen.has(row.bleacher_uuid)) continue;
      seen.add(row.bleacher_uuid);
      const priceCents = row.bleacher_type_uuid
        ? priceByType.get(row.bleacher_type_uuid)
        : undefined;
      if (priceCents === undefined) continue;
      earners.push({ bleacherId: row.bleacher_uuid, priceCents });
    }
    if (earners.length === 0) continue;

    const currency = currencyOf(event);
    for (const share of paymentShares(paymentsByEvent.get(event.id) ?? [], totalCents, currency)) {
      if (share.deltaShare === 0) continue;
      for (const { bleacherId, priceCents } of earners) {
        const cents = priceCents * share.deltaShare;
        if (cents === 0) continue;
        earnings.push({ bleacherId, day: share.day, currency, cents });
      }
    }
  }

  return earnings;
}
