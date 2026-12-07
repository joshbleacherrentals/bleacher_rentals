import { expect, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

/**
 * Helpers of the Parts Inventory page specs (docs/specs/parts-inventory-page.md §8). The UI is what
 * the specs click; the service-role client seeds zones, drivers, categories and parts, proves a
 * write landed in Postgres (a write the server refuses still looks done on the client until the
 * next sync) and removes what the specs made. The page reads from PowerSync, so a seeded row
 * arrives a moment after the page opens. Every name starts with PREFIX, so the specs search for it
 * and the totals row counts only their own parts, whatever else the database holds.
 */
export const PREFIX = "E2E Parts";

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY for e2e fixture seeding",
    );
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export type SeededBase = {
  zoneId: string;
  zoneName: string;
  categoryId: string;
  categoryName: string;
};

/** A zone and a category, straight into the database. */
export async function seedZoneAndCategory(label: string): Promise<SeededBase> {
  const supabase = adminClient();
  const zoneName = `${PREFIX} Zone ${label}`;
  const categoryName = `${PREFIX} Category ${label}`;
  const zoneId = randomUUID();
  const categoryId = randomUUID();
  const zone = await supabase.from("Zones").insert({ id: zoneId, display_name: zoneName });
  if (zone.error) throw new Error(`seed zone failed: ${zone.error.message}`);
  const category = await supabase
    .from("PartCategories")
    .insert({ id: categoryId, name: categoryName });
  if (category.error) throw new Error(`seed category failed: ${category.error.message}`);
  return { zoneId, zoneName, categoryId, categoryName };
}

/** An active driver (and the user that gives it a name), straight into the database. */
export async function seedDriver(firstName: string): Promise<{ id: string; name: string }> {
  const supabase = adminClient();
  const userId = randomUUID();
  const driverId = randomUUID();
  const lastName = PREFIX;
  const user = await supabase.from("Users").insert({
    id: userId,
    first_name: firstName,
    last_name: lastName,
    email: `e2e-parts-${userId}@example.test`,
    clerk_user_id: `e2e_parts_${userId}`,
  });
  if (user.error) throw new Error(`seed user failed: ${user.error.message}`);
  const driver = await supabase
    .from("Drivers")
    .insert({ id: driverId, user_uuid: userId, is_active: true });
  if (driver.error) throw new Error(`seed driver failed: ${driver.error.message}`);
  return { id: driverId, name: `${firstName} ${lastName}` };
}

export type SeedPart = {
  zoneId: string;
  categoryId: string;
  description: string;
  quantity: number;
  unitCostCents?: number | null;
  currency?: "USD" | "CAD";
  driverId?: string | null;
  notes?: string | null;
};

/** A part straight into the database. */
export async function seedPart(input: SeedPart): Promise<string> {
  const id = randomUUID();
  const { error } = await adminClient()
    .from("PartsInventory")
    .insert({
      id,
      zone_uuid: input.zoneId,
      part_category_uuid: input.categoryId,
      part_description: input.description,
      quantity: input.quantity,
      unit_cost_cents: input.unitCostCents ?? null,
      currency: input.currency ?? "USD",
      driver_uuid: input.driverId ?? null,
      notes: input.notes ?? null,
    });
  if (error) throw new Error(`seed part failed: ${error.message}`);
  return id;
}

export async function findParts(descriptionPrefix: string) {
  const { data, error } = await adminClient()
    .from("PartsInventory")
    .select(
      "id, part_description, quantity, unit_cost_cents, currency, deleted, part_category_uuid",
    )
    .like("part_description", `${descriptionPrefix}%`);
  if (error) throw new Error(`read parts failed: ${error.message}`);
  return data ?? [];
}

export async function findCategories(name: string) {
  const { data, error } = await adminClient()
    .from("PartCategories")
    .select("id, name, is_active")
    .ilike("name", name);
  if (error) throw new Error(`read categories failed: ${error.message}`);
  return data ?? [];
}

