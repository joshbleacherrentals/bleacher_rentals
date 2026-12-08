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
  partRows,
  savePartButton,
  searchBox,
  searchOwnParts,
  seedDriver,
  seedPart,
  seedZoneAndCategory,
  startCreateCategory,
  totalsRow,
} from "./helpers/partsFlow";

/**
 * The Parts Inventory page as an administrator (docs/specs/parts-inventory-page.md §8, S1 to S7).
 * Written, not run (project rule). Every name starts with "E2E Parts" and the specs search for it,
 * so the totals row counts only what they made.
 */
test.afterAll(async () => {
  await cleanupParts();
});

test.describe("Parts Inventory page (administrator)", () => {
  test("S1: adds a part and creates its category from the Category field", async ({ page }) => {
    const base = await seedZoneAndCategory("s1");
    const newCategory = `${PREFIX} New Category S1`;
    const description = `${PREFIX} Amazon Jacks S1`;

    await openPartsPage(page);
    await addPartButton(page).click();
    await chooseZone(page, base.zoneName);

    await startCreateCategory(page, newCategory);
    await expect(categoryNameField(page)).toHaveValue(newCategory);
    await page.getByRole("button", { name: "Add Category" }).click();
    await expect(partDialog(page).getByText(newCategory)).toBeVisible();

    await fillPartFields(page, { description, quantity: "2", unitCost: "134.60" });
    await expect(partDialog(page).getByTestId("part-total")).toHaveText("$269.20");
    await savePartButton(page).click();

    await searchOwnParts(page);
    const row = partRowWith(page, description);
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row).toContainText(newCategory);
    await expect(row).toContainText("$134.60");
    await expect(row).toContainText("$269.20");
    await expect(totalsRow(page)).toContainText("$269.20");

    await expect
      .poll(async () => (await findParts(description)).length, { timeout: 30_000 })
      .toBe(1);
    expect(await findCategories(newCategory)).toHaveLength(1);
  });

  test("S2: changes the quantity of a part, and its total and the totals follow", async ({
    page,
  }) => {
    const base = await seedZoneAndCategory("s2");
    const description = `${PREFIX} Jacks S2`;
    await seedPart({
      zoneId: base.zoneId,
      categoryId: base.categoryId,
      description,
      quantity: 2,
      unitCostCents: 13460,
    });

    await openPartsPage(page);
    await searchOwnParts(page);
    await partRowWith(page, description).click();
    await fillPartFields(page, { quantity: "3" });
    await expect(partDialog(page).getByTestId("part-total")).toHaveText("$403.80");
    await savePartButton(page).click();

    const row = partRowWith(page, description);
    await expect(row).toContainText("$403.80", { timeout: 30_000 });
    await expect(totalsRow(page).getByTestId("parts-total-quantity")).toHaveText("3");
  });

  test("S3: Delete Part asks first; Cancel keeps the part and Delete hides it", async ({
    page,
  }) => {
    const base = await seedZoneAndCategory("s3");
    const description = `${PREFIX} Jacks S3`;
    await seedPart({
      zoneId: base.zoneId,
      categoryId: base.categoryId,
      description,
      quantity: 1,
      unitCostCents: 5000,
    });

    await openPartsPage(page);
    await searchOwnParts(page);
    await partRowWith(page, description).click();
    await partDialog(page).getByRole("button", { name: "Delete Part" }).click();
    await expect(partDialog(page).getByText("Delete this part?")).toBeVisible();
    await partDialog(page).getByRole("button", { name: "Cancel" }).click();
    await expect(partDialog(page).locator("#part-quantity")).toBeVisible();
    await partDialog(page).getByRole("button", { name: "Cancel" }).click();
    await expect(partRowWith(page, description)).toBeVisible();

    await partRowWith(page, description).click();
    await partDialog(page).getByRole("button", { name: "Delete Part" }).click();
    await partDialog(page).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(partRowWith(page, description)).toHaveCount(0, { timeout: 30_000 });

    const [stored] = await findParts(description);
    expect(stored.deleted).toBe(true);
  });

  test("S4: the search finds a part by a word of its notes and by its driver, and says when nothing matches", async ({
    page,
  }) => {
    const base = await seedZoneAndCategory("s4");
    const driver = await seedDriver("Matt");
    await seedPart({
      zoneId: base.zoneId,
      categoryId: base.categoryId,
      description: `${PREFIX} Jacks S4`,
      quantity: 2,
      driverId: driver.id,
      notes: "Sent x2 to test on unit 27",
    });
    await seedPart({
      zoneId: base.zoneId,
      categoryId: base.categoryId,
      description: `${PREFIX} Tires S4`,
      quantity: 1,
    });

    await openPartsPage(page);
    await searchBox(page).fill(`${PREFIX} unit 27`);
    await expect(partRows(page)).toHaveCount(1, { timeout: 30_000 });
    await searchBox(page).fill(`${PREFIX} ${driver.name}`);
    await expect(partRows(page)).toHaveCount(1);
    await expect(partRows(page).first()).toContainText("Jacks");

    await searchBox(page).fill("nobody has this word");
    await expect(page.getByTestId("parts-empty")).toHaveText("No parts found.");
  });

  test("S5: the pencil beside Category renames a category, and the table shows the new name", async ({
    page,
  }) => {
    const base = await seedZoneAndCategory("s5");
    const description = `${PREFIX} Jacks S5`;
    const renamed = `${PREFIX} Renamed Category S5`;
    await seedPart({
      zoneId: base.zoneId,
      categoryId: base.categoryId,
      description,
      quantity: 1,
    });

    await openPartsPage(page);
    await searchOwnParts(page);
    await partRowWith(page, description).click();
    await partDialog(page).getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.getByText("Edit Category")).toBeVisible();
    await categoryNameField(page).fill(renamed);
    await page.getByRole("button", { name: "Save Changes" }).last().click();
    await partDialog(page).getByRole("button", { name: "Cancel" }).click();

    await expect(partRowWith(page, description)).toContainText(renamed, { timeout: 30_000 });
  });

  test("S6: a category name that exists in another case is refused with a message", async ({
    page,
  }) => {
    const base = await seedZoneAndCategory("s6");

    await openPartsPage(page);
    await addPartButton(page).click();
    await startCreateCategory(page, base.categoryName.toLowerCase());
    await page.getByRole("button", { name: "Add Category" }).click();

    await expect(page.getByRole("alert")).toContainText(
      `Already in the list as "${base.categoryName}"`,
    );
    expect(await findCategories(base.categoryName)).toHaveLength(1);
  });

  test("S7: a USD part and a CAD part give two cost lines, and a part with no unit cost adds a note", async ({
    page,
  }) => {
    const base = await seedZoneAndCategory("s7");
    await seedPart({
      zoneId: base.zoneId,
      categoryId: base.categoryId,
      description: `${PREFIX} Jacks USD S7`,
      quantity: 2,
      unitCostCents: 13460,
      currency: "USD",
    });
    await seedPart({
      zoneId: base.zoneId,
      categoryId: base.categoryId,
      description: `${PREFIX} Jacks CAD S7`,
      quantity: 3,
      unitCostCents: 4000,
      currency: "CAD",
    });
    await seedPart({
      zoneId: base.zoneId,
      categoryId: base.categoryId,
      description: `${PREFIX} Jacks no cost S7`,
      quantity: 4,
    });

    await openPartsPage(page);
    await searchOwnParts(page);
    await expect(partRows(page)).toHaveCount(3, { timeout: 30_000 });
    const lines = totalsRow(page).getByTestId("parts-total-cost");
    await expect(lines).toHaveText(["$269.20", "C$120.00"]);
    await expect(totalsRow(page).getByTestId("parts-total-quantity")).toHaveText("9");
    await expect(page.getByTestId("parts-total-note")).toHaveText(
      "1 part has no unit cost and is not in the cost total",
    );
  });
});
