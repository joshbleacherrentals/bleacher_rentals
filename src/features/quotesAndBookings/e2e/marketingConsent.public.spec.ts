import { test, expect, type Page } from "@playwright/test";
import {
  activeSignatureCount,
  assignTerms,
  cleanupQuote,
  createQuote,
  type CreatedQuote,
} from "./helpers/quoteTestData";
import {
  activeSignatureId,
  attachContact,
  consentRows,
  consentRowsForContact,
  giveEventContact,
  retireQuote,
  setContactEmail,
  setQuoteOffice,
} from "./helpers/marketingConsentFixtures";

/**
 * The optional marketing-email box on the Approve & Sign tab of the public quote page
 * (docs/specs/marketing-consent-plan.md, spec 03 §5: S1 to S8).
 *
 * Written, not run locally (standing instruction: no Playwright runs on this machine). A consent
 * row cannot be deleted, so a test that stores one retires its event instead of cleaning it up and
 * leaves the row until the next `supabase db reset`.
 */
const LABEL =
  "Yes, send me event planning tips, seating ideas and special offers from Bleacher Rentals by email. I can unsubscribe at any time.";

async function openSignTab(page: Page, eventId: string) {
  await page.goto(`/quote/${eventId}`);
  await page.getByTestId("quote-tab-contract").click();
}

async function sign(page: Page, { tick }: { tick: boolean }) {
  await page.locator('input[placeholder="Full name"]:visible').fill("Jane Client");
  if (tick) await page.getByTestId("marketing-consent-checkbox").check();
  const signed = page.waitForResponse(
    (r) => r.url().includes("/api/contracts/sign") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign Contract" }).click();
  expect((await signed).status()).toBe(200);
}

type Fixture = { quote: CreatedQuote; termsId: string; contactId: string };

async function fixture(
  email: string | null = `consent-${Date.now()}@example.com`,
): Promise<Fixture> {
  const quote = await createQuote();
  const termsId = await assignTerms(quote.eventId);
  const contactId = await giveEventContact(quote.eventId, email);
  return { quote, termsId, contactId };
}

async function drop(f: Fixture | null, hasConsent: boolean) {
  if (!f) return;
  if (hasConsent) await retireQuote(f.quote.eventId);
  else await cleanupQuote(f.quote.eventId, f.termsId, f.contactId);
}

test("S1: the box is not ticked, its sender line is next to it, and Review Quote has neither", async ({
  page,
}) => {
  let f: Fixture | null = null;
  try {
    f = await fixture();
    await page.goto(`/quote/${f.quote.eventId}`);
    await expect(page.getByTestId("marketing-consent")).toBeHidden();

    await page.getByTestId("quote-tab-contract").click();
    const checkbox = page.getByTestId("marketing-consent-checkbox");
    await expect(checkbox).toBeVisible();
    await expect(checkbox).not.toBeChecked();
    await expect(page.getByText(LABEL)).toBeVisible();
    await expect(page.getByTestId("marketing-consent-sender")).toContainText("bleacherrentals.com");
  } finally {
    await drop(f, false);
  }
});

test("S2: signing without the tick signs and stores no consent", async ({ page }) => {
  let f: Fixture | null = null;
  try {
    f = await fixture();
    await openSignTab(page, f.quote.eventId);
    await sign(page, { tick: false });
    expect(await activeSignatureCount(f.quote.eventId)).toBe(1);
    expect(await consentRows(f.quote.eventId)).toHaveLength(0);
  } finally {
    await drop(f, false);
  }
});

test("S3: signing with the tick stores exactly one record with the proof", async ({ page }) => {
  let f: Fixture | null = null;
  try {
    f = await fixture("s3-consent@example.com");
    await openSignTab(page, f.quote.eventId);
    await sign(page, { tick: true });

    const rows = await consentRows(f.quote.eventId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      contact_uuid: f.contactId,
      email: "s3-consent@example.com",
      event_uuid: f.quote.eventId,
      contract_signature_uuid: await activeSignatureId(f.quote.eventId),
      language: "en",
      consent_text: LABEL,
    });
    expect(rows[0]!.sender_line).toContain("bleacherrentals.com");
  } finally {
    await drop(f, true);
  }
});

