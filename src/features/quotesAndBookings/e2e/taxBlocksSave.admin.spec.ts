import { test, expect, type Page, type Route } from "@playwright/test";
import {
  createQuote,
  cleanupQuote,
  deleteAddress,
  getEventTax,
  giveQuoteOfficeAndAddress,
} from "./helpers/quoteTestData";

/**
 * A quote cannot be saved before its tax is known.
 *
 * Saving while the QuickBooks tax request was still running stored the event with no tax and
 * billed the client without it. Save (and Preview PDF and Send Quote, which save first) now wait
 * for the rate; a failed request keeps them off, with a Retry; a tax typed by hand is the way out.
 *
 * The quote is opened for editing with a US sales office and address, so the form asks
 * QuickBooks for the rate. The request is held, failed or answered by the test, never sent to
 * QuickBooks. 6.5% of the 2 x $500 line is 6,500 cents.
 */

const TAX_REQUEST = "**/api/quickbooks/tax-percent**";
const RATE_6_5 = { taxPercent: 6.5, totalTax: 65, subtotal: 1000, taxMode: "automated" };

const answerWithRate = (route: Route) => route.fulfill({ json: RATE_6_5 });
const failRequest = (route: Route) =>
  route.fulfill({ status: 502, json: { error: "QuickBooks did not return a tax total" } });

const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true });

async function openEdit(page: Page, eventId: string) {
  await page.goto(`/quotes-bookings/${eventId}/edit`);
  await expect(page.getByRole("heading", { name: "Edit Quote" })).toBeVisible({ timeout: 30_000 });
}

test.describe("Tax blocks Save (admin)", () => {
  let eventId = "";
  let addressId = "";

  test.beforeEach(async () => {
    ({ eventId } = await createQuote());
    addressId = await giveQuoteOfficeAndAddress(eventId);
  });

  test.afterEach(async () => {
    await cleanupQuote(eventId);
    await deleteAddress(addressId);
  });

  test("Save is refused until the tax has loaded, then saves it", async ({ page }) => {
    // Hold the answer, so the quote can be saved "too early" for as long as the test wants.
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(TAX_REQUEST, async (route) => {
      await held;
      await answerWithRate(route);
    });

    await openEdit(page, eventId);

    await expect(page.getByTestId("tax-save-hint")).toHaveText("Loading tax…");
    await expect(save(page)).toBeDisabled();
    await expect(page.getByRole("button", { name: "Preview PDF" })).toBeDisabled();
    await expect(page.getByRole("button", { name: /Send Quote/ })).toBeDisabled();

    // Trying anyway changes nothing: the page stays on the form and nothing is written.
    await save(page).click({ force: true });
    await expect(page).toHaveURL(/\/edit$/);
    expect((await getEventTax(eventId)).taxAmountCents).toBe(0);

    release();
    await expect(page.getByTestId("tax-save-hint")).toBeHidden();
    await expect(save(page)).toBeEnabled();

    await save(page).click();
    await expect(page).toHaveURL(new RegExp(`/quotes-bookings/${eventId}$`), { timeout: 30_000 });
    await expect
      .poll(() => getEventTax(eventId), { timeout: 30_000 })
      .toEqual({ taxPercent: 6.5, taxAmountCents: 6_500 });
  });

  test("a failed request keeps Save off, with a Retry that brings it back", async ({ page }) => {
    await page.route(TAX_REQUEST, failRequest);
    await openEdit(page, eventId);

    await expect(page.getByText(/Failed to load tax data from QuickBooks/)).toBeVisible({
      timeout: 15_000,
    });
    await expect(save(page)).toBeDisabled();
    await expect(page.getByRole("button", { name: /Send Quote/ })).toBeDisabled();
    expect((await getEventTax(eventId)).taxAmountCents).toBe(0);

    await page.unroute(TAX_REQUEST);
    await page.route(TAX_REQUEST, answerWithRate);
    await page.getByRole("button", { name: "Retry", exact: true }).click();

    await expect(page.getByText(/Failed to load tax data from QuickBooks/)).toBeHidden({
      timeout: 15_000,
    });
    await expect(save(page)).toBeEnabled();
  });

  test("a tax typed by hand lets the quote be saved while QuickBooks is down", async ({ page }) => {
    await page.route(TAX_REQUEST, failRequest);
    await openEdit(page, eventId);
    await expect(save(page)).toBeDisabled({ timeout: 15_000 });

    // The pencil next to Tax shows on hover; the override is typed into the box it opens.
    await page.getByTitle("Override value").click({ force: true });
    await page.locator('input[type="number"]').first().fill("42.5");
    await page.keyboard.press("Enter");

    await expect(save(page)).toBeEnabled();
    await save(page).click();
    await expect(page).toHaveURL(new RegExp(`/quotes-bookings/${eventId}$`), { timeout: 30_000 });
    await expect
      .poll(() => getEventTax(eventId), { timeout: 30_000 })
      .toMatchObject({ taxAmountCents: 4_250 });
  });

  test("a 0% rate is a loaded rate and does not block", async ({ page }) => {
    await page.route(TAX_REQUEST, (route) =>
      route.fulfill({ json: { taxPercent: 0, totalTax: 0, subtotal: 1000, taxMode: "automated" } }),
    );
    await openEdit(page, eventId);

    await expect(page.getByTestId("tax-save-hint")).toBeHidden({ timeout: 15_000 });
    await expect(save(page)).toBeEnabled();
  });
});
