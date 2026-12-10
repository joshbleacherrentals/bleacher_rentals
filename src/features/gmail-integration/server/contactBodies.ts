import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fillEmailDetails,
  supabaseDetailsStore,
  type DetailsTarget,
  type FillResult,
} from "./emailDetails";

// "Pull from Gmail" saves a contact's emails in the browser (PowerSync uploads them); this then
// saves their bodies on the server. Each call does what it can before its time is up and says how
// many are left, so the page calls again and picks up where the last call stopped. Whatever is
// still left when the page gives up (or is closed) gets its body on first open, or by the backfill.

/** Emails looked at per call: more than a call gets through before CONTACT_BODIES_BUDGET_MS. */
export const CONTACT_BODIES_BATCH = 200;
/** No email is started after this much of a call: room to finish the ones under way within 60s. */
export const CONTACT_BODIES_BUDGET_MS = 40_000;
/** Gmail reads at once. */
const CONCURRENCY = 6;

export type ContactBodiesResult = FillResult & {
  /** This contact's emails still without a body after this call, failures included. */
  remaining: number;
};

/**
 * The contact's emails without a body that Gmail can be asked for, newest first, and how many
 * there are in all. `skip` leaves out ids that already failed in this run.
 */
export async function contactTargetsWithoutBody(
  admin: SupabaseClient<any>,
  contactUuid: string,
  limit: number,
  skip: readonly string[] = [],
): Promise<{ targets: DetailsTarget[]; remaining: number }> {
  let query = admin
    .from("EmailMessages")
    .select("id, mailbox, google_id, ContactEmailMessages!inner(contact_uuid)", {
      count: "exact",
    })
    .eq("ContactEmailMessages.contact_uuid", contactUuid)
    .is("email_message_details_uuid", null)
    .not("google_id", "is", null)
    .order("date", { ascending: false })
    .limit(limit);
  if (skip.length > 0) query = query.not("id", "in", `(${skip.join(",")})`);
  const { data, count, error } = await query;
  if (error) throw new Error(error.message);

  return {
    targets: (data as { id: string; mailbox: string; google_id: string }[]).map((row) => ({
      id: row.id,
      mailbox: row.mailbox,
      googleId: row.google_id,
    })),
    remaining: count ?? 0,
  };
}

/** Saves the bodies of a contact's emails that have none, until the time budget is spent. */
export async function fillContactBodies(
  admin: SupabaseClient<any>,
  contactUuid: string,
  skip: readonly string[],
  startedAt = Date.now(),
): Promise<ContactBodiesResult> {
  const { targets, remaining } = await contactTargetsWithoutBody(
    admin,
    contactUuid,
    CONTACT_BODIES_BATCH,
    skip,
  );
  const result = await fillEmailDetails({
    targets,
    store: supabaseDetailsStore(admin),
    concurrency: CONCURRENCY,
    stopAt: startedAt + CONTACT_BODIES_BUDGET_MS,
  });
  return { ...result, remaining: Math.max(0, remaining - result.saved - result.gone) };
}
