import { test, expect } from "@playwright/test";
import {
  assignContact,
  cleanupQuote,
  createQuote,
  type CreatedQuote,
} from "./helpers/quoteTestData";
import {
  HST_OFFICE_PHONE,
  cleanupHstOffices,
  createHstOffice,
  moveQuoteToOffice,
  setOfficeHst,
  setQuoteVenue,
  type HstOffice,
} from "./helpers/hstNumberFixtures";

/**
 * S4 to S10 of docs/specs/sales-office-hst-number.md §7: the customer's page (public, no role)
 * prints the office's HST number under the phone only when the quote is in CAD, and the PDF route
 * still answers. Every test makes its own office and quote and removes them afterwards.
 *
 * Written, not run locally (standing instruction: no Playwright runs on this machine).
 */

const HST = "123456789RT0001";
const HST_LINE = `HST: ${HST}`;

/** A quote on a fresh office, cleaned up whatever the test does. */
async function withQuote(
  office: { currency: "CAD" | "USD"; hstNumber: string | null },
  body: (ctx: { quote: CreatedQuote; office: HstOffice }) => Promise<void>,
  options: { venue?: string; french?: boolean } = {},
) {
  let quote: CreatedQuote | null = null;
  let created: HstOffice | null = null;
  let contactId: string | undefined;
  const addressIds: string[] = [];
  try {
    created = await createHstOffice(office);
    quote = await createQuote();
    await moveQuoteToOffice(quote.eventId, created.officeId);
    if (options.venue) addressIds.push(await setQuoteVenue(quote.eventId, options.venue));
    if (options.french) contactId = await assignContact(quote.eventId, "french");
    await body({ quote, office: created });
  } finally {
    if (quote) await cleanupQuote(quote.eventId, undefined, contactId);
    await cleanupHstOffices(created ? [created] : [], addressIds);
  }
}

test("S4: a quote in CAD shows the office's HST number under the phone and above the email", async ({
  page,
}) => {
  await withQuote({ currency: "CAD", hstNumber: HST }, async ({ quote }) => {
    await page.goto(`/quote/${quote.eventId}`);
    const line = page.getByText(HST_LINE);
    await expect(line).toBeVisible();
    // The header column reads: phone, then the HST line, then the email.
    await expect(line.locator("xpath=..")).toContainText(
      new RegExp(
        `P: ${HST_OFFICE_PHONE.replace(/[()]/g, "\\$&")}\\s*${HST_LINE}\\s*office@bleacherrentals\\.com`,
      ),
    );
  });
});

test("S5: a quote in USD shows no HST line, although its office holds a number", async ({
  page,
}) => {
  await withQuote({ currency: "USD", hstNumber: HST }, async ({ quote }) => {
    await page.goto(`/quote/${quote.eventId}`);
    await expect(page.getByText(`P: ${HST_OFFICE_PHONE}`)).toBeVisible();
    await expect(page.getByText("HST:")).toHaveCount(0);
  });
});

test("S6: a quote in CAD whose office has no number shows no HST line", async ({ page }) => {
  await withQuote({ currency: "CAD", hstNumber: null }, async ({ quote }) => {
    await page.goto(`/quote/${quote.eventId}`);
    await expect(page.getByText(`P: ${HST_OFFICE_PHONE}`)).toBeVisible();
    await expect(page.getByText("HST:")).toHaveCount(0);
  });
});

test("S7: a quote in CAD with a venue in the US still shows the line: the currency decides", async ({
  page,
}) => {
  await withQuote(
    { currency: "CAD", hstNumber: HST },
    async ({ quote }) => {
      await page.goto(`/quote/${quote.eventId}`);
      await expect(page.getByText(HST_LINE)).toBeVisible();
    },
    { venue: "FL" },
  );
});

test("S8: a French contact sees the same text", async ({ page }) => {
  await withQuote(
    { currency: "CAD", hstNumber: HST },
    async ({ quote }) => {
      await page.goto(`/quote/${quote.eventId}`);
      await expect(page.getByText(`T : ${HST_OFFICE_PHONE}`)).toBeVisible();
      await expect(page.getByText(HST_LINE)).toBeVisible();
    },
    { french: true },
  );
});

test("S9: changing the number in the office shows the new one on the next load", async ({
  page,
}) => {
  await withQuote({ currency: "CAD", hstNumber: HST }, async ({ quote, office }) => {
    await page.goto(`/quote/${quote.eventId}`);
    await expect(page.getByText(HST_LINE)).toBeVisible();

    await setOfficeHst(office.officeId, "987654321RT0002");
    await page.reload();
    await expect(page.getByText("HST: 987654321RT0002")).toBeVisible();
    await expect(page.getByText(HST_LINE)).toHaveCount(0);
  });
});

test("S10: the PDF route answers 200 with a PDF for a quote in CAD with a number", async ({
  request,
}) => {
  await withQuote({ currency: "CAD", hstNumber: HST }, async ({ quote }) => {
    const response = await request.get(`/api/quotes/${quote.eventId}/pdf`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/pdf");
  });
});
