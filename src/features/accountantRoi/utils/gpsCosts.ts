import { daysBetween } from "@/features/accountantCollections/utils/calendarDays";
import { torontoDay } from "@/features/accountantKpi/utils/collectionDays";

/**
 * What GPS costs a bleacher in a range. docs/specs/accountant-roi-03-costs.md §1 (R10), D12 of the
 * plan.
 *
 * The system has no price for GPS, so it is hard-coded: $120 a year over 365 days, in USD, for each
 * day of a bleacher that has a Linxup device. The days run from the later of the first day of the
 * range and the day the bleacher was created to the earlier of the last day of the range and today,
 * both ends included. Every day is a Toronto day. Pure: no clock (the caller passes `today`), no
 * I/O.
 */

export const GPS_CENTS_PER_YEAR = 12_000;
export const GPS_DAYS_PER_YEAR = 365;

export type RoiBleacher = {
  id: string;
  bleacher_number: number | null;
  linxup_device_id: string | null;
  created_at: string | null;
};

/** `from` and `to` are Toronto days or null for no limit; the same shape as `AuditRange`. */
export type RoiRange = { from: string | null; to: string | null };

/** A day, or null for none: the later of two days where an empty one does not limit. */
function laterDay(a: string | null, b: string | null): string | null {
  if (a === null) return b;
  if (b === null) return a;
  return a > b ? a : b;
}

/** The first and the last day of GPS in the range, and how many days that is (both ends included). */
export type RoiGpsPeriod = { start: string; end: string; days: number };

/** The days of GPS the bleacher has in the range; null for a bleacher with no device or no days. */
export function gpsPeriod(
  bleacher: RoiBleacher,
  range: RoiRange,
  today: string,
): RoiGpsPeriod | null {
  if (!bleacher.linxup_device_id?.trim()) return null;

  // The start is the later of the range start and the creation day. A bleacher with no readable
  // creation day takes the range start as it is; with an All time range there is no start at all.
  const start = laterDay(range.from, torontoDay(bleacher.created_at));
  if (start === null) return null;

  const end = range.to !== null && range.to < today ? range.to : today;
  const days = Math.max(0, daysBetween(start, end) + 1);
  return days > 0 ? { start, end, days } : null;
}

/** How many days of GPS the bleacher has in the range; 0 for a bleacher with no device. */
export function gpsDays(bleacher: RoiBleacher, range: RoiRange, today: string): number {
  return gpsPeriod(bleacher, range, today)?.days ?? 0;
}

/** GPS cost in USD cents: 12,000 / 365 for each day. Exact, never rounded. */
export function gpsCents(bleacher: RoiBleacher, range: RoiRange, today: string): number {
  return (GPS_CENTS_PER_YEAR / GPS_DAYS_PER_YEAR) * gpsDays(bleacher, range, today);
}
