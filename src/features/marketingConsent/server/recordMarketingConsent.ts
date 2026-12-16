import type { SupabaseClient } from "@supabase/supabase-js";
import { marketingConsentLabel } from "../consentText";
import { shouldOfferMarketingConsent } from "../logic/offerRule";
import { buildSenderLine } from "../logic/senderLine";
import { resolveShownContact } from "./resolveShownContact";

export type RecordResult = { stored: boolean; reason?: string };

const DEFAULT_OFFICE_NAME = "Bleacher Rentals";

type OfficeRow = {
  name: string;
  phone: string | null;
  Addresses: { street: string | null; zip_postal: string | null } | null;
};

/**
 * Stores the marketing-consent proof for a signing the route has just saved. Everything stored
 * comes from the database and the code: the request only says "ticked" and which language the
 * page showed. It never throws and never blocks signing: a failure is logged and reported as
 * `stored: false`. No IP address and no user agent are read or stored.
 * See docs/specs/marketing-consent-03-record-on-signing.md §2.
 */
export async function recordMarketingConsent(
  supabase: SupabaseClient,
  input: { eventId: string; signatureId: string; marketingConsent: unknown },
): Promise<RecordResult> {
  try {
    const raw = input.marketingConsent;
    if (raw === undefined || raw === null) return { stored: false, reason: "not_ticked" };

    const language = typeof raw === "object" ? (raw as { language?: unknown }).language : undefined;
    if (language !== "en" && language !== "fr") return { stored: false, reason: "bad_language" };

    const consentText = marketingConsentLabel(language);
    if (consentText === null) return { stored: false, reason: "no_text" };

    const contact = await resolveShownContact(supabase, input.eventId);
    if (!contact || contact.email === null || contact.email.trim() === "") {
      return { stored: false, reason: "no_contact_email" };
    }

    const { data: existing, error: readError } = await supabase
      .from("MarketingConsents")
      .select("email")
      .eq("contact_uuid", contact.contactUuid);
    if (readError) throw readError;
    const consentEmails = ((existing ?? []) as { email: string }[]).map((r) => r.email);
    if (!shouldOfferMarketingConsent({ email: contact.email, consentEmails })) {
      return { stored: false, reason: "not_offered" };
    }

    const senderLine = await buildEventSenderLine(supabase, input.eventId);

    const { error } = await supabase.from("MarketingConsents").insert({
      contact_uuid: contact.contactUuid,
      email: contact.email,
      event_uuid: input.eventId,
      contract_signature_uuid: input.signatureId,
      language,
      consent_text: consentText,
      sender_line: senderLine,
    });
    if (error) {
      console.error("[marketing-consent] insert failed (signature still saved):", error);
      return { stored: false, reason: "insert_failed" };
    }
    return { stored: true };
  } catch (e) {
    console.error("[marketing-consent] failed (signature still saved):", e);
    return { stored: false, reason: "error" };
  }
}

/** The line the page shows: the event's sales office as `buildQuoteDocumentData` reads it. */
async function buildEventSenderLine(supabase: SupabaseClient, eventId: string): Promise<string> {
  const { data: event } = await supabase
    .from("Events")
    .select("sales_office_uuid")
    .eq("id", eventId)
    .maybeSingle();
  const officeId =
    (event as { sales_office_uuid: string | null } | null)?.sales_office_uuid ?? null;

  let office: OfficeRow | null = null;
  if (officeId) {
    const { data } = await supabase
      .from("SalesOffices")
      .select("name, phone, Addresses!SalesOffices_address_uuid_fkey ( street, zip_postal )")
      .eq("id", officeId)
      .single();
    office = data as OfficeRow | null;
  }
  return buildSenderLine({
    name: office?.name ?? DEFAULT_OFFICE_NAME,
    street: office?.Addresses?.street ?? "",
    zip: office?.Addresses?.zip_postal ?? "",
    phone: office?.phone ?? "",
  });
}
