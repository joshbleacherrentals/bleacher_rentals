import { db } from "@/components/providers/SystemProvider";

/**
 * The nine local queries behind Dashboard & Analytics. Each returns a compiled Kysely query with
 * its own row type; `useAnalyticsData` ties every one to its type with `expect<T>()`, so a change
 * to the local schema breaks the build here. The rules that turn the rows into figures are in
 * `../utils/buildAnalytics.ts`. docs/specs/dashboard-analytics-04-data-numbers.md §2.1.
 *
 * No query uses `db.fn`: the app's `db` is a bound proxy that strips its helper methods.
 */

export type RawAnalyticsRepair = {
  id: string;
  eventStart: string | null;
  status: string | null;
  currency: string | null;
  zoneUuid: string | null;
  vendorUuid: string | null;
  costCents: number | null;
};

/** The live repairs. */
export function buildAnalyticsRepairsQuery() {
  return db
    .selectFrom("MaintenanceEvents as me")
    .select([
      "me.id as id",
      "me.event_start as eventStart",
      "me.status as status",
      "me.currency as currency",
      "me.zone_uuid as zoneUuid",
      "me.vendor_uuid as vendorUuid",
      "me.cost_cents as costCents",
    ])
    .where("me.deleted", "=", 0)
    .compile();
}

export type RawAnalyticsService = {
  id: string;
  repairId: string | null;
  bleacherUuid: string | null;
  categoryUuid: string | null;
  laborCents: number | null;
  partsCents: number | null;
  taxCents: number | null;
  freightCents: number | null;
  creditCardFeeCents: number | null;
  welding: number | null;
};

/** The live services of the live repairs. */
export function buildAnalyticsServicesQuery() {
  return db
    .selectFrom("MaintenanceLineItems as li")
    .innerJoin("MaintenanceEvents as me", "me.id", "li.maintenance_event_uuid")
    .select([
      "li.id as id",
      "li.maintenance_event_uuid as repairId",
      "li.bleacher_uuid as bleacherUuid",
      "li.damage_category_uuid as categoryUuid",
      "li.labor_cents as laborCents",
      "li.parts_cents as partsCents",
      "li.tax_cents as taxCents",
      "li.freight_cents as freightCents",
      "li.credit_card_fee_cents as creditCardFeeCents",
      "li.welding as welding",
    ])
    .where("li.deleted", "=", 0)
    .where("me.deleted", "=", 0)
    .compile();
}

export type RawAnalyticsRepairBleacher = {
  bleacherUuid: string | null;
  repairId: string | null;
};

/** The bleachers of the live repairs, from the junction (D36). */
export function buildAnalyticsRepairBleachersQuery() {
  return db
    .selectFrom("BleacherMaintEvents as bme")
    .innerJoin("MaintenanceEvents as me", "me.id", "bme.maintenance_event_uuid")
    .select(["bme.bleacher_uuid as bleacherUuid", "bme.maintenance_event_uuid as repairId"])
    .where("me.deleted", "=", 0)
    .compile();
}

export type RawAnalyticsBleacher = {
  id: string;
  zoneUuid: string | null;
  modelNumber: string | null;
};

/**
 * The live bleachers (D13). `modelNumber` is the name of the model the bleacher points to
 * (`BleacherModels`), null when it has none or the model is not on this device
 * (docs/specs/bleacher-models-and-asset-value.md §3.6 and §9).
 */
export function buildAnalyticsBleachersQuery() {
  return db
    .selectFrom("Bleachers as b")
    .leftJoin("BleacherModels as m", "m.id", "b.model_uuid")
    .select(["b.id as id", "b.zone_uuid as zoneUuid", "m.name as modelNumber"])
    .where("b.deleted", "=", 0)
    .compile();
}

export type RawAnalyticsZone = { id: string; name: string | null };

/** Every zone (D19). */
export function buildAnalyticsZonesQuery() {
  return db.selectFrom("Zones as z").select(["z.id as id", "z.display_name as name"]).compile();
}

export type RawAnalyticsVendor = { id: string; name: string | null };

/** Every vendor, active or not (D23). */
export function buildAnalyticsVendorsQuery() {
  return db.selectFrom("Vendors as v").select(["v.id as id", "v.display_name as name"]).compile();
}

export type RawAnalyticsCategory = { id: string; name: string | null; isActive: number | null };

/** Every damage category, with its flag (D21). */
export function buildAnalyticsCategoriesQuery() {
  return db
    .selectFrom("DamageCategories as c")
    .select(["c.id as id", "c.name as name", "c.is_active as isActive"])
    .compile();
}

export type RawAnalyticsBudget = {
  year: number | null;
  currency: string | null;
  amountCents: number | null;
};

/** Every yearly budget (D18). */
export function buildAnalyticsBudgetsQuery() {
  return db
    .selectFrom("MaintenanceBudgets as mb")
    .select(["mb.year as year", "mb.currency as currency", "mb.amount_cents as amountCents"])
    .compile();
}

export type RawAnalyticsDamageReport = {
  id: string;
  bleacherUuid: string | null;
  // The four columns of the severity rule (spec 07, D47); `buildAnalyticsInputs` turns them into
  // `isMajor`.
  seatDamage: string | null;
  haulDamage: string | null;
  isSafeToSit: number | null;
  isSafeToHaul: number | null;
};

/**
 * The open damage reports (spec 06, D46): not deleted, not resolved, and with the photos uploaded,
 * as the Damage Reports page shows them. A report that a repair holds, or that a driver marked
 * fixed, is still open. The live-bleacher check is made in `buildAnalytics` (D45). The severity
 * columns are read for Bleachers Ready (spec 07).
 */
export function buildAnalyticsDamageReportsQuery() {
  return db
    .selectFrom("DamageReports as dr")
    .select([
      "dr.id as id",
      "dr.bleacher_uuid as bleacherUuid",
      "dr.seat_damage as seatDamage",
      "dr.haul_damage as haulDamage",
      "dr.is_safe_to_sit as isSafeToSit",
      "dr.is_safe_to_haul as isSafeToHaul",
    ])
    .where("dr.deleted", "=", 0)
    .where("dr.resolved_at", "is", null)
    .where("dr.photos_uploaded", "=", 1)
    .compile();
}
