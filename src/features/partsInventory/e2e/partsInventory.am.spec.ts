import { test, expect } from "@playwright/test";

/**
 * The Parts Inventory page is for administrators and maintainers only: an account manager has no
 * sidebar item for it and is sent away when they type the address. Written, not run (project rule).
 */
test.describe("Parts Inventory (account manager)", () => {
  test("has no sidebar item, and /parts-inventory is not reachable", async ({ page }) => {
    await page.goto("/dashboard");
    const sidebar = page.getByTestId("sidebar");
    await expect(sidebar).toBeVisible({ timeout: 30_000 });
    await expect(sidebar.locator('a[href="/parts-inventory"]')).toHaveCount(0);

    // A client-side redirect aborts the navigation. That is a refusal, not an error.
    await page.goto("/parts-inventory").catch(() => {});
    await expect(page, "reached /parts-inventory").not.toHaveURL(/\/parts-inventory/, {
      timeout: 30_000,
    });
    await expect(page.getByText("This page is empty for now.")).toHaveCount(0);
  });
});
