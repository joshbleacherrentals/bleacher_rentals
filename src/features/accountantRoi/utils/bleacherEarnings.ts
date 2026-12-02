import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import { eventTotalCents } from "@/features/quotesAndBookings/utils/accountsReceivable";
import { eventSubtotalCents } from "@/features/quotesAndBookings/utils/eventAmounts";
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
 *
 * An event with no non-deleted line at all has no prices (docs/specs/accountant-roi-06-events-without-lines.md,
 * R4b to R7b, D26 to D31): its contract amount without tax is shared equally over every bleacher
 * attached to it, deleted ones included, and earned in step with its payments.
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
  contract_revenue_cents: number | null; // G of an event with no line items
};

export type RoiAssignedBleacherRow = {
  event_uuid: string | null;
  bleacher_uuid: string;
  bleacher_type_uuid: string | null;
};

export type RoiAttachedCountRow = {
  event_uuid: string | null;
  /** Distinct bleachers attached to the event, deleted ones included (D29). */
  attached_count: number;
};

export type RevenueSources = {
  events: readonly RoiEventRow[]; // R1 already applied by the query
  lines: readonly RoiLineRow[];
  assigned: readonly RoiAssignedBleacherRow[]; // live bleachers only
  payments: readonly RoiPaymentRow[];
  attachedCounts: readonly RoiAttachedCountRow[];
};

/** What one earner gets from the whole of an event: the price of its type, or its equal part. */
type Earner = { bleacherId: string; priceCents: number };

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

/** The live bleachers of an event, each once, in the order they are listed (R7). */
function distinctLiveBleachers(rows: readonly RoiAssignedBleacherRow[]): RoiAssignedBleacherRow[] {
  const seen = new Set<string>();
  const distinct: RoiAssignedBleacherRow[] = [];
  for (const row of rows) {
    if (seen.has(row.bleacher_uuid)) continue;
    seen.add(row.bleacher_uuid);
    distinct.push(row);
  }
  return distinct;
}

export function bleacherEarnings(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarning[] {
  const linesByEvent = groupByEvent(sources.lines);
  const assignedByEvent = groupByEvent(sources.assigned);
  const paymentsByEvent = groupByEvent(sources.payments);
  const attachedByEvent = new Map<string, number>();
  for (const row of sources.attachedCounts) {
    if (!row.event_uuid) continue;
    attachedByEvent.set(row.event_uuid, row.attached_count);
  }

  const earnings: RoiEarning[] = [];

  for (const event of sources.events) {
    const eventLines = linesByEvent.get(event.id) ?? [];
    const liveBleachers = distinctLiveBleachers(assignedByEvent.get(event.id) ?? []);

    let totalCents: number;
    let earners: Earner[];

    if (eventLines.length === 0) {
      // R4b: the total is the contract amount; the amount that is shared is that without its tax.
      totalCents = event.contract_revenue_cents ?? 0;
      const amountCents = Math.max(0, eventSubtotalCents(event));
      // R7b, D28, D29: k counts every attached bleacher, deleted ones too, and is never below the
      // live bleachers listed (the two come from separate queries).
      const k = Math.max(attachedByEvent.get(event.id) ?? 0, liveBleachers.length);
      if (!(totalCents > 0) || !(amountCents > 0) || k === 0) continue;
      earners = liveBleachers.map((row) => ({
        bleacherId: row.bleacher_uuid,
        priceCents: amountCents / k,
      }));
    } else {
      const { priceByType, lineTotalCents } = eventPrices(eventLines);

      // R4: never below 0; with no total the event earns nothing.
      totalCents = Math.max(0, eventTotalCents(lineTotalCents, event));
      if (!(totalCents > 0) || priceByType.size === 0) continue;

      // R7, D4: each live bleacher once per event; it earns the price of its type, or nothing when
      // it has no type or the event has no line of its type.
      earners = [];
      for (const row of liveBleachers) {
        const priceCents = row.bleacher_type_uuid
          ? priceByType.get(row.bleacher_type_uuid)
          : undefined;
        if (priceCents === undefined) continue;
        earners.push({ bleacherId: row.bleacher_uuid, priceCents });
      }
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
