import { createClient, SupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role helper for the public-quote e2e specs. Runs in the Node side of the
 * Playwright test (never in the browser) and mutates the seeded DB directly so a test can
 * simulate a manager editing a quote while a client has it open.
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY + NEXT_PUBLIC_SUPABASE_URL (loaded from .env.local by
 * the `test:e2e` script).
 */
function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("e2e admin helper needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export type CreatedQuote = { eventId: string; invoiceNumber: number; contactId?: string };

/** Create a minimal, self-contained quote (event + one line item) and return its ids. */
export async function createQuote(): Promise<CreatedQuote> {
  const db = admin();
  const invoiceNumber = 900_000_000 + Math.floor(Math.random() * 90_000_000);

  const { data: event, error } = await db
    .from("Events")
    .insert({
      event_name: `E2E Staleness ${invoiceNumber}`,
      event_start: "2026-10-01",
      event_end: "2026-10-03",
      lenient: false,
      must_be_clean: false,
      event_status: "quoted",
      invoice_number: invoiceNumber,
      external_notes: "Original client note.",
      tax_percent: 0,
      tax_amount_cents: 0,
    })
    .select("id")
    .single();
  if (error || !event) throw new Error(`createQuote: event insert failed: ${error?.message}`);

  const eventId = event.id as string;
  const { error: liError } = await db.from("EventLineItems").insert({
    event_uuid: eventId,
    header: "Bleacher Rental",
    description: "10 row",
    quantity: 2,
    value_cents: 50_000,
    currency: "USD",
    is_template: false,
    deleted: false,
  });
  if (liError) throw new Error(`createQuote: line item insert failed: ${liError.message}`);

  return { eventId, invoiceNumber };
}

/**
 * Attach a contact whose quotes render in the given language, so the public page
 * resolves a language the way a real quote does — through Contacts.preferred_language,
 * not through a query param. See docs/specs/quote-preferred-language.md.
 */
export async function assignContact(
  eventId: string,
  preferredLanguage: "english" | "french",
): Promise<string> {
  const db = admin();
  const { data: contact, error } = await db
    .from("Contacts")
    .insert({
      first_name: "E2E",
      last_name: `Contact ${Date.now()}`,
      email: "e2e@example.com",
      preferred_language: preferredLanguage,
      deleted: false,
    })
    .select("id")
    .single();
  if (error || !contact) throw new Error(`assignContact: insert failed: ${error?.message}`);

  await db.from("Events").update({ contact_uuid: contact.id }).eq("id", eventId);
  return contact.id as string;
}

/** Rename an event, as an edit made elsewhere would: the change reaches open pages by sync. */
export async function renameEvent(eventId: string, eventName: string): Promise<void> {
  const db = admin();
  const { error } = await db.from("Events").update({ event_name: eventName }).eq("id", eventId);
  if (error) throw new Error(`renameEvent: update failed: ${error.message}`);
}

/** Simulate a manager editing the price — bumps both content_hash and contract_hash. */
export async function bumpLineItemPrice(eventId: string, delta = 12_345): Promise<void> {
  const db = admin();
  const { data: li, error } = await db
    .from("EventLineItems")
    .select("id, value_cents")
    .eq("event_uuid", eventId)
    .eq("deleted", false)
    .limit(1)
    .single();
  if (error || !li) throw new Error(`bumpLineItemPrice: no line item: ${error?.message}`);
  const { error: upErr } = await db
    .from("EventLineItems")
    .update({ value_cents: (li.value_cents as number) + delta })
    .eq("id", li.id);
  if (upErr) throw new Error(`bumpLineItemPrice: update failed: ${upErr.message}`);
}

/** Read the event's current contract_hash (used to assert the sign-time guard). */
export async function getContractHash(eventId: string): Promise<string> {
  const db = admin();
  const { data } = await db.from("Events").select("contract_hash").eq("id", eventId).single();
  return (data?.contract_hash as string) ?? "";
}

/** Attach a terms doc so the contract tab renders and can be signed. */
export async function assignTerms(eventId: string): Promise<string> {
  const db = admin();
  const { data: terms, error } = await db
    .from("TermsAndConditions")
    .insert({ name: `E2E Terms ${Date.now()}`, html_content: "<p>Test terms</p>", deleted: false })
    .select("id")
    .single();
  if (error || !terms) throw new Error(`assignTerms: terms insert failed: ${error?.message}`);
  await db.from("Events").update({ terms_and_conditions_uuid: terms.id }).eq("id", eventId);
  return terms.id as string;
}

/**
 * Record an active signature the way the signing page does, against the contract as it is now, so
 * the quote shows as signed until its terms change.
 */
export async function recordSignature(
  eventId: string,
  termsId: string,
  signerName = "E2E Signer",
): Promise<void> {
  const db = admin();
  const { error } = await db.from("ContractSignatures").insert({
    event_uuid: eventId,
    terms_and_conditions_uuid: termsId,
    signer_name: signerName,
    status: "active",
    signed_contract_hash: await getContractHash(eventId),
  });
  if (error) throw new Error(`recordSignature: insert failed: ${error.message}`);
}

/** Give the quote a two-part payment schedule, so the Pay tab has one to render. */
export async function addPaymentSchedule(eventId: string): Promise<void> {
  const db = admin();
  const { error } = await db.from("PaymentInstallments").insert([
    {
      event_uuid: eventId,
      due_date: "2026-09-01",
      percentage_bps: 6000,
      currency: "USD",
      due_on_signing: true,
    },
    { event_uuid: eventId, due_date: "2026-09-20", percentage_bps: 4000, currency: "USD" },
  ]);
  if (error) throw new Error(`addPaymentSchedule: insert failed: ${error.message}`);
}

/**
 * A two-part schedule the way a new quote has it: the first row is due on signing and has no date
 * yet, the second has one. The database writes the first row's day when the event is first booked
 * (docs/specs/payment-first-installment-on-signing.md).
 */
export async function addOnSigningSchedule(eventId: string): Promise<void> {
  const { error } = await admin()
    .from("PaymentInstallments")
    .insert([
      {
        event_uuid: eventId,
        due_date: null,
        percentage_bps: 5000,
        currency: "USD",
        due_on_signing: true,
      },
      { event_uuid: eventId, due_date: "2026-12-20", percentage_bps: 5000, currency: "USD" },
    ]);
  if (error) throw new Error(`addOnSigningSchedule: insert failed: ${error.message}`);
}

/** The date of the installment due on signing, as the database holds it (null until booked). */
export async function getFirstInstallmentDate(eventId: string): Promise<string | null> {
  const { data, error } = await admin()
    .from("PaymentInstallments")
    .select("due_date")
    .eq("event_uuid", eventId)
    .eq("due_on_signing", true)
    .single();
  if (error) throw new Error(`getFirstInstallmentDate: ${error.message}`);
  return (data?.due_date as string | null) ?? null;
}

/** Put the first installment on an earlier day, as if the event had been first booked then. */
export async function setFirstInstallmentDate(eventId: string, day: string): Promise<void> {
  const { error } = await admin()
    .from("PaymentInstallments")
    .update({ due_date: day })
    .eq("event_uuid", eventId)
    .eq("due_on_signing", true);
  if (error) throw new Error(`setFirstInstallmentDate: ${error.message}`);
}

/** Mark the event booked straight in the database, without a signature (as a manager can). */
export async function bookWithoutSignature(eventId: string): Promise<void> {
  const { error } = await admin()
    .from("Events")
    .update({ event_status: "booked" })
    .eq("id", eventId);
  if (error) throw new Error(`bookWithoutSignature: ${error.message}`);
}

/** Today's date in Toronto: YYYY-MM-DD, and as the Billing tab writes it (Nov 27, 2026). */
export function torontoToday(): { iso: string; label: string } {
  const now = new Date();
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(now);
  const label = now.toLocaleDateString("en-US", {
    timeZone: "America/Toronto",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return { iso, label };
}

/** Count active signatures for an event (asserting the guard created none). */
export async function activeSignatureCount(eventId: string): Promise<number> {
  const db = admin();
  const { count } = await db
    .from("ContractSignatures")
    .select("id", { count: "exact", head: true })
    .eq("event_uuid", eventId)
    .eq("status", "active");
  return count ?? 0;
}

/** Remove everything created for a test. */
export async function cleanupQuote(
  eventId: string,
  termsId?: string,
  contactId?: string,
): Promise<void> {
  const db = admin();
  await db.from("ContractSignatures").delete().eq("event_uuid", eventId);
  await db.from("EventLineItems").delete().eq("event_uuid", eventId);
  await db.from("PaymentInstallments").delete().eq("event_uuid", eventId);
  await db.from("Events").delete().eq("id", eventId);
  if (termsId) await db.from("TermsAndConditions").delete().eq("id", termsId);
  // After the event, which references it.
  if (contactId) await db.from("Contacts").delete().eq("id", contactId);
}

/**
 * Give a quote a sales office with a QuickBooks connection and a US address, so the form asks
 * QuickBooks for the tax rate when it opens. Returns the address id for `deleteAddress`.
 */
export async function giveQuoteOfficeAndAddress(eventId: string): Promise<string> {
  const db = admin();
  const { data: office, error: officeError } = await db
    .from("SalesOffices")
    .select("id")
    .eq("name", "Bleacher Rentals Florida LLC")
    .not("quickbook_uuid", "is", null)
    .limit(1)
    .single();
  if (officeError || !office) {
    throw new Error(`giveQuoteOfficeAndAddress: no Florida office: ${officeError?.message}`);
  }

  const { data: address, error: addressError } = await db
    .from("Addresses")
    .insert({
      street: "100 Main St",
      city: "Elkton",
      state_province: "FL",
      zip_postal: "32033",
    })
    .select("id")
    .single();
  if (addressError || !address) {
    throw new Error(`giveQuoteOfficeAndAddress: address insert failed: ${addressError?.message}`);
  }

  const { error } = await db
    .from("Events")
    .update({ sales_office_uuid: office.id, address_uuid: address.id })
    .eq("id", eventId);
  if (error) throw new Error(`giveQuoteOfficeAndAddress: event update failed: ${error.message}`);
  return address.id as string;
}

/** The tax as saved on the event, for checking what a Save wrote. */
export async function getEventTax(
  eventId: string,
): Promise<{ taxPercent: number | null; taxAmountCents: number | null }> {
  const { data, error } = await admin()
    .from("Events")
    .select("tax_percent, tax_amount_cents")
    .eq("id", eventId)
    .single();
  if (error || !data) throw new Error(`getEventTax failed: ${error?.message}`);
  return { taxPercent: data.tax_percent, taxAmountCents: data.tax_amount_cents };
}

export async function deleteAddress(addressId: string): Promise<void> {
  await admin().from("Addresses").delete().eq("id", addressId);
}

/** Change columns of an event, as the service role (a status, an owner, a signing likelihood). */
export async function updateEvent(
  eventId: string,
  patch: {
    event_status?: "draft" | "quoted" | "booked" | "unsigned_changes" | "lost";
    created_by_user_uuid?: string | null;
    signing_likelihood?: number | null;
  },
): Promise<void> {
  const { error } = await admin().from("Events").update(patch).eq("id", eventId);
  if (error) throw new Error(`updateEvent: ${error.message}`);
}

/** The `Users.id` of the seeded user with this email, so a quote can be made theirs. */
export async function userIdByEmail(email: string): Promise<string> {
  const { data, error } = await admin().from("Users").select("id").eq("email", email).single();
  if (error || !data) throw new Error(`userIdByEmail: ${error?.message ?? "not found"}`);
  return data.id as string;
}

/** What is stored in Events.signing_likelihood, read as the service role. */
export async function readSigningLikelihood(eventId: string): Promise<number | null> {
  const { data, error } = await admin()
    .from("Events")
    .select("signing_likelihood")
    .eq("id", eventId)
    .single();
  if (error || !data) throw new Error(`readSigningLikelihood: ${error?.message ?? "not found"}`);
  return data.signing_likelihood as number | null;
}
