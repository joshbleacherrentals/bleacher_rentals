import { test, expect } from "@playwright/test";
import {
  addModelButton,
  assetValueInput,
  modelField,
  openEditSheet,
  seedBleacherForModels,
  tableRow,
  type ModelFixture,
} from "./helpers/bleacherModelFixtures";

/**
 * Assets > Bleachers: the model and the asset value, as an account manager: both are shown, and
 * nothing can be changed. Spec: docs/specs/bleacher-models-and-asset-value.md §10 (S5).
 */
test.describe("Bleacher models and asset value (account manager)", () => {
  let fixture: ModelFixture | null = null;

  test.afterEach(async () => {
    await fixture?.cleanup();
    fixture = null;
  });

  test("S5: sees the model and the value in the table and the sheet, both disabled, no + button", async ({
    page,
  }) => {
    fixture = await seedBleacherForModels({ withModelAndValue: true });
    const { number } = fixture.bleacher;

    await openEditSheet(page, number);
    await expect(modelField(page)).toContainText(fixture.modelName("SEEDED"));
    await expect(assetValueInput(page)).toHaveValue("64000.50");
    await expect(assetValueInput(page)).toBeDisabled();
    await expect(addModelButton(page)).toHaveCount(0);

    await page.goto("/assets/bleachers");
    const row = tableRow(page, number);
    await expect(row.locator('td[data-field="model"]')).toHaveText(fixture.modelName("SEEDED"), {
      timeout: 30_000,
    });
    await expect(row.locator('td[data-field="asset-value"]')).toHaveText("$64,000.50");
  });
});
