import { test, expect } from "@playwright/test";
import {
  PREFIX,
  addPartButton,
  categoryNameField,
  chooseZone,
  cleanupParts,
  fillPartFields,
  findCategories,
  findParts,
  openPartsPage,
  partDialog,
  partRowWith,
  savePartButton,
  searchOwnParts,
  seedZoneAndCategory,
  startCreateCategory,
} from "./helpers/partsFlow";

/**
 * The Parts Inventory page as a maintainer: the same as S1 of the administrator (§8, S8). Written,
 * not run (project rule; the maintainer project exists only when E2E_MAINTAINER_EMAIL does).
 */
test.afterAll(async () => {
  await cleanupParts();
});

test.describe("Parts Inventory page (maintainer)", () => {
  test("S8: adds a part and creates its category from the Category field", async ({ page }) => {
    const base = await seedZoneAndCategory("s8");
    const newCategory = `${PREFIX} New Category S8`;
    const description = `${PREFIX} Amazon Jacks S8`;

    await openPartsPage(page);
    await addPartButton(page).click();
    await chooseZone(page, base.zoneName);

    await startCreateCategory(page, newCategory);
    await expect(categoryNameField(page)).toHaveValue(newCategory);
    await page.getByRole("button", { name: "Add Category" }).click();
    await expect(partDialog(page).getByText(newCategory)).toBeVisible();

    await fillPartFields(page, { description, quantity: "2", unitCost: "134.60" });
    await savePartButton(page).click();

    await searchOwnParts(page);
    const row = partRowWith(page, description);
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row).toContainText("$269.20");

    await expect
      .poll(async () => (await findParts(description)).length, { timeout: 30_000 })
      .toBe(1);
    expect(await findCategories(newCategory)).toHaveLength(1);
  });
});
