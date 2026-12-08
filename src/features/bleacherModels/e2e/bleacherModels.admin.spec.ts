import { test, expect } from "@playwright/test";
import {
  addModel,
  assetValueInput,
  modelField,
  openEditSheet,
  seedBleacherForModels,
  tableRow,
  type ModelFixture,
} from "./helpers/bleacherModelFixtures";

/**
 * Assets > Bleachers: the list of models and the asset value, as an admin.
 * Spec: docs/specs/bleacher-models-and-asset-value.md §10 (S1, S2, S3).
 */
test.describe("Bleacher models and asset value (admin)", () => {
  let fixture: ModelFixture | null = null;

  test.afterEach(async () => {
    await fixture?.cleanup();
    fixture = null;
  });

  test("S1: adds a model from the sheet, saves a value with cents, and shows both", async ({
    page,
  }) => {
    fixture = await seedBleacherForModels();
    const { number } = fixture.bleacher;
    const name = fixture.modelName("NEW");

    await openEditSheet(page, number);
    await addModel(page, name);
    await expect(modelField(page)).toContainText(name);
    await assetValueInput(page).fill("64000.50");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/assets\/bleachers$/);

    const row = tableRow(page, number);
    await expect(row.locator('td[data-field="model"]')).toHaveText(name, { timeout: 30_000 });
    await expect(row.locator('td[data-field="asset-value"]')).toHaveText("$64,000.50");

    await openEditSheet(page, number);
    await expect(modelField(page)).toContainText(name);
    await expect(assetValueInput(page)).toHaveValue("64000.50");

    const stored = await fixture.stored();
    expect(stored.asset_value_cents).toBe(6400050);
    expect(stored.model_uuid).not.toBeNull();
  });

  test("S2: a name that differs only by case, spaces and hyphens is refused and adds nothing", async ({
    page,
  }) => {
    fixture = await seedBleacherForModels();
    const existing = fixture.modelName("X1");
    await fixture.createModel(existing);

    await openEditSheet(page, fixture.bleacher.number);
    // "E2E-MDL-<tag>-X1" written with other case, spaces and no hyphens.
    await addModel(page, existing.replace(/-/g, " ").toLowerCase());

    await expect(page.getByTestId("add-model-message")).toHaveText(
      `Already in the list as "${existing}"`,
    );
    expect(await fixture.models()).toHaveLength(1);
  });

  test("S3: a value with three decimals, or with a dollar sign, stops the Save with a message", async ({
    page,
  }) => {
    fixture = await seedBleacherForModels();
    await openEditSheet(page, fixture.bleacher.number);

    for (const bad of ["64000.505", "$64,000"]) {
      await assetValueInput(page).fill(bad);
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText(/Asset Value: type dollars and cents/).first()).toBeVisible();
      await expect(page).toHaveURL(/edit=/);
    }
    expect((await fixture.stored()).asset_value_cents).toBeNull();
  });
});
