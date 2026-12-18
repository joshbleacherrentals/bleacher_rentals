"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import type { RoiBleacher } from "../utils/gpsCosts";
import { repairCosts, type RoiRepairLineRow, type RoiRepairRow } from "../utils/repairCosts";
import { roiCostLabels, type RoiDriverNameRow, type RoiVendorRow } from "../utils/roiCostLabels";
import {
  trackerCosts,
  type RoiCost,
  type RoiDriverRow,
  type RoiPayRangeRow,
  type RoiTrackerRow,
} from "../utils/trackerCosts";

/**
 * The eight local queries behind the costs of the ROI tab, and the work tracker and repair costs
 * worked out from them. docs/specs/accountant-roi-03-costs.md §2.1 and §2.4, and
 * docs/specs/accountant-roi-07-breakdown.md §2.3 (the names of drivers and vendors, and the name and
 * vendor of a repair, which the modal shows).
 *
 * Nothing here depends on the date range: GPS depends on it and comes from `gpsCents` (spec 04), so
 * choosing another range never runs `trackerCosts` or `repairCosts` again. The queries are PowerSync
 * watchers, so an edited work tracker or a new pay band changes the costs at once. Every read goes
 * through `db`, never `supabase.from(...)`.
 *
 * The builders are exported for the SQL test.
 */

/**
 * R8: completed work trackers, except those of the type Repair / Maintenance: their pay is already
 * inside the repair (docs/specs/repair-work-tracker.md §4.1, D6). The type is a left join on
 * `WorkTrackerTypes`, soft-deleted rows included, so a tracker with no type, or whose type row is
 * missing, still counts.
 */
export function buildRoiTrackersQuery() {
  return db
    .selectFrom("WorkTrackers")
    .leftJoin("WorkTrackerTypes as t", "t.id", "WorkTrackers.work_tracker_type_uuid")
    .select([
      "WorkTrackers.id as id",
      "WorkTrackers.date as date",
      "WorkTrackers.pay_cents as pay_cents",
      "WorkTrackers.bleacher_uuid as bleacher_uuid",
      "WorkTrackers.actual_bleacher_uuid as actual_bleacher_uuid",
      "WorkTrackers.driver_uuid as driver_uuid",
      "WorkTrackers.distance_meters as distance_meters",
      "WorkTrackers.drive_minutes as drive_minutes",
    ])
    .where("WorkTrackers.status", "=", "completed")
    .where((eb) => eb.or([eb("t.code", "is", null), eb("t.code", "<>", "repair_maintenance")]));
}

/** Every driver, the inactive ones too: a finished driver's old trackers still cost money. */
export function buildRoiDriversQuery() {
  return db.selectFrom("Drivers").select(["id", "pay_rate_cents", "pay_currency", "pay_per_unit"]);
}

export function buildRoiPayRangesQuery() {
  return db
    .selectFrom("DriverPayRanges")
    .select(["id", "driver_uuid", "min_value", "max_value", "rate"]);
}

/** D11: every repair that is not deleted, whatever its status. */
export function buildRoiRepairsQuery() {
  return db
    .selectFrom("MaintenanceEvents")
    .select(["id", "event_start", "currency", "event_name", "vendor_uuid"])
    .where("deleted", "=", 0);
}

/**
 * The name of each driver, for the description of a work tracker. A driver with no `Users` row has no
 * name row here and is "Unknown driver" in the modal; the inactive drivers are here too.
 */
export function buildRoiDriverNamesQuery() {
  return db
    .selectFrom("Drivers as d")
    .innerJoin("Users as u", "u.id", "d.user_uuid")
    .select(["d.id as id", "u.first_name as first_name", "u.last_name as last_name"]);
}

/** Every vendor, deleted or inactive ones too: a repair of the past can still name one. */
export function buildRoiVendorsQuery() {
  return db.selectFrom("Vendors").select(["id", "display_name"]);
}

