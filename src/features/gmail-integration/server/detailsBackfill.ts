import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fillEmailDetails,
  supabaseDetailsStore,
  type DetailsTarget,
  type FillResult,
} from "./emailDetails";

// Dev Tools → Email Bodies Backfill: saves the body and files of every email saved before bodies
// were saved with the email. The page calls it again and again until nothing is left.

/** Emails per call: about 10 seconds of Gmail at 4 at a time, well inside the 60 allowed. */
export const BACKFILL_BATCH = 40;

export type DetailsBackfillResult = FillResult & {
  /** Emails still to do after this batch, failures included. */
  remaining: number;
};

/**
 * The next emails to do, newest first: those with no body yet, then those whose body was saved
 * before files were listed (attachments_listed null). `skip` leaves out ids that already failed in
 * this run, so one email Gmail keeps refusing cannot stall the rest.
 */
export async function nextBackfillTargets(
  admin: SupabaseClient<any>,
  limit: number,
  skip: readonly string[] = [],
): Promise<{ targets: DetailsTarget[]; remaining: number }> {
  const notSkipped = skip.length > 0 ? `(${skip.join(",")})` : null;

  let withoutBody = admin
    .from("EmailMessages")
    .select("id, mailbox, google_id", { count: "exact" })
    .is("email_message_details_uuid", null)
    .not("google_id", "is", null)
    .order("date", { ascending: false })
    .limit(limit);
  if (notSkipped) withoutBody = withoutBody.not("id", "in", notSkipped);
  const first = await withoutBody;
  if (first.error) throw new Error(first.error.message);

  let unlisted = admin
    .from("EmailMessageDetails")
    .select(
      "email_message_uuid, email:EmailMessages!emailmessagedetails_email_message_uuid_fkey!inner(id, mailbox, google_id)",
      {
        count: "exact",
      },
    )
    .is("attachments_listed", null)
    .limit(Math.max(0, limit - first.data.length));
  if (notSkipped) unlisted = unlisted.not("email_message_uuid", "in", notSkipped);
  const second = await unlisted;
  if (second.error) throw new Error(second.error.message);

  const targets: DetailsTarget[] = [
    ...(first.data as { id: string; mailbox: string; google_id: string }[]).map((row) => ({
      id: row.id,
      mailbox: row.mailbox,
      googleId: row.google_id,
    })),
    ...(second.data as any[])
      .map((row) => row.email as { id: string; mailbox: string; google_id: string | null })
      .filter((email) => !!email.google_id)
      .map((email) => ({ id: email.id, mailbox: email.mailbox, googleId: email.google_id! })),
  ].slice(0, limit);

  return { targets, remaining: (first.count ?? 0) + (second.count ?? 0) };
}

export async function runDetailsBackfill(
  admin: SupabaseClient<any>,
  skip: readonly string[],
): Promise<DetailsBackfillResult> {
  const { targets, remaining } = await nextBackfillTargets(admin, BACKFILL_BATCH, skip);
  const result = await fillEmailDetails({ targets, store: supabaseDetailsStore(admin) });
  return { ...result, remaining: Math.max(0, remaining - result.saved - result.gone) };
}
