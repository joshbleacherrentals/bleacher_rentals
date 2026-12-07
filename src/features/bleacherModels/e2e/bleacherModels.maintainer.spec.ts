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
 * Assets > Bleachers: the list of models and the asset value, as a maintainer.
 * Spec: docs/specs/bleacher-models-and-asset-value.md §10 (S4).
 */
test.describe("Bleacher models and asset value (maintainer)", () => {
  let fixture: ModelFixture | null = null;

  test.afterEach(async () => {
    await fixture?.cleanup();
    fixture = null;
  });

  test("S4: adds a model from the sheet, saves a value with cents, and shows both", async ({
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
});