/** One row per service that is not deleted: the cost of a repair is the sum of its services. */
export function buildRoiRepairLinesQuery() {
  return db
    .selectFrom("MaintenanceLineItems")
    .select([
      "maintenance_event_uuid",
      "bleacher_uuid",
      "labor_cents",
      "parts_cents",
      "tax_cents",
      "freight_cents",
      "credit_card_fee_cents",
    ])
    .where("deleted", "=", 0);
}

/** D13: every live bleacher, with or without GPS. */
export function buildRoiBleachersQuery() {
  return db
    .selectFrom("Bleachers")
    .select(["id", "bleacher_number", "linxup_device_id", "created_at"])
    .where("deleted", "=", 0);
}

export function useRoiCostData(): {
  /** Work tracker and repair costs; GPS depends on the range and comes from `gpsCents`. */
  costs: RoiCost[] | undefined; // undefined while loading or after an error
  /** Every live bleacher (D13). */
  bleachers: RoiBleacher[] | undefined;
  /** The description of each work tracker and repair by its id, for the modal (spec 07, D38). */
  labels: Map<string, string> | undefined;
  isLoading: boolean;
  error: Error | undefined;
} {
  const trackersCompiled = useMemo(() => buildRoiTrackersQuery().compile(), []);
  const driversCompiled = useMemo(() => buildRoiDriversQuery().compile(), []);
  const rangesCompiled = useMemo(() => buildRoiPayRangesQuery().compile(), []);
  const repairsCompiled = useMemo(() => buildRoiRepairsQuery().compile(), []);
  const linesCompiled = useMemo(() => buildRoiRepairLinesQuery().compile(), []);
  const bleachersCompiled = useMemo(() => buildRoiBleachersQuery().compile(), []);
  const driverNamesCompiled = useMemo(() => buildRoiDriverNamesQuery().compile(), []);
  const vendorsCompiled = useMemo(() => buildRoiVendorsQuery().compile(), []);

  const trackers = useTypedQuery(trackersCompiled, expect<RoiTrackerRow>());
  const drivers = useTypedQuery(driversCompiled, expect<RoiDriverRow>());
  const ranges = useTypedQuery(rangesCompiled, expect<RoiPayRangeRow>());
  const repairs = useTypedQuery(repairsCompiled, expect<RoiRepairRow>());
  const lines = useTypedQuery(linesCompiled, expect<RoiRepairLineRow>());
  const bleachers = useTypedQuery(bleachersCompiled, expect<RoiBleacher>());
  const driverNames = useTypedQuery(driverNamesCompiled, expect<RoiDriverNameRow>());
  const vendors = useTypedQuery(vendorsCompiled, expect<RoiVendorRow>());

  const isLoading =
    trackers.isLoading ||
    drivers.isLoading ||
    ranges.isLoading ||
    repairs.isLoading ||
    lines.isLoading ||
    bleachers.isLoading ||
    driverNames.isLoading ||
    vendors.isLoading;
  const error =
    trackers.error ??
    drivers.error ??
    ranges.error ??
    repairs.error ??
    lines.error ??
    bleachers.error ??
    driverNames.error ??
    vendors.error;

  const costs = useMemo(() => {
    if (isLoading || error) return undefined;
    return [
      ...trackerCosts(trackers.data, drivers.data, ranges.data),
      ...repairCosts(repairs.data, lines.data),
    ];
  }, [isLoading, error, trackers.data, drivers.data, ranges.data, repairs.data, lines.data]);

  const labels = useMemo(() => {
    if (isLoading || error) return undefined;
    return roiCostLabels({
      trackers: trackers.data,
      drivers: driverNames.data,
      repairs: repairs.data,
      vendors: vendors.data,
    });
  }, [isLoading, error, trackers.data, driverNames.data, repairs.data, vendors.data]);

  return {
    costs,
    bleachers: isLoading || error ? undefined : bleachers.data,
    labels,
    isLoading,
    error,
  };
}
