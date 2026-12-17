import type { SupabaseClient } from "@supabase/supabase-js";

export type ShownContact = { contactUuid: string; email: string | null };

type ContactRow = { id: string; email: string | null; deleted: boolean } | null;

/**
 * The contact the public quote page shows as the client: the finance contact when the event has
 * one, otherwise the event's contact (the rule of `buildQuoteDocumentData`). Null when the event
 * has none, or that contact is deleted, or the read fails. Server only (service role).
 * See docs/specs/marketing-consent-plan.md D3.
 */
export async function resolveShownContact(
  supabase: SupabaseClient,
  eventId: string,
): Promise<ShownContact | null> {
  const { data, error } = await supabase
    .from("Events")
    .select(
      `
      Contacts!Events_contact_uuid_fkey ( id, email, deleted ),
      financeContact:Contacts!Events_finance_contact_uuid_fkey ( id, email, deleted )
    `,
    )
    .eq("id", eventId)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as { Contacts: ContactRow; financeContact: ContactRow };
  const shown = row.financeContact ?? row.Contacts;
  if (!shown || shown.deleted) return null;
  return { contactUuid: shown.id, email: shown.email };
}
