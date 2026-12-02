import { test, expect, type Page } from "@playwright/test";
import {
  activeSignatureCount,
  addOnSigningSchedule,
  assignTerms,
  bookWithoutSignature,
  cleanupQuote,
  createQuote,
  getFirstInstallmentDate,
  recordSignature,
  torontoToday,
  type CreatedQuote,
} from "./helpers/quoteTestData";

/**
 * S1, S2, S5 and S6 as an accountant (docs/specs/payment-schedule-admin-accountant-edit.md): the
 * Billing tab's Edit schedule window and the pencil next to the first installment's date, with the
 * Log rows they write. The database half (policies, the guard, the hash chain) is asserted in
 * supabase/tests/payment_schedule_admin_accountant.test.sql.
 *
 * Written, not run locally (standing instruction: no Playwright runs on this machine). This
 * project only exists once E2E_ACCOUNTANT_EMAIL is configured (playwright.config.ts).
 */
const BILLING = (id: string) => `/quotes-bookings/${id}?tab=billing`;
const LOG = (id: string) => `/quotes-bookings/${id}?tab=log`;

/** A day of the month Toronto is in now, so the calendar opens on it: the 28th. */
function dayThisMonth() {
  const { iso } = torontoToday();
  const [year, month] = iso.split("-");
  const date = new Date(`${year}-${month}-28T12:00:00Z`);
  return {
    iso: `${year}-${month}-28`,
    pick: date.toLocaleDateString("en-US", {
      timeZone: "UTC",
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
    shown: date.toLocaleDateString("en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
  };
}

async function openEditor(page: Page) {
  await page.getByRole("button", { name: "Edit schedule", exact: true }).click();
  return page.getByRole("dialog");
}

test("S1: Edit schedule changes 50 / 50 to 30 / 70, and the Log has two Installment Changed rows", async ({
  page,
}) => {
  let quote: CreatedQuote | null = null;
  try {
    quote = await createQuote();
    await addOnSigningSchedule(quote.eventId);
    await page.goto(BILLING(quote.eventId));
    const dialog = await openEditor(page);
    await dialog.getByLabel("Installment 1 percentage").fill("30");
    await dialog.getByLabel("Installment 2 percentage").fill("70");
    await dialog.getByRole("button", { name: "Save Schedule", exact: true }).click();
    await expect(dialog).toHaveCount(0, { timeout: 60000 });

    await expect(page.getByRole("cell", { name: "30%", exact: true })).toHaveCount(0);
    await page.goto(LOG(quote.eventId));
    await expect(page.getByText("Installment Changed")).toHaveCount(2, { timeout: 60000 });
  } finally {
    if (quote) await cleanupQuote(quote.eventId);
  }
});

test("S2: the pencil picks a day for the first installment, which moves no signature", async ({
  page,
}) => {
  let quote: CreatedQuote | null = null;
  let termsId: string | undefined;
  try {
    quote = await createQuote();
    termsId = await assignTerms(quote.eventId);
    await addOnSigningSchedule(quote.eventId);
    await recordSignature(quote.eventId, termsId);
    await bookWithoutSignature(quote.eventId);
    const day = dayThisMonth();

    await page.goto(BILLING(quote.eventId));
    await page.getByRole("button", { name: "Change the date of the first installment" }).click();
    await page.getByRole("button", { name: day.pick, exact: true }).click();

    await expect(page.getByRole("cell", { name: day.shown })).toBeVisible({ timeout: 60000 });
    await expect.poll(() => getFirstInstallmentDate(quote!.eventId)).toBe(day.iso);
    expect(await activeSignatureCount(quote.eventId)).toBe(1);

    await page.goto(LOG(quote.eventId));
    await expect(page.getByText("Updated: First Installment Date")).toBeVisible({
      timeout: 60000,
    });
  } finally {
    if (quote) await cleanupQuote(quote.eventId, termsId);
  }
});

test("S5: a date set before the quote is booked is the one it keeps after booking", async ({
  page,
}) => {
  let quote: CreatedQuote | null = null;
  try {
    quote = await createQuote();
    await addOnSigningSchedule(quote.eventId);
    const day = dayThisMonth();

    await page.goto(BILLING(quote.eventId));
    await expect(page.getByRole("cell", { name: "On signing" })).toBeVisible({ timeout: 60000 });
    await page.getByRole("button", { name: "Change the date of the first installment" }).click();
    await page.getByRole("button", { name: day.pick, exact: true }).click();
    await expect.poll(() => getFirstInstallmentDate(quote!.eventId)).toBe(day.iso);

    await bookWithoutSignature(quote.eventId);
    await page.reload();
    await expect(page.getByRole("cell", { name: day.shown })).toBeVisible({ timeout: 60000 });
    expect(await getFirstInstallmentDate(quote.eventId)).toBe(day.iso);
  } finally {
    if (quote) await cleanupQuote(quote.eventId);
  }
});

test("S6: changing a percentage of a signed, booked quote voids the signature", async ({
  page,
}) => {
  let quote: CreatedQuote | null = null;
  let termsId: string | undefined;
  try {
    quote = await createQuote();
    termsId = await assignTerms(quote.eventId);
    await addOnSigningSchedule(quote.eventId);
    await recordSignature(quote.eventId, termsId);
    await bookWithoutSignature(quote.eventId);
    expect(await activeSignatureCount(quote.eventId)).toBe(1);

    await page.goto(BILLING(quote.eventId));
    const dialog = await openEditor(page);
    await dialog.getByLabel("Installment 1 percentage").fill("30");
    await dialog.getByLabel("Installment 2 percentage").fill("70");
    await dialog.getByRole("button", { name: "Save Schedule", exact: true }).click();
    await expect(dialog).toHaveCount(0, { timeout: 60000 });

    await expect.poll(() => activeSignatureCount(quote!.eventId), { timeout: 60000 }).toBe(0);
  } finally {
    if (quote) await cleanupQuote(quote.eventId, termsId);
  }
});

test("S8: an event with no schedule gets Set up schedule, and Save creates the rows", async ({
  page,
}) => {
  let quote: CreatedQuote | null = null;
  try {
    quote = await createQuote();
    await page.goto(BILLING(quote.eventId));
    await expect(page.getByText("No payment schedule set.")).toBeVisible({ timeout: 60000 });
    await page.getByRole("button", { name: "Set up schedule", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Installment 2 due date")).toBeVisible({ timeout: 60000 });
    await dialog.getByRole("button", { name: "Save Schedule", exact: true }).click();
    await expect(dialog).toHaveCount(0, { timeout: 60000 });

    await expect(page.getByRole("cell", { name: "On signing" })).toBeVisible({ timeout: 60000 });
    await expect(page.getByRole("button", { name: "Edit schedule", exact: true })).toBeVisible();
  } finally {
    if (quote) await cleanupQuote(quote.eventId);
  }
});
