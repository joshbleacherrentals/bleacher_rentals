import { isRealIsoDate } from "@/features/accountantAudit/utils/auditRange";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import { eventSubtotalCents } from "@/features/quotesAndBookings/utils/eventAmounts";
import { eventPrices, type RoiLineRow } from "./eventPrices";

/**
 * What each bleacher earns: its whole price from every booked event, on the day the event starts.
 * docs/specs/accountant-roi-08-revenue-by-event-start.md §1 (R22 to R26) and §2.1; D46 to D49 of the
 * plan. It replaces the payment rules of specs 02 and 06: no payment is read, every event of R1 is
 * assumed to be paid in full.
 *
 * Per event: the price of each bleacher type (`eventPrices`), or for an event with no non-deleted
 * line at all its contract amount without tax shared equally over every bleacher attached to it,
 * deleted ones included (docs/specs/accountant-roi-06-events-without-lines.md, R4b and R7b, D27 to
 * D29). Each live bleacher of the event, once, earns its amount in full, on the start date of the
 * event, in the event's currency. Tax is never revenue. Nothing is stored and nothing is rounded.
 * Pure: no clock, no I/O, no mutation of the caller's rows.
 *
 * `bleacherEarningRows` is the full list (docs/specs/accountant-roi-07-breakdown.md §2.1, changed by
 * spec 08 R24): one row for each event and live bleacher, with the ids and names the modal shows, and
 * the rows that earned 0 kept (D35). `toEarnings` drops those, and `bleacherEarnings` is the two
 * together.
 */

export type RoiEarning = {
  bleacherId: string;
  day: string; // YYYY-MM-DD: the start date of the event
  currency: Currency; // the event's currency
  cents: number; // fractional
};

/** One live bleacher attached to one event (R24). */
export type RoiEarningRow = {
  bleacherId: string;
  eventId: string;
  eventName: string | null;
  day: string; // YYYY-MM-DD: the start date of the event
  currency: Currency; // the event's
  cents: number; // earned by the bleacher; fractional; 0 allowed
};

export type RoiEventRow = {
  id: string;
  event_name: string | null;
  event_start: string | null; // R22: the day the event earns on
  address_state_province: string | null; // D48: the currency of an event with no sales office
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

/** The live bleachers of an event, each once, in the order they are listed (R23). */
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

/**
 * R22: the start date as it is stored, a `YYYY-MM-DD` date with no time zone (the same way a repair's
 * `event_start` is read). A time after the date is dropped, never converted. Null for an empty or
 * unreadable value: such an event earns nothing.
 */
function startDay(raw: string | null): string | null {
  if (!raw) return null;
  const day = raw.trim().slice(0, 10);
  return isRealIsoDate(day) ? day : null;
}

export function bleacherEarningRows(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarningRow[] {
  const linesByEvent = groupByEvent(sources.lines);
  const assignedByEvent = groupByEvent(sources.assigned);
  const attachedByEvent = new Map<string, number>();
  for (const row of sources.attachedCounts) {
    if (!row.event_uuid) continue;
    attachedByEvent.set(row.event_uuid, row.attached_count);
  }

  const rows: RoiEarningRow[] = [];

  for (const event of sources.events) {
    // R22: no readable start date, no day to earn on.
    const day = startDay(event.event_start);
    if (day === null) continue;

    const eventLines = linesByEvent.get(event.id) ?? [];
    const liveBleachers = distinctLiveBleachers(assignedByEvent.get(event.id) ?? []);

    let earners: Earner[];

    if (eventLines.length === 0) {
      // R4b: the amount that is shared is the contract amount without its tax.
      const totalCents = event.contract_revenue_cents ?? 0;
      const amountCents = Math.max(0, eventSubtotalCents(event));
      // R7b, D28, D29: k counts every attached bleacher, deleted ones too, and is never below the
      // live bleachers listed (the two come from separate queries).
      const k = Math.max(attachedByEvent.get(event.id) ?? 0, liveBleachers.length);
      // With nothing to share every live bleacher still has its row, of 0 (R24).
      const shareable = totalCents > 0 && amountCents > 0 && k > 0;
      earners = liveBleachers.map((row) => ({
        bleacherId: row.bleacher_uuid,
        priceCents: shareable ? amountCents / k : 0,
      }));
    } else {
      const { priceByType } = eventPrices(eventLines);

      // R23, D4: each live bleacher once per event; it earns the price of its type, or nothing when
      // it has no type or the event has no line of its type.
      earners = liveBleachers.map((row) => ({
        bleacherId: row.bleacher_uuid,
        priceCents:
          (row.bleacher_type_uuid ? priceByType.get(row.bleacher_type_uuid) : undefined) ?? 0,
      }));
    }

    // R24: one earning each, in full, on the start day, in the event's currency.
    const currency = currencyOf(event);
    for (const { bleacherId, priceCents } of earners) {
      rows.push({
        bleacherId,
        eventId: event.id,
        eventName: event.event_name,
        day,
        currency,
        cents: priceCents === 0 ? 0 : priceCents,
      });
    }
  }

  return rows;
}

/** The rows that earned something, as `RoiEarning`: what the numbers of the table are made of. */
export function toEarnings(rows: readonly RoiEarningRow[]): RoiEarning[] {
  const earnings: RoiEarning[] = [];
  for (const { bleacherId, day, currency, cents } of rows) {
    if (cents === 0) continue;
    earnings.push({ bleacherId, day, currency, cents });
  }
  return earnings;
}

export function bleacherEarnings(
  sources: RevenueSources,
  currencyOf: (event: RoiEventRow) => Currency,
): RoiEarning[] {
  return toEarnings(bleacherEarningRows(sources, currencyOf));
}
