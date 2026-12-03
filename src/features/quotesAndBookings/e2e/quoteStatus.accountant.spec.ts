import { test, expect, type Page } from "@playwright/test";

// Seeded in supabase/seed.sql: a booked quote ("Quote Signed") with two installments.
const QUOTE = "85b35a1c-8992-41c5-b051-409f33ee7fc5";
const CARD = `/quotes-bookings/${QUOTE}`;

const statusButton = (page: Page) => page.getByRole("button", { name: /^Quote Signed/ });
const edit = (page: Page) => page.getByRole("button", { name: "Edit", exact: true });

/**
 * The accountant can change the status of a quote (the status button on the Contract tab,
 * capability `changeStatus`; migration 20261202130000_accountant_changes_event_status.sql).
 *
 * Written, not run locally. This project only exists once E2E_ACCOUNTANT_EMAIL is configured (see
 * playwright.config.ts). It changes nothing on the seeded quote: picking a status would send an
 * email to finance and move the booked date, and leak into every other spec sharing the row. What
 * the database lets the accountant write — the status columns, and nothing else — is asserted in
 * supabase/tests/accountant_changes_event_status.test.sql; this file only asserts what the page
 * shows.
 */
test.describe("Quote status (accountant)", () => {
  test("S1: the status is a button that lists the statuses the quote may become", async ({
    page,
  }) => {
    await page.goto(CARD);
    await expect(statusButton(page)).toBeVisible({ timeout: 60_000 });
    await expect(statusButton(page)).toBeEnabled();

    await statusButton(page).click();

    // A booked quote may go back to Quote Sent or be lost; it is already Quote Signed, and Unsigned
    // Changes and New are never picked by hand.
    await expect(page.getByRole("menuitem", { name: "Quote Sent" })).toBeEnabled();
    await expect(page.getByRole("menuitem", { name: "Lost" })).toBeEnabled();
    await expect(page.getByRole("menuitem", { name: "Quote Signed" })).toBeDisabled();
    await expect(page.getByRole("menuitem", { name: "Unsigned Changes" })).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "New" })).toHaveCount(0);
  });

  test("S2: picking Lost asks for the reason, and cancelling leaves the status as it was", async ({
    page,
  }) => {
    await page.goto(CARD);
    await expect(statusButton(page)).toBeVisible({ timeout: 60_000 });

    await statusButton(page).click();
    await page.getByRole("menuitem", { name: "Lost" }).click();

    const dialog = page.getByRole("dialog", { name: "Mark as Lost" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();

    await expect(statusButton(page)).toBeVisible();
  });

  test("S3: still nothing else on the quote — no Edit, Delete or Send To Client", async ({
    page,
  }) => {
    await page.goto(CARD);
    await expect(statusButton(page)).toBeVisible({ timeout: 60_000 });

    await expect(edit(page)).toHaveCount(0);
    await expect(page.locator('button:has(svg[class*="lucide-trash"])')).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Send To Client" })).toHaveCount(0);
  });
});
