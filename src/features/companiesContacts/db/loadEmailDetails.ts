import { db } from "@/components/providers/SystemProvider";
import { expect, typedExecuteBatch, typedGetAll } from "@/lib/powersync/typedQuery";
import { toAttachmentRows, type ListedAttachment } from "../logic/emailAttachments";

/**
 * Saves an email's body (EmailMessageDetails) and the list of its files (EmailMessageAttachments),
 * and points the EmailMessages row at the body, in one local transaction. The details row goes
 * first so the pointer never refers to a row that is not there yet when PowerSync uploads them in
 * order. Returns the new details id.
 */
export async function saveEmailDetails(params: {
  emailMessageUuid: string;
  bodyText: string | null;
  bodyHtml: string | null;
  attachments?: readonly ListedAttachment[];
}): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await typedExecuteBatch([
    db
      .insertInto("EmailMessageDetails")
      .values({
        id,
        created_at: now,
        email_message_uuid: params.emailMessageUuid,
        body_text: params.bodyText,
        body_html: params.bodyHtml,
        attachments_listed: 1,
      })
      .compile(),
    ...attachmentInserts(params.emailMessageUuid, params.attachments ?? [], now),
    db
      .updateTable("EmailMessages")
      .set({ email_message_details_uuid: id })
      .where("id", "=", params.emailMessageUuid)
      .compile(),
  ]);

  return id;
}

/**
 * For a body saved before attachments were listed: saves the list and marks the body as listed, so
 * Gmail is not asked again.
 */
export async function saveAttachmentList(params: {
  emailMessageUuid: string;
  detailsId: string;
  attachments: readonly ListedAttachment[];
}): Promise<void> {
  await typedExecuteBatch([
    ...attachmentInserts(params.emailMessageUuid, params.attachments, new Date().toISOString()),
    db
      .updateTable("EmailMessageDetails")
      .set({ attachments_listed: 1 })
      .where("id", "=", params.detailsId)
      .compile(),
  ]);
}

function attachmentInserts(
  emailMessageUuid: string,
  attachments: readonly ListedAttachment[],
  now: string,
) {
  const rows = toAttachmentRows(emailMessageUuid, attachments, now);
  return rows.length > 0 ? [db.insertInto("EmailMessageAttachments").values(rows).compile()] : [];
}

type LoadParams = { emailMessageUuid: string; mailbox: string; googleId: string };

async function fetchAndSaveDetails(params: LoadParams): Promise<void> {
  const existing = await typedGetAll(
    db
      .selectFrom("EmailMessageDetails")
      .select(["id", "attachments_listed"])
      .where("email_message_uuid", "=", params.emailMessageUuid)
      .compile(),
    expect<{ id: string; attachments_listed: number | null }>(),
  );
  const saved = existing[0];
  if (saved?.attachments_listed) return;

  const res = await fetch(
    `/api/gmail/email?mailbox=${encodeURIComponent(params.mailbox)}&id=${encodeURIComponent(params.googleId)}`,
  );
  const body: {
    error?: string;
    text?: string | null;
    html?: string | null;
    attachments?: ListedAttachment[];
  } | null = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Could not load the email (${res.status}).`);

  const attachments = Array.isArray(body?.attachments) ? body.attachments : [];
  if (saved) {
    await saveAttachmentList({
      emailMessageUuid: params.emailMessageUuid,
      detailsId: saved.id,
      attachments,
    });
    return;
  }

  await saveEmailDetails({
    emailMessageUuid: params.emailMessageUuid,
    bodyText: body?.text ?? null,
    bodyHtml: body?.html ?? null,
    attachments,
  });
}

// Loads in progress, by email. The open email and a forward of it can both ask for its body at the
// same moment; the second asks the first rather than fetching and saving it again, which would
// leave two bodies for one email.
const inFlight = new Map<string, Promise<void>>();

/**
 * Loads an email's body and the list of its files from Gmail the first time they are needed, and
 * saves them. A body saved before files were listed only gets its list. `mailbox` and
 * `googleId` say which mailbox's copy to read (EmailMessages.mailbox and .google_id). Does nothing
 * when both are already saved, and a second call while the first is still running waits for
 * it instead of loading again, so the body is never saved twice.
 */
export function loadEmailDetails(params: LoadParams): Promise<void> {
  const running = inFlight.get(params.emailMessageUuid);
  if (running) return running;

  const load = fetchAndSaveDetails(params).finally(() => {
    inFlight.delete(params.emailMessageUuid);
  });
  inFlight.set(params.emailMessageUuid, load);
  return load;
}
