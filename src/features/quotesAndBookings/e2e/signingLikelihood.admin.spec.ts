import { test, expect, type Page } from "@playwright/test";
import { createQuote, readSigningLikelihood, updateEvent } from "./helpers/quoteTestData";

/**
 * The signing likelihood as an admin uses it (docs/specs/signing-likelihood.md §4).
 *
 * Written, not run locally (the user's instruction). Each test makes its own quote.
 */

const card = (eventId: string) => `/quotes-bookings/${eventId}`;
const trigger = (page: Page) => page.getByRole("button", { name: /^Signing likelihood:/ });
const field = (page: Page) => page.getByLabel(/^Signing likelihood \(0–100\)/);
const preset = (page: Page, value: number) =>
  page.getByRole("button", { name: `${value}%`, exact: true });
const clear = (page: Page) => page.getByRole("button", { name: "Clear", exact: true });
const message = "Enter a whole number from 0 to 100";

async function open(page: Page, eventId: string) {
  await page.goto(card(eventId));
  await expect(trigger(page)).toBeVisible({ timeout: 60_000 });
  await trigger(page).click();
  await expect(field(page)).toBeVisible();
}

test.describe("Signing likelihood (admin)", () => {
  test("a quoted quote starts with a dash; 40 is saved, shown and survives a reload", async ({
    page,
  }) => {
    const { eventId } = await createQuote();
    await page.goto(card(eventId));
    await expect(trigger(page)).toHaveText(/Signing likelihood: —/, { timeout: 60_000 });

    await trigger(page).click();
    await field(page).fill("40");
    await field(page).press("Enter");

    await expect(trigger(page)).toHaveText(/Signing likelihood: 40%/);
    await page.reload();
    await expect(trigger(page)).toHaveText(/Signing likelihood: 40%/, { timeout: 60_000 });
    await expect.poll(() => readSigningLikelihood(eventId), { timeout: 30_000 }).toBe(40);
  });

  test("0 and 100 are accepted", async ({ page }) => {
    const { eventId } = await createQuote();
    for (const value of ["0", "100"]) {
      await open(page, eventId);
      await field(page).fill(value);
      await field(page).press("Enter");
      await expect(trigger(page)).toHaveText(new RegExp(`Signing likelihood: ${value}%`));
    }
  });

  test("101, -1, 37.5, abc and an empty field are refused with the message and not saved", async ({
    page,
  }) => {
    const { eventId } = await createQuote();
    await open(page, eventId);

    for (const bad of ["101", "-1", "37.5", "abc", "12abc"]) {
      await field(page).fill(bad);
      await expect(page.getByText(message)).toBeVisible();
      await field(page).press("Enter");
      await expect(field(page)).toBeVisible();
    }

    await field(page).fill("");
    await expect(page.getByText(message)).toBeVisible();
    await field(page).press("Enter");
    await expect(field(page)).toBeVisible();

    expect(await readSigningLikelihood(eventId)).toBeNull();
  });

  test("a quick button saves at once and closes the window", async ({ page }) => {
    const { eventId } = await createQuote();
    await open(page, eventId);

    await preset(page, 75).click();

    await expect(trigger(page)).toHaveText(/Signing likelihood: 75%/);
    await expect(field(page)).toBeHidden();
    await expect.poll(() => readSigningLikelihood(eventId), { timeout: 30_000 }).toBe(75);
  });

  test("plus and minus save at once and keep the window open", async ({ page }) => {
    const { eventId } = await createQuote();
    await updateEvent(eventId, { signing_likelihood: 40 });
    await open(page, eventId);

    await page.getByRole("button", { name: "Increase by 1" }).click();
    await expect(trigger(page)).toHaveText(/Signing likelihood: 41%/);
    await page.getByRole("button", { name: "Decrease by 1" }).click();
    await page.getByRole("button", { name: "Decrease by 1" }).click();

    await expect(trigger(page)).toHaveText(/Signing likelihood: 39%/);
    await expect(field(page)).toHaveValue("39");
  });

  test("a number typed and left with Escape is saved, not lost", async ({ page }) => {
    const { eventId } = await createQuote();
    await open(page, eventId);

    await field(page).fill("63");
    await page.keyboard.press("Escape");

    await expect(trigger(page)).toHaveText(/Signing likelihood: 63%/);
    await expect.poll(() => readSigningLikelihood(eventId), { timeout: 30_000 }).toBe(63);
  });

  test("Clear brings back the dash", async ({ page }) => {
    const { eventId } = await createQuote();
    await updateEvent(eventId, { signing_likelihood: 70 });
    await open(page, eventId);
    await expect(field(page)).toHaveValue("70");

    await clear(page).click();

    await expect(trigger(page)).toHaveText(/Signing likelihood: —/);
    await expect.poll(() => readSigningLikelihood(eventId), { timeout: 30_000 }).toBeNull();
  });

  test("it is not drawn once the quote is booked", async ({ page }) => {
    const { eventId } = await createQuote();
    await updateEvent(eventId, { event_status: "booked", signing_likelihood: 70 });

    await page.goto(card(eventId));
    await expect(page.getByRole("button", { name: /^Booked:/ })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(/Signing likelihood/)).toHaveCount(0);
  });
});
