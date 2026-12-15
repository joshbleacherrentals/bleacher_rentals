import { test, expect } from "@playwright/test";
import { createQuote, updateEvent, userIdByEmail } from "./helpers/quoteTestData";

/**
 * The signing likelihood as an account manager sees it (docs/specs/signing-likelihood.md §4):
 * a button on their own quote, plain text on someone else's.
 *
 * Written, not run locally (the user's instruction).
 */

const card = (eventId: string) => `/quotes-bookings/${eventId}`;

test.describe("Signing likelihood (account manager)", () => {
  test("on their own quote it is a button and a change is saved", async ({ page }) => {
    const { eventId } = await createQuote();
    await updateEvent(eventId, {
      created_by_user_uuid: await userIdByEmail(process.env.E2E_AM_EMAIL!),
    });

    await page.goto(card(eventId));
    const trigger = page.getByRole("button", { name: /^Signing likelihood:/ });
    await expect(trigger).toBeVisible({ timeout: 60_000 });
    await trigger.click();
    await page.getByLabel(/^Signing likelihood \(0–100\)/).fill("55");
    await page.getByRole("button", { name: "Save", exact: true }).click();

    await expect(trigger).toHaveText(/Signing likelihood: 55%/);
  });

  test("on a quote someone else created it is text, with no button", async ({ page }) => {
    const { eventId } = await createQuote();
    await updateEvent(eventId, { signing_likelihood: 30, created_by_user_uuid: null });

    await page.goto(card(eventId));
    await expect(page.getByText("Signing likelihood: 30%")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: /^Signing likelihood:/ })).toHaveCount(0);
  });
});
