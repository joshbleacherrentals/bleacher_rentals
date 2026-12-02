import { test, expect } from "@playwright/test";
import {
  addOnSigningSchedule,
  cleanupQuote,
  createQuote,
  type CreatedQuote,
} from "./helpers/quoteTestData";

/**
 * S4 as an account manager (docs/specs/payment-schedule-admin-accountant-edit.md): the first row of
 * the Edit Payment Schedule window is text, and the Billing tab has neither Edit schedule nor the
 * first-date pencil. The database refuses the date even on a direct write
 * (supabase/tests/payment_schedule_admin_accountant.test.sql).
 *
 * Written, not run locally (standing instruction: no Playwright runs on this machine).
 */
test("S4: the first row is text in the editor and Billing has no schedule buttons", async ({
  page,
}) => {
  let quote: CreatedQuote | null = null;
  try {
    quote = await createQuote();
    await addOnSigningSchedule(quote.eventId);

    await page.goto(`/quotes-bookings/${quote.eventId}?tab=billing`);
    await expect(page.getByRole("cell", { name: "On signing" })).toBeVisible({ timeout: 60000 });
    await expect(page.getByRole("button", { name: "Edit schedule", exact: true })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Change the date of the first installment" }),
    ).toHaveCount(0);

    await page.goto("/quotes-bookings/new");
    await page.getByRole("button", { name: "Edit schedule" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Installment 2 due date")).toBeVisible({ timeout: 60000 });
    await expect(dialog.getByLabel("Installment 1 due date")).toHaveCount(0);
  } finally {
    if (quote) await cleanupQuote(quote.eventId);
  }
});
