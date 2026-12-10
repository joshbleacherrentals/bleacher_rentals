import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { toAttachmentRows } from "@/features/companiesContacts/logic/emailAttachments";
import { getDelegatedAccessToken, GMAIL_READONLY_SCOPE } from "./delegatedAuth";
import { readEmailContent, type EmailContent } from "./emailContent";
import { GmailApiError } from "./gmailMessages";

// Saves an email's body (EmailMessageDetails) and the list of its files (EmailMessageAttachments)
// on the server, and points the email at its body. Done when the server saves an email (a Gmail
// push, the daily sync), when one is sent, the first time an email without a body is opened, and
// by the Email Bodies backfill. The browser only reads bodies, straight from Supabase: they are not
// synced through PowerSync, because every body in every browser would grow without end.

/** An EmailMessages row whose body is to be saved: its id, and which mailbox's copy to read. */
export type DetailsTarget = { id: string; mailbox: string; googleId: string };

/** What is saved for an email. `null` content: Gmail no longer has it, so the body stays empty. */
export type DetailsContent = Pick<EmailContent, "text" | "html" | "attachments">;

export type DetailsRows = {
  details: {
    email_message_uuid: string;
    body_text: string | null;
    body_html: string | null;
    attachments_listed: true;
  };
  attachments: {
    id: string;
    created_at: string;
    email_message_uuid: string;
    part_id: string;
    file_name: string;
    content_type: string | null;
    size_bytes: number | null;
    content_id: string | null;
    is_inline: boolean;
  }[];
};

/** The rows to save for one email. Pure. */
export function detailsRowsFor(
  emailMessageUuid: string,
  content: DetailsContent | null,
  now: string,
  newId: () => string = () => crypto.randomUUID(),
): DetailsRows {
  return {
    details: {
      email_message_uuid: emailMessageUuid,
      body_text: content?.text ?? null,
      body_html: content?.html ?? null,
      attachments_listed: true,
    },
    attachments: toAttachmentRows(emailMessageUuid, content?.attachments ?? [], now, newId).map(
      (row) => ({ ...row, is_inline: row.is_inline === 1 }),
    ),
  };
}

/** Where the rows are written. The real one is supabaseDetailsStore; tests use their own. */
export type DetailsStore = {
  /** Saves (or replaces) the email's body and returns its id. */
  saveDetails(row: DetailsRows["details"]): Promise<string>;
  /** Saves the files, skipping any already saved. */
  saveAttachments(rows: DetailsRows["attachments"]): Promise<void>;
  /** Points the email at its body. */
  pointAt(emailMessageUuid: string, detailsId: string): Promise<void>;
};

export async function saveDetailsRows(store: DetailsStore, rows: DetailsRows): Promise<string> {
  const detailsId = await store.saveDetails(rows.details);
  if (rows.attachments.length > 0) await store.saveAttachments(rows.attachments);
  await store.pointAt(rows.details.email_message_uuid, detailsId);
  return detailsId;
}

/** Reads one email from Gmail as its mailbox; null when Gmail no longer has it. */
export type ReadContent = (target: DetailsTarget) => Promise<DetailsContent | null>;

export const readFromGmail: ReadContent = async ({ mailbox, googleId }) => {
  const accessToken = await getDelegatedAccessToken({
    subject: mailbox,
    scopes: [GMAIL_READONLY_SCOPE],
  });
  try {
    return (await readEmailContent(accessToken, googleId)).content;
  } catch (error) {
    // 404: deleted from that mailbox. 400: an id Gmail cannot read. Neither will ever work.
    if (error instanceof GmailApiError && (error.status === 404 || error.status === 400)) {
      return null;
    }
    throw error;
  }
};

export type FillResult = {
  saved: number;
  /** Gmail no longer has them: saved with an empty body, so they are not tried again. */
  gone: number;
  failed: { id: string; error: string }[];
  /** Not tried because `stopAt` came first: still without a body, for the next call. */
  notStarted: number;
};

/**
 * Reads each email from Gmail and saves its body and files, `concurrency` at a time. One failing
 * does not stop the others; it is reported and left without a body, so it is tried again later.
 * With `stopAt` (a time in ms, by `clock`), no email is started after it: a route stops before
 * its time limit and the emails it did not reach are counted in `notStarted`.
 */
export async function fillEmailDetails(params: {
  targets: readonly DetailsTarget[];
  store: DetailsStore;
  read?: ReadContent;
  concurrency?: number;
  now?: () => string;
  stopAt?: number;
  clock?: () => number;
}): Promise<FillResult> {
  const read = params.read ?? readFromGmail;
  const now = params.now ?? (() => new Date().toISOString());
  const clock = params.clock ?? Date.now;
  const result: FillResult = { saved: 0, gone: 0, failed: [], notStarted: 0 };

  let next = 0;
  const worker = async () => {
    while (next < params.targets.length) {
      if (params.stopAt !== undefined && clock() >= params.stopAt) return;
      const target = params.targets[next++];
      try {
        const content = await read(target);
        await saveDetailsRows(params.store, detailsRowsFor(target.id, content, now()));
        if (content) result.saved++;
        else result.gone++;
      } catch (error: any) {
        result.failed.push({ id: target.id, error: String(error?.message ?? error) });
      }
    }
  };
  const workers = Math.max(1, Math.min(params.concurrency ?? 4, params.targets.length));
  await Promise.all(Array.from({ length: workers }, worker));
  result.notStarted = params.targets.length - next;
  return result;
}

/** The store for the real database, through the service-role client (row-level security off). */
export function supabaseDetailsStore(admin: SupabaseClient<any>): DetailsStore {
  return {
    async saveDetails(row) {
      const { data, error } = await admin
        .from("EmailMessageDetails")
        .upsert(row, { onConflict: "email_message_uuid" })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return (data as { id: string }).id;
    },

    async saveAttachments(rows) {
      const { error } = await admin
        .from("EmailMessageAttachments")
        .upsert(rows, { onConflict: "email_message_uuid,part_id", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },

    async pointAt(emailMessageUuid, detailsId) {
      const { error } = await admin
        .from("EmailMessages")
        .update({ email_message_details_uuid: detailsId })
        .eq("id", emailMessageUuid);
      if (error) throw new Error(error.message);
    },
  };
}

/** Of these EmailMessages ids, the ones still without a body that Gmail can be asked for. */
export async function targetsWithoutDetails(
  admin: SupabaseClient<any>,
  emailIds: readonly string[],
): Promise<DetailsTarget[]> {
  const targets: DetailsTarget[] = [];
  for (let i = 0; i < emailIds.length; i += 100) {
    const { data, error } = await admin
      .from("EmailMessages")
      .select("id, mailbox, google_id")
      .in("id", emailIds.slice(i, i + 100))
      .is("email_message_details_uuid", null)
      .not("google_id", "is", null);
    if (error) throw new Error(error.message);
    for (const row of data as { id: string; mailbox: string; google_id: string }[]) {
      targets.push({ id: row.id, mailbox: row.mailbox, googleId: row.google_id });
    }
  }
  return targets;
}
