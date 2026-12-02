import { test, expect } from "@playwright/test";
import {
  addOnSigningSchedule,
  cleanupQuote,
  createQuote,
  type CreatedQuote,
} from "./helpers/quoteTestData";

/**
 * S7 as a viewer (docs/specs/payment-schedule-admin-accountant-edit.md): the schedule is read-only
 * on the Billing tab: no Edit schedule, no first-date pencil.
 *
 * Written, not run locally (standing instruction: no Playwright runs on this machine).
 */
test("S7: the schedule on Billing is read-only", async ({ page }) => {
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
  } finally {
    if (quote) await cleanupQuote(quote.eventId);
  }
});
