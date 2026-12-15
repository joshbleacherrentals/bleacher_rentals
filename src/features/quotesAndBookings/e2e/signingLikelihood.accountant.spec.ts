import { test, expect } from "@playwright/test";
import { createQuote, updateEvent } from "./helpers/quoteTestData";

/**
 * The signing likelihood as a accountant sees it (docs/specs/signing-likelihood.md §4): the value is
 * visible and there is no button to change it.
 *
 * Written, not run locally (the user's instruction).
 */

test.describe("Signing likelihood (accountant)", () => {
  test("the value is shown as text, with no button", async ({ page }) => {
    const { eventId } = await createQuote();
    await updateEvent(eventId, { signing_likelihood: 30 });

    await page.goto(`/quotes-bookings/${eventId}`);
    await expect(page.getByText("Signing likelihood: 30%")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: /^Signing likelihood:/ })).toHaveCount(0);
  });
});
