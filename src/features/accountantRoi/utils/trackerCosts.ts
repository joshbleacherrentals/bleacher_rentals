import {
  toDriverPayRangeDrafts,
  type DriverPayRange,
} from "@/features/manageTeam/logic/driverPayRanges";
import type { Currency } from "@/features/quotesAndBookings/types/quoteTypes";
import { calculateDriverPay } from "@/features/workTrackers/util";

/**
 * What the completed work trackers cost, per bleacher, day and currency.
 * docs/specs/accountant-roi-03-costs.md §1 (R8) and §2.1; D6 to D10 of the plan.
 *
 * A tracker with an amount above 0 is taken as it is. One without (empty or 0, a contractor's or an
 * employee's) is worked out the way the work tracker form does it, with `calculateDriverPay`: the
 * size of the loaded haul in the driver's own unit, at the rate of the band that holds it, else at
 * `pay_rate_cents`. A trip that cannot be worked out costs 0, silently (D10). Nothing is rounded.
 * Every cost carries the id of its tracker (docs/specs/accountant-roi-07-breakdown.md §2.1). Pure: no
 * clock, no I/O, no mutation of the caller's rows.
 */

export type RoiTrackerRow = {
  id: string;
  date: string | null;
  pay_cents: number | null;
  bleacher_uuid: string | null;
  actual_bleacher_uuid: string | null;
  driver_uuid: string | null;
  distance_meters: number | null;
  drive_minutes: number | null;
};

export type RoiDriverRow = {
  id: string;
  pay_rate_cents: number | null;
  pay_currency: string | null;
  pay_per_unit: string | null;
};

/** A flat type: `expect<T>()` compares a query's result with the type exactly. */
export type RoiPayRangeRow = {
  id: string;
  driver_uuid: string | null;
  min_value: number | null;
  max_value: number | null;
  rate: number | null;
};

export type RoiCost = {
  bleacherId: string;
  day: string; // YYYY-MM-DD
  currency: Currency;
  cents: number; // fractional allowed; never negative
  /** What the cost is, and the id of its tracker or repair: the modal names and joins costs by them. */
  kind: "tracker" | "repair";
  sourceId: string;
};

type PayUnit = "KM" | "MI" | "HR";

function toCurrency(value: string | null): Currency | null {
  return value === "USD" || value === "CAD" ? value : null;
}

function toPayUnit(value: string | null): PayUnit | null {
  return value === "KM" || value === "MI" || value === "HR" ? value : null;
}

/**
 * The bands of each driver, as the form's drafts. A band with an empty minimum or an empty rate is
 * left out first: `toDriverPayRangeDrafts` would read an empty rate as a rate of 0, and the form
 * ignores an incomplete band instead.
 */
function bandsByDriver(ranges: readonly RoiPayRangeRow[]): Map<string, DriverPayRange[]> {
  const rowsByDriver = new Map<
    string,
    { id: string; min_value: number; max_value: number | null; rate: number }[]
  >();
  for (const range of ranges) {
    if (!range.driver_uuid || range.min_value === null || range.rate === null) continue;
    const row = {
      id: range.id,
      min_value: range.min_value,
      max_value: range.max_value,
      rate: range.rate,
    };
    const rows = rowsByDriver.get(range.driver_uuid);
    if (rows) rows.push(row);
    else rowsByDriver.set(range.driver_uuid, [row]);
  }

  const drafts = new Map<string, DriverPayRange[]>();
  for (const [driverId, rows] of rowsByDriver) drafts.set(driverId, toDriverPayRangeDrafts(rows));
  return drafts;
}

/** The amount in cents of a trip that has none; 0 when it cannot be worked out (D10). */
function workedOutCents(
  tracker: RoiTrackerRow,
  driver: RoiDriverRow,
  currency: Currency,
  payRanges: DriverPayRange[],
): number {
  const payPerUnit = toPayUnit(driver.pay_per_unit);
  if (payPerUnit === null) return 0;

  const dollars = calculateDriverPay(
    {
      taxDec: 0,
      payRateCents: driver.pay_rate_cents ?? 0,
      payCurrency: currency,
      payPerUnit,
      payRanges,
    },
    {
      distanceMeters: tracker.distance_meters,
      distanceText: null,
      durationSeconds: tracker.drive_minutes === null ? null : tracker.drive_minutes * 60,
      durationText: null,
    },
  );
  return dollars === null ? 0 : dollars * 100;
}

export function trackerCosts(
  trackers: readonly RoiTrackerRow[],
  drivers: readonly RoiDriverRow[],
  ranges: readonly RoiPayRangeRow[],
): RoiCost[] {
  const driverById = new Map(drivers.map((driver) => [driver.id, driver]));
  const bands = bandsByDriver(ranges);

  const costs: RoiCost[] = [];
  for (const tracker of trackers) {
    // D7: the bleacher the driver confirmed, else the planned one.
    const bleacherId = tracker.actual_bleacher_uuid || tracker.bleacher_uuid;
    // D6: the day of the trip.
    const day = tracker.date;
    const driver = tracker.driver_uuid ? driverById.get(tracker.driver_uuid) : undefined;
    if (!bleacherId || !day || !driver) continue;

    // The currency is the driver's, never the bleacher's or an event's (E13).
    const currency = toCurrency(driver.pay_currency);
    if (currency === null) continue;

    // D8: an amount above 0 is taken as it is; otherwise it is worked out (D9, D10).
    const cents =
      (tracker.pay_cents ?? 0) > 0
        ? (tracker.pay_cents as number)
        : workedOutCents(tracker, driver, currency, bands.get(driver.id) ?? []);

    costs.push({ bleacherId, day, currency, cents, kind: "tracker", sourceId: tracker.id });
  }
  return costs;
}
