import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";
import type { PartWrite } from "../utils/partForm";

// docs/specs/parts-inventory-page.md §4. Local-first: every write goes to the local PowerSync
// database and is uploaded from there. The database lets only an administrator and a maintainer read
// or write these tables, and has no delete policy: a part is hidden with `deleted`, never removed.

/**
 * Every part that is not deleted, with the names of its zone, driver and category. Left joins, so a
 * part whose zone, driver or category has not synced to this device yet still appears, with nothing
 * in that cell. Booleans are 0/1 in the local database.
 */
export function buildPartsQuery() {
  return db
    .selectFrom("PartsInventory as p")
    .leftJoin("Zones as z", "z.id", "p.zone_uuid")
    .leftJoin("Drivers as d", "d.id", "p.driver_uuid")
    .leftJoin("Users as u", "u.id", "d.user_uuid")
    .leftJoin("PartCategories as c", "c.id", "p.part_category_uuid")
    .where("p.deleted", "=", 0)
    .select([
      "p.id as id",
      "p.zone_uuid as zoneId",
      "z.display_name as zoneName",
      "p.driver_uuid as driverId",
      "u.first_name as driverFirstName",
      "u.last_name as driverLastName",
      "u.id as driverUserId",
      "p.part_category_uuid as categoryId",
      "c.name as categoryName",
      "p.part_description as description",
      "p.quantity as quantity",
      "p.unit_cost_cents as unitCostCents",
      "p.currency as currency",
      "p.notes as notes",
      "p.created_at as createdAt",
    ])
    .compile();
}

/** Every zone with its name; the window puts them in order. */
export function buildZonesQuery() {
  return db.selectFrom("Zones as z").select(["z.id as id", "z.display_name as name"]).compile();
}

/** The active drivers that have a user, with the user's name (D6). */
export function buildDriversQuery() {
  return db
    .selectFrom("Drivers as d")
    .innerJoin("Users as u", "u.id", "d.user_uuid")
    .where("d.is_active", "=", 1)
    .select(["d.id as id", "u.first_name as firstName", "u.last_name as lastName"])
    .compile();
}

/** Adds a live part (`deleted` 0) with a new id. The fields are already checked and read. */
export async function createPart(write: PartWrite): Promise<string> {
  const id = crypto.randomUUID();
  await typedExecute(
    db
      .insertInto("PartsInventory")
      .values({
        id,
        created_at: new Date().toISOString(),
        zone_uuid: write.zoneId,
        driver_uuid: write.driverId,
        part_category_uuid: write.categoryId,
        part_description: write.description,
        quantity: write.quantity,
        unit_cost_cents: write.unitCostCents,
        currency: write.currency,
        notes: write.notes,
        deleted: 0,
      })
      .compile(),
  );
  return id;
}

/** Changes the eight fields of the form; the id, the time it was added and `deleted` stay. */
export async function updatePart(id: string, write: PartWrite): Promise<void> {
  await typedExecute(
    db
      .updateTable("PartsInventory")
      .set({
        zone_uuid: write.zoneId,
        driver_uuid: write.driverId,
        part_category_uuid: write.categoryId,
        part_description: write.description,
        quantity: write.quantity,
        unit_cost_cents: write.unitCostCents,
        currency: write.currency,
        notes: write.notes,
      })
      .where("id", "=", id)
      .compile(),
  );
}

/** Hides a part (D5). The row stays: only a developer can bring it back, in the database. */
export async function deletePart(id: string): Promise<void> {
  await typedExecute(
    db.updateTable("PartsInventory").set({ deleted: 1 }).where("id", "=", id).compile(),
  );
}
