import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import type { RoiEarningRow } from "./bleacherEarnings";
import { gpsCents, gpsPeriod, type RoiBleacher, type RoiRange } from "./gpsCosts";
import { UNKNOWN_DRIVER, UNNAMED_REPAIR } from "./roiCostLabels";
import { toUsdCents, usdRate, type RoiRates } from "./roiCurrency";
import { inRange } from "./roiNumbers";
import type { RoiCost } from "./trackerCosts";

/**
 * The rows of the Revenue and Costs modals: what a number of the table is made of.
 * docs/specs/accountant-roi-07-breakdown.md §1 (R14 to R20) and §2.1; D32 to D45 of the plan; a
 * Revenue row is an event on its start date (docs/specs/accountant-roi-08-revenue-by-event-start.md
 * §2.5, which replaces D33 and D37).
 *
 * The lists hold exactly the items the numbers of the table are made of, for the same range, the same
 * day rules and the same USD conversion (`toUsdCents`). The total of a list is the number of the cell
 * (R19): it is summed in the order the table sums, which is the order the rows came in, and only then
 * are the rows sorted for the screen, so the two agree to the last float digit and not just to a cent.
 * Nothing is rounded here. Pure: no clock (the caller passes `today`), no I/O, no mutation of the
 * caller's lists.
 */

export type RoiBreakdownKind = "revenue" | "costs";

export type RoiRevenueLine = {
  key: string; // the event id; unique within one bleacher
  eventName: string;
  day: string; // the start date of the event
  currency: Currency;
  earnedCents: number; // in `currency`
  rate: number | null; // USD per CAD; null for a USD row
  usedFallback: boolean;
  usdCents: number; // exact, not rounded
};

export type RoiCostLine = {
  key: string;
  kind: "tracker" | "repair" | "gps";
  day: string | null; // null for GPS
  period: { start: string; end: string } | null; // GPS only
  description: string;
  currency: Currency;
  amountCents: number; // in `currency`
  rate: number | null;
  usedFallback: boolean;
  usdCents: number;
};

export type RoiBreakdown<Line> = { lines: Line[]; totalUsdCents: number; hasFallback: boolean };

export const UNTITLED_EVENT = "Untitled event";

/** Plain text order of ids, the same on every machine. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Names are put in the order of the alphabet, as a person reads it. */
function compareName(a: string, b: string): number {
  return a.localeCompare(b, "en");
}

/** The latest day first (R18). */
function compareDayDescending(a: string, b: string): number {
  return a === b ? 0 : a < b ? 1 : -1;
}

export function revenueBreakdown(input: {
  bleacherId: string;
  rows: readonly RoiEarningRow[];
  range: RoiRange;
  rates: Pick<RoiRates, "rateFor">;
}): RoiBreakdown<RoiRevenueLine> {
  const { bleacherId, rows, range, rates } = input;

  const lines: RoiRevenueLine[] = [];
  let totalUsdCents = 0;
  let hasFallback = false;

  for (const row of rows) {
    if (row.bleacherId !== bleacherId || !inRange(row.day, range)) continue;

    const { usdCents, usedFallback } = toUsdCents(
      { day: row.day, currency: row.currency, cents: row.cents },
      rates,
    );
    // The rate on show is the rate of the start day; the money is `toUsdCents`, so it is the table's.
    const { rate } = usdRate(row.day, row.currency, rates);

    totalUsdCents += usdCents;
    if (usedFallback) hasFallback = true;
    lines.push({
      key: row.eventId,
      eventName: row.eventName?.trim() || UNTITLED_EVENT,
      day: row.day,
      currency: row.currency,
      earnedCents: row.cents,
      rate,
      usedFallback,
      usdCents,
    });
  }

  // R18: the start day, latest first; on one day the event name, then the event id.
  lines.sort(
    (a, b) =>
      compareDayDescending(a.day, b.day) ||
      compareName(a.eventName, b.eventName) ||
      compareText(a.key, b.key),
  );
  return { lines, totalUsdCents, hasFallback };
}

function compareCostLines(a: RoiCostLine, b: RoiCostLine): number {
  // GPS has no day and is always last.
  if (a.kind === "gps" || b.kind === "gps") {
    return a.kind === b.kind ? 0 : a.kind === "gps" ? 1 : -1;
  }
  return (
    compareDayDescending(a.day ?? "", b.day ?? "") ||
    // A work tracker before a repair on the same day.
    (a.kind === b.kind ? 0 : a.kind === "tracker" ? -1 : 1) ||
    compareName(a.description, b.description) ||
    compareText(a.key, b.key)
  );
}

export function costBreakdown(input: {
  bleacher: RoiBleacher;
  costs: readonly RoiCost[];
  labels: ReadonlyMap<string, string>;
  range: RoiRange;
  today: string;
  rates: Pick<RoiRates, "rateFor">;
}): RoiBreakdown<RoiCostLine> {
  const { bleacher, costs, labels, range, today, rates } = input;

  const lines: RoiCostLine[] = [];
  // D44: the services of one repair on this bleacher are one row; the row of a repair is kept here.
  const repairLines = new Map<string, RoiCostLine>();
  let totalUsdCents = 0;
  let hasFallback = false;

  for (const cost of costs) {
    if (cost.bleacherId !== bleacher.id || !inRange(cost.day, range)) continue;

    const { usdCents, usedFallback } = toUsdCents(cost, rates);
    // The total adds each service on its own, as the table does, whether or not the row is shared.
    totalUsdCents += usdCents;
    if (usedFallback) hasFallback = true;

    const repairLine = cost.kind === "repair" ? repairLines.get(cost.sourceId) : undefined;
    if (repairLine) {
      repairLine.amountCents += cost.cents;
      repairLine.usdCents += usdCents;
      continue;
    }

    const { rate } = usdRate(cost.day, cost.currency, rates);
    const line: RoiCostLine = {
      key: cost.sourceId,
      kind: cost.kind,
      day: cost.day,
      period: null,
      description:
        labels.get(cost.sourceId) ?? (cost.kind === "repair" ? UNNAMED_REPAIR : UNKNOWN_DRIVER),
      currency: cost.currency,
      amountCents: cost.cents,
      rate,
      usedFallback,
      usdCents,
    };
    lines.push(line);
    if (cost.kind === "repair") repairLines.set(cost.sourceId, line);
  }

  // D45: GPS is a row only when it has days, in USD, with the days it counts from.
  const period = gpsPeriod(bleacher, range, today);
  if (period) {
    const usdCents = gpsCents(bleacher, range, today);
    totalUsdCents += usdCents;
    lines.push({
      key: "gps",
      kind: "gps",
      day: null,
      period: { start: period.start, end: period.end },
      description: `GPS · ${period.days} ${period.days === 1 ? "day" : "days"}`,
      currency: "USD",
      amountCents: usdCents,
      rate: null,
      usedFallback: false,
      usdCents,
    });
  }

  lines.sort(compareCostLines);
  return { lines, totalUsdCents, hasFallback };
}