test("S4: the sender line is the one of the event's sales office", async ({ page }) => {
  let ontario: Fixture | null = null;
  let florida: Fixture | null = null;
  try {
    ontario = await fixture();
    await setQuoteOffice(ontario.quote.eventId, "ontario");
    await openSignTab(page, ontario.quote.eventId);
    const ontarioLine = (await page.getByTestId("marketing-consent-sender").textContent()) ?? "";
    expect(ontarioLine.startsWith("Bleacher Rentals, ")).toBe(true);

    florida = await fixture();
    await setQuoteOffice(florida.quote.eventId, "florida");
    await openSignTab(page, florida.quote.eventId);
    const floridaLine = (await page.getByTestId("marketing-consent-sender").textContent()) ?? "";
    expect(floridaLine.startsWith("Bleacher Rentals Florida LLC")).toBe(true);
    expect(floridaLine).not.toBe(ontarioLine);
  } finally {
    await drop(ontario, false);
    await drop(florida, false);
  }
});

test("S5: hidden once the contact consented for this email, shown again after the email changes", async ({
  page,
}) => {
  let first: Fixture | null = null;
  let second: CreatedQuote | null = null;
  let secondTerms: string | undefined;
  try {
    first = await fixture("s5-consent@example.com");
    await openSignTab(page, first.quote.eventId);
    await sign(page, { tick: true });
    expect(await consentRowsForContact(first.contactId)).toBe(1);

    // Another event of the same contact: the box is not shown a second time.
    second = await createQuote();
    secondTerms = await assignTerms(second.eventId);
    await attachContact(second.eventId, first.contactId);
    await openSignTab(page, second.eventId);
    await expect(page.getByTestId("marketing-consent")).toBeHidden();

    // A new email is not covered by the old consent.
    await setContactEmail(first.contactId, "s5-new@example.com");
    await openSignTab(page, second.eventId);
    await expect(page.getByTestId("marketing-consent-checkbox")).toBeVisible();
    await expect(page.getByTestId("marketing-consent-checkbox")).not.toBeChecked();
  } finally {
    if (second) await cleanupQuote(second.eventId, secondTerms);
    await drop(first, true);
  }
});

test("S6: ticking and then unticking before Sign stores nothing", async ({ page }) => {
  let f: Fixture | null = null;
  try {
    f = await fixture();
    await openSignTab(page, f.quote.eventId);
    await page.getByTestId("marketing-consent-checkbox").check();
    await page.getByTestId("marketing-consent-checkbox").uncheck();
    await sign(page, { tick: false });
    expect(await consentRows(f.quote.eventId)).toHaveLength(0);
  } finally {
    await drop(f, false);
  }
});

test("S7: the box is separate from the contract and does not gate the Sign button", async ({
  page,
}) => {
  let f: Fixture | null = null;
  try {
    f = await fixture();
    await openSignTab(page, f.quote.eventId);
    const signButton = page.getByRole("button", { name: "Sign Contract" });
    await expect(signButton).toBeDisabled(); // no name yet
    await page.locator('input[placeholder="Full name"]:visible').fill("Jane Client");
    await expect(page.getByTestId("marketing-consent-checkbox")).not.toBeChecked();
    await expect(signButton).toBeEnabled(); // the box stays unticked
    // The box is not part of the contract text.
    await expect(page.locator(".prose").getByText(LABEL)).toHaveCount(0);
  } finally {
    await drop(f, false);
  }
});

test("a contact with no email is not offered the box", async ({ page }) => {
  let f: Fixture | null = null;
  try {
    f = await fixture(null);
    await openSignTab(page, f.quote.eventId);
    await expect(page.getByTestId("marketing-consent")).toBeHidden();
    await sign(page, { tick: false });
    expect(await consentRows(f.quote.eventId)).toHaveLength(0);
  } finally {
    await drop(f, false);
  }
});

test("S8: a customer on the French page sees the French label and the stored proof is French", async ({
  page,
}) => {
  const FR_LABEL =
    "Oui, envoyez-moi par courriel des conseils de planification d'événements, des idées d'aménagement des places assises et des offres spéciales de Bleacher Rentals. Je peux me désabonner en tout temps.";
  let f: Fixture | null = null;
  try {
    const quote = await createQuote();
    const termsId = await assignTerms(quote.eventId);
    const contactId = await giveEventContact(quote.eventId, "s8-consent@example.com", "french");
    f = { quote, termsId, contactId };

    await openSignTab(page, quote.eventId);
    await expect(page.getByText(FR_LABEL)).toBeVisible();
    await expect(page.getByTestId("marketing-consent-checkbox")).not.toBeChecked();

    await page.locator('input[placeholder="Nom complet"]:visible').fill("Jeanne Cliente");
    await page.getByTestId("marketing-consent-checkbox").check();
    const signed = page.waitForResponse(
      (r) => r.url().includes("/api/contracts/sign") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Signer le contrat" }).click();
    expect((await signed).status()).toBe(200);

    const rows = await consentRows(quote.eventId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ language: "fr", consent_text: FR_LABEL });
  } finally {
    await drop(f, true);
  }
});
