import type { SupabaseClient } from "@supabase/supabase-js";
import { shouldOfferMarketingConsent } from "../logic/offerRule";
import { resolveShownContact } from "./resolveShownContact";

/**
 * Whether the Approve & Sign tab shows the marketing-consent box for this event. Any error gives
 * false: the box is simply not shown and signing is untouched. Returns only a boolean.
 * See docs/specs/marketing-consent-02-checkbox-and-sender-line.md §2.
 */
export async function marketingConsentOffered(
  supabase: SupabaseClient,
  eventId: string,
): Promise<boolean> {
  try {
    const contact = await resolveShownContact(supabase, eventId);
    if (!contact) return false;
    const { data, error } = await supabase
      .from("MarketingConsents")
      .select("email")
      .eq("contact_uuid", contact.contactUuid);
    if (error) return false;
    const consentEmails = ((data ?? []) as { email: string }[]).map((r) => r.email);
    return shouldOfferMarketingConsent({ email: contact.email, consentEmails });
  } catch {
    return false;
  }
}
