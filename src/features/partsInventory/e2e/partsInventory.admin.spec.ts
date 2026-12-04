import { test, expect } from "@playwright/test";

/**
 * The Parts Inventory page as an administrator: the sidebar has the item between Vendors and
 * Blocked Emails, and it opens the page, which is empty for now. Written, not run (project rule).
 */
test.describe("Parts Inventory (administrator)", () => {
  test("opens from the sidebar item that sits between Vendors and Blocked Emails", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    const sidebar = page.getByTestId("sidebar");
    await expect(sidebar).toBeVisible({ timeout: 30_000 });

    const hrefs = await sidebar
      .locator("a[href]")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    expect(hrefs.indexOf("/parts-inventory")).toBe(hrefs.indexOf("/vendors") + 1);
    expect(hrefs.indexOf("/blocked-emails")).toBe(hrefs.indexOf("/parts-inventory") + 1);

    await sidebar.locator('a[href="/parts-inventory"]').click();
    await expect(page).toHaveURL(/\/parts-inventory$/);
    await expect(page.getByRole("heading", { name: "Parts Inventory" })).toBeVisible();
    await expect(page.getByText("This page is empty for now.")).toBeVisible();
  });
});
