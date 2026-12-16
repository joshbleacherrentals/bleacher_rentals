import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role fixtures for the marketing-consent specs
 * (docs/specs/marketing-consent-03-record-on-signing.md §5). They run in the Node side of the test.
 *
 * A consent row can never be deleted (append-only trigger, docs/specs/marketing-consent-01-table.md),
 * and it keeps its event, contact and signature alive. So a test that ticked the box cannot clean up
 * with `cleanupQuote`: `retireQuote` hides the event instead, and the rows stay until the next
 * `supabase db reset`. Written, not run locally (standing instruction: no Playwright runs here).
 */
function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("e2e helper needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export type ConsentRow = {
  contact_uuid: string;
  email: string;
  event_uuid: string;
  contract_signature_uuid: string;
  language: string;
  consent_text: string;
  sender_line: string;
};

/** A fresh contact with an email (null for none), shown as the client of the event. */
export async function giveEventContact(
  eventId: string,
  email: string | null,
  preferredLanguage: "english" | "french" = "english",
): Promise<string> {
  const db = admin();
  const { data, error } = await db
    .from("Contacts")
    .insert({
      first_name: "Consent",
      last_name: `Contact ${Date.now()}${Math.floor(Math.random() * 1000)}`,
      email,
      preferred_language: preferredLanguage,
      deleted: false,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(`giveEventContact: ${error?.message}`);
  await attachContact(eventId, data.id as string);
  return data.id as string;
}

export async function attachContact(eventId: string, contactId: string): Promise<void> {
  const { error } = await admin()
    .from("Events")
    .update({ contact_uuid: contactId })
    .eq("id", eventId);
  if (error) throw new Error(`attachContact: ${error.message}`);
}

export async function setContactEmail(contactId: string, email: string): Promise<void> {
  const { error } = await admin().from("Contacts").update({ email }).eq("id", contactId);
  if (error) throw new Error(`setContactEmail: ${error.message}`);
}

/** Put the quote on the seeded Ontario ("Bleacher Rentals") or Florida office. */
export async function setQuoteOffice(
  eventId: string,
  office: "ontario" | "florida",
): Promise<string> {
  const db = admin();
  const name = office === "florida" ? "Bleacher Rentals Florida LLC" : "Bleacher Rentals";
  const { data, error } = await db
    .from("SalesOffices")
    .select("id")
    .eq("name", name)
    .limit(1)
    .single();
  if (error || !data) throw new Error(`setQuoteOffice: no office ${name}: ${error?.message}`);
  const { error: updateError } = await db
    .from("Events")
    .update({ sales_office_uuid: data.id })
    .eq("id", eventId);
  if (updateError) throw new Error(`setQuoteOffice: ${updateError.message}`);
  return name;
}

export async function consentRows(eventId: string): Promise<ConsentRow[]> {
  const { data, error } = await admin()
    .from("MarketingConsents")
    .select(
      "contact_uuid, email, event_uuid, contract_signature_uuid, language, consent_text, sender_line",
    )
    .eq("event_uuid", eventId);
  if (error) throw new Error(`consentRows: ${error.message}`);
  return (data ?? []) as ConsentRow[];
}

export async function consentRowsForContact(contactId: string): Promise<number> {
  const { count, error } = await admin()
    .from("MarketingConsents")
    .select("id", { count: "exact", head: true })
    .eq("contact_uuid", contactId);
  if (error) throw new Error(`consentRowsForContact: ${error.message}`);
  return count ?? 0;
}

export async function activeSignatureId(eventId: string): Promise<string | null> {
  const { data } = await admin()
    .from("ContractSignatures")
    .select("id")
    .eq("event_uuid", eventId)
    .eq("status", "active")
    .maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

/** Hide an event that has consents (it cannot be deleted); see the note at the top. */
export async function retireQuote(eventId: string): Promise<void> {
  await admin().from("Events").update({ deleted: true }).eq("id", eventId);
}