/** Removes everything the specs made: parts, drivers, their users, categories and zones. */
export async function cleanupParts(): Promise<void> {
  const supabase = adminClient();
  await supabase.from("PartsInventory").delete().like("part_description", `${PREFIX}%`);
  const users = await supabase.from("Users").select("id").eq("last_name", PREFIX);
  const userIds = (users.data ?? []).map((u) => u.id as string);
  if (userIds.length > 0) {
    await supabase
      .from("PartsInventory")
      .delete()
      .in(
        "driver_uuid",
        ((await supabase.from("Drivers").select("id").in("user_uuid", userIds)).data ?? []).map(
          (d) => d.id as string,
        ),
      );
    await supabase.from("Drivers").delete().in("user_uuid", userIds);
    await supabase.from("Users").delete().in("id", userIds);
  }
  const categories = await supabase.from("PartCategories").select("id").like("name", `${PREFIX}%`);
  const categoryIds = (categories.data ?? []).map((c) => c.id as string);
  if (categoryIds.length > 0) {
    await supabase.from("PartsInventory").delete().in("part_category_uuid", categoryIds);
    await supabase.from("PartCategories").delete().in("id", categoryIds);
  }
  const zones = await supabase.from("Zones").select("id").like("display_name", `${PREFIX}%`);
  const zoneIds = (zones.data ?? []).map((z) => z.id as string);
  if (zoneIds.length > 0) {
    await supabase.from("PartsInventory").delete().in("zone_uuid", zoneIds);
    await supabase.from("Zones").delete().in("id", zoneIds);
  }
}

export async function openPartsPage(page: Page) {
  await page.goto("/parts-inventory");
  await expect(page.getByRole("heading", { name: "Parts Inventory" })).toBeVisible({
    timeout: 30_000,
  });
}

export const addPartButton = (page: Page) => page.getByRole("button", { name: "Add part" });
export const searchBox = (page: Page) => page.getByLabel("Search parts");
export const partRows = (page: Page) => page.getByTestId("part-row");
export const partRowWith = (page: Page, text: string | RegExp) =>
  partRows(page).filter({ hasText: text });
export const partDialog = (page: Page) => page.getByRole("dialog").first();
export const totalsRow = (page: Page) => page.getByTestId("parts-totals");

/** Narrows the list to the specs' own parts, so the totals row counts only them. */
export async function searchOwnParts(page: Page) {
  await searchBox(page).fill(PREFIX);
}

/** Picks a zone in the part window. */
export async function chooseZone(page: Page, zoneName: string) {
  await partDialog(page).getByText("Select zone").click();
  await page.getByRole("option", { name: zoneName }).click();
}

/** Picks an existing category in the part window. */
export async function chooseCategory(page: Page, categoryName: string) {
  await partDialog(page).getByText("Select category...").click();
  await page.getByPlaceholder("Search categories...").fill(categoryName);
  await page.getByText(categoryName, { exact: true }).last().click();
}

/** "+ Create Category" with a name typed in the list's search: opens the small window. */
export async function startCreateCategory(page: Page, typed: string) {
  await partDialog(page).getByText("Select category...").click();
  await page.getByPlaceholder("Search categories...").fill(typed);
  await page.getByText("+ Create Category").click();
}

export const categoryNameField = (page: Page): Locator => page.locator("#part-category-name");

export async function fillPartFields(
  page: Page,
  f: {
    description?: string;
    quantity?: string;
    unitCost?: string;
    currency?: "USD" | "CAD";
    notes?: string;
  },
) {
  const dialog = partDialog(page);
  if (f.description !== undefined) await dialog.locator("#part-description").fill(f.description);
  if (f.quantity !== undefined) await dialog.locator("#part-quantity").fill(f.quantity);
  if (f.currency !== undefined) await dialog.locator("#part-currency").selectOption(f.currency);
  if (f.unitCost !== undefined) await dialog.locator("#part-unit-cost").fill(f.unitCost);
  if (f.notes !== undefined) await dialog.locator("#part-notes").fill(f.notes);
}

export const savePartButton = (page: Page) => partDialog(page).getByTestId("part-save");
