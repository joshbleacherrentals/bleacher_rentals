import { test, expect } from "@playwright/test";
import {
  addOnSigningSchedule,
  cleanupQuote,
  createQuote,
  getFirstInstallmentDate,
  type CreatedQuote,
} from "./helpers/quoteTestData";

/**
 * S3 as an administrator (docs/specs/payment-schedule-admin-accountant-edit.md): on /edit the first
 * row of the Edit Payment Schedule window has a date field; the date is saved with the quote, shows
 * on the Billing tab and is logged. S5 on the form: a date typed before booking is kept.
 *
 * Written, not run locally (standing instruction: no Playwright runs on this machine).
 */
test("S3: on the edit page the first installment has a date field, saved with the quote and logged", async ({
  page,
}) => {
  let quote: CreatedQuote | null = null;
  try {
    quote = await createQuote();
    await addOnSigningSchedule(quote.eventId);
    await page.goto(`/quotes-bookings/${quote.eventId}/edit`);

    await page.getByRole("button", { name: "Edit schedule" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Installment 1 due date")).toBeVisible({ timeout: 60000 });
    await dialog.getByLabel("Installment 1 due date").fill("2026-12-05");
    await dialog.getByRole("button", { name: "Save Schedule", exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page).toHaveURL(/\/quotes-bookings\/[\da-f-]+$/, { timeout: 60000 });

    await expect.poll(() => getFirstInstallmentDate(quote!.eventId)).toBe("2026-12-05");
    await page.goto(`/quotes-bookings/${quote.eventId}?tab=billing`);
    await expect(page.getByRole("cell", { name: "Dec 5, 2026" })).toBeVisible({ timeout: 60000 });
    await page.goto(`/quotes-bookings/${quote.eventId}?tab=log`);
    await expect(page.getByText("Updated: First Installment Date")).toBeVisible({
      timeout: 60000,
    });
  } finally {
    if (quote) await cleanupQuote(quote.eventId);
  }
});
