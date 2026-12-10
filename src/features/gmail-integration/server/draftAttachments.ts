import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EMAIL_DRAFT_ATTACHMENTS_BUCKET,
  MAX_ATTACHMENTS_BYTES,
} from "@/features/companiesContacts/logic/draftAttachments";
import type { OutgoingAttachment } from "./composeMessage";

// The files a writer attached to an email in the app (see draftAttachments.ts in companiesContacts):
// uploaded to their own folder of the `email-draft-attachments` bucket and listed on the email. The send
// route reads them here with the service role, and once Gmail has the email, swaps them for the
// files of Gmail's copy, which every reader of the email can open.

type Admin = SupabaseClient<any>;

export type UploadedAttachment = {
  id: string;
  file_name: string;
  content_type: string | null;
  size_bytes: number | null;
  storage_path: string;
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The files `ids` of the email `emailId`, uploaded by `ownerUuid` into their own folder: nothing
 * else is ever read, whatever the request says. The page uploads the rows in the background, so
 * with `wait` this looks again until all are there. Throws with a message for the writer when some
 * never arrive, or when they come to more than Gmail takes.
 */
export async function findDraftAttachments(
  admin: Admin,
  params: {
    emailId: string;
    ownerUuid: string;
    ids: string[];
    wait?: { totalMs: number; everyMs: number };
    sleep?: (ms: number) => Promise<void>;
  },
): Promise<UploadedAttachment[]> {
  if (params.ids.length === 0) return [];
  const wait = params.wait ?? { totalMs: 0, everyMs: 300 };
  const sleep = params.sleep ?? delay;
  const attempts = Math.floor(wait.totalMs / wait.everyMs);

  for (let attempt = 0; ; attempt++) {
    const { data, error } = await admin
      .from("EmailMessageAttachments")
      .select("id, file_name, content_type, size_bytes, storage_path")
      .eq("email_message_uuid", params.emailId)
      .eq("draft_owner_uuid", params.ownerUuid)
      .in("id", params.ids);
    if (error) throw new Error(`Could not read the attached files: ${error.message}`);

    const own = ((data ?? []) as UploadedAttachment[]).filter((row) =>
      row.storage_path?.startsWith(`${params.ownerUuid}/`),
    );
    if (own.length === params.ids.length) {
      const bytes = own.reduce((sum, row) => sum + (row.size_bytes ?? 0), 0);
      if (bytes > MAX_ATTACHMENTS_BYTES) {
        throw new Error("The attached files come to more than Gmail's 25 MB limit.");
      }
      // In the order the writer added them.
      return params.ids.map((id) => own.find((row) => row.id === id)!);
    }
    if (attempt >= attempts) {
      throw new Error(
        "Some attached files had not finished uploading, so the email was not sent. Try again.",
      );
    }
    await sleep(wait.everyMs);
  }
}

/** The files' bytes, read from storage, ready to go into the message. */
export async function downloadAttachments(
  admin: Admin,
  rows: UploadedAttachment[],
): Promise<OutgoingAttachment[]> {
  return Promise.all(
    rows.map(async (row) => {
      const { data, error } = await admin.storage
        .from(EMAIL_DRAFT_ATTACHMENTS_BUCKET)
        .download(row.storage_path);
      if (error || !data) {
        throw new Error(`Could not read ${row.file_name}: ${error?.message ?? "it is missing"}.`);
      }
      return {
        fileName: row.file_name,
        contentType: row.content_type,
        bytes: Buffer.from(await data.arrayBuffer()),
      };
    }),
  );
}

/**
 * Once the email is sent: drops the uploaded files' rows and the files themselves. Gmail's copy
 * has the files now, and they are listed from it like any email's (saved with its body). Errors
 * are logged, never thrown: the email is sent either way.
 */
export async function removeUploadedAttachments(
  admin: Admin,
  rows: UploadedAttachment[],
): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await admin
    .from("EmailMessageAttachments")
    .delete()
    .in(
      "id",
      rows.map((row) => row.id),
    );
  if (error) console.error("Gmail send: sent, but could not drop the uploaded files' rows:", error);
  const removed = await admin.storage
    .from(EMAIL_DRAFT_ATTACHMENTS_BUCKET)
    .remove(rows.map((row) => row.storage_path));
  if (removed.error) {
    console.error("Gmail send: sent, but could not remove the uploaded files:", removed.error);
  }
}
