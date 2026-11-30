import { test, expect, type Page } from "@playwright/test";
import {
  cleanupHstOffices,
  createHstOffice,
  officeHst,
  type HstOffice,
} from "../../quotesAndBookings/e2e/helpers/hstNumberFixtures";

/**
 * S1 to S3 of docs/specs/sales-office-hst-number.md §7: the HST number in the sales office form,
 * as an admin (only an admin writes an office).
 *
 * Written, not run locally (standing instruction: no Playwright runs on this machine; and the E2E
 * admin user has no `Users` row locally, so the admin project cannot run here at all).
 */

const LOAD = { timeout: 60_000 };

async function openEdit(page: Page, office: HstOffice) {
  await page.goto("/sales-offices");
  const row = page.locator("tr", { hasText: office.name });
  await expect(row).toBeVisible(LOAD);
  await row.getByTitle("Edit").click();
  await expect(page.getByRole("heading", { name: "Edit Sales Office" })).toBeVisible();
}

test.describe("Sales office HST number (admin)", () => {
  let office: HstOffice;

  test.beforeEach(async () => {
    office = await createHstOffice({ currency: "CAD", hstNumber: null });
  });

  test.afterEach(async () => {
    await cleanupHstOffices([office]);
  });

  test("S1: the field comes after Phone, shows what is typed in capitals, and saves it", async ({
    page,
  }) => {
    await openEdit(page, office);

    // After Phone in the form.
    const labels = await page.locator("label").allInnerTexts();
    expect(labels.findIndex((t) => t.startsWith("Phone"))).toBeGreaterThanOrEqual(0);
    expect(labels.findIndex((t) => t.startsWith("HST Number"))).toBe(
      labels.findIndex((t) => t.startsWith("Phone")) + 1,
    );

    await page.locator("#hst").fill("123456789rt0001");
    await expect(page.locator("#hst")).toHaveValue("123456789RT0001");
    await page.getByRole("button", { name: "Save Changes" }).click();

    await expect.poll(() => officeHst(office.officeId), LOAD).toBe("123456789RT0001");

    await openEdit(page, office);
    await expect(page.locator("#hst")).toHaveValue("123456789RT0001");
  });

  test("S2: an incomplete number is refused with a toast and nothing is written", async ({
    page,
  }) => {
    await openEdit(page, office);
    await page.locator("#hst").fill("12345");
    await page.getByRole("button", { name: "Save Changes" }).click();

    await expect(page.getByText("Invalid HST number")).toBeVisible();
    // The form is still open, and the database was not touched.
    await expect(page.getByRole("heading", { name: "Edit Sales Office" })).toBeVisible();
    expect(await officeHst(office.officeId)).toBeNull();
  });

  test("S3: clearing the field and saving stores no number", async ({ page }) => {
    await openEdit(page, office);
    await page.locator("#hst").fill("123456789RT0001");
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect.poll(() => officeHst(office.officeId), LOAD).toBe("123456789RT0001");

    await openEdit(page, office);
    await page.locator("#hst").fill("");
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect.poll(() => officeHst(office.officeId), LOAD).toBeNull();
  });
});
