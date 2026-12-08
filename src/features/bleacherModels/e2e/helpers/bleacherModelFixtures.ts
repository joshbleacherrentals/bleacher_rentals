import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

/**
 * Fixtures and page steps for the Assets > Bleachers scenarios on models and the asset value.
 * Spec: docs/specs/bleacher-models-and-asset-value.md §10.
 *
 * The service-role client seeds below the UI (a bleacher, a model that already exists, a bleacher
 * that already has both) and removes everything it made: a model cannot be deleted from the app,
 * so `cleanup` is the only thing that removes the models these scenarios add.
 */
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

export type ModelFixture = {
  bleacher: { uuid: string; number: number };
  /** Every model this fixture makes, and every one a scenario adds, starts with this. */
  prefix: string;
  /** `E2E-MDL-<tag>-<label>`: a name nothing else uses. */
  modelName: (label: string) => string;
  /** The models whose name starts with the prefix, as the database holds them. */
  models: () => Promise<{ id: string; name: string }[]>;
  /** The bleacher's model and value, as the database holds them. */
  stored: () => Promise<{ model_uuid: string | null; asset_value_cents: number | null }>;
  /** Makes a model that already exists in the list. */
  createModel: (name: string) => Promise<string>;
  cleanup: () => Promise<void>;
};

/**
 * One bleacher with no model and no value (bleacher_number is a smallint, so it is namespaced high
 * and clear of the real fleet). `withModelAndValue` gives it a model and $64,000.50 as well.
 */
export async function seedBleacherForModels(
  options: { withModelAndValue?: boolean } = {},
): Promise<ModelFixture> {
  const supabase = adminClient();
  const tag = randomUUID().slice(0, 8);
  const prefix = `E2E-MDL-${tag}`;
  const number = 30000 + Math.floor(Math.random() * 2000);

  let modelId: string | null = null;
  if (options.withModelAndValue) {
    const model = await supabase
      .from("BleacherModels")
      .insert({ name: `${prefix}-SEEDED` })
      .select("id")
      .single();
    if (model.error || !model.data) {
      throw new Error(`fixture model seed failed: ${model.error?.message}`);
    }
    modelId = model.data.id as string;
  }

  const bleacher = await supabase
    .from("Bleachers")
    .insert({
      bleacher_number: number,
      bleacher_rows: 5,
      bleacher_seats: 50,
      ...(modelId ? { model_uuid: modelId, asset_value_cents: 6400050 } : {}),
    })
    .select("id")
    .single();
  if (bleacher.error || !bleacher.data) {
    throw new Error(`fixture bleacher seed failed: ${bleacher.error?.message}`);
  }
  const uuid = bleacher.data.id as string;

  return {
    bleacher: { uuid, number },
    prefix,
    modelName: (label) => `${prefix}-${label}`,
    models: async () => {
      const res = await supabase
        .from("BleacherModels")
        .select("id, name")
        .like("name", `${prefix}%`);
      return (res.data ?? []) as { id: string; name: string }[];
    },
    stored: async () => {
      const res = await supabase
        .from("Bleachers")
        .select("model_uuid, asset_value_cents")
        .eq("id", uuid)
        .single();
      if (res.error || !res.data) throw new Error(`fixture read failed: ${res.error?.message}`);
      return res.data as { model_uuid: string | null; asset_value_cents: number | null };
    },
    createModel: async (name) => {
      const res = await supabase.from("BleacherModels").insert({ name }).select("id").single();
      if (res.error || !res.data) throw new Error(`fixture model failed: ${res.error?.message}`);
      return res.data.id as string;
    },
    cleanup: async () => {
      await supabase.from("Bleachers").delete().eq("id", uuid);
      await supabase.from("BleacherModels").delete().like("name", `${prefix}%`);
    },
  };
}

/** Opens the edit sheet of the fixture's bleacher and waits until it has loaded. */
export async function openEditSheet(page: Page, number: number) {
  await page.goto(`/assets/bleachers?edit=${number}`);
  await expect(page.getByRole("heading", { name: `Bleacher #${number}` })).toBeVisible({
    timeout: 30_000,
  });
}

/** The Model field of the open sheet. */
export const modelField = (page: Page) => page.locator('[data-field="model"]');
/** The Asset Value input of the open sheet. */
export const assetValueInput = (page: Page) => page.locator('input[data-field="asset-value"]');
export const addModelButton = (page: Page) => page.getByTestId("add-model-button");

/** + Add model, type the name, Add: the model is added to the list and chosen. */
export async function addModel(page: Page, name: string) {
  await addModelButton(page).click();
  const row = page.getByTestId("add-model-row");
  await row.getByLabel("New model name").fill(name);
  await row.getByRole("button", { name: "Add", exact: true }).click();
}

/** The row of the table for a bleacher number. */
export const tableRow = (page: Page, number: number) =>
  page.locator("tr").filter({ has: page.getByRole("cell", { name: String(number), exact: true }) });
