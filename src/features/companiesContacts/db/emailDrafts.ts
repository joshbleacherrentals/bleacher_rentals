import { db } from "@/components/providers/SystemProvider";
import { typedExecute, typedExecuteBatch } from "@/lib/powersync/typedQuery";
import { uploadPartId } from "../logic/draftAttachments";
import { buildNewDraft, draftToSending, draftUpdate, type DraftInput } from "../logic/emailDraft";
import { rememberPendingBody, type PendingBody } from "../logic/pendingBodies";

// Drafts are saved on this device and uploaded by PowerSync, like every other write, so typing
// works offline and nothing waits on the network. See emailDraft.ts for what a draft is.

/** Saves a new draft: the email, as its writer's draft, and its link to the contact. */
export async function saveNewDraft(input: DraftInput): Promise<void> {
  const { message, link } = buildNewDraft({ ...input, linkId: crypto.randomUUID() });
  await typedExecuteBatch([
    db.insertInto("EmailMessages").values(message).compile(),
    db.insertInto("ContactEmailMessages").values(link).compile(),
  ]);
}

/** Brings a saved draft up to date. Does nothing once it is no longer a draft (it was sent). */
export async function updateDraft(input: DraftInput): Promise<void> {
  await typedExecute(
    db
      .updateTable("EmailMessages")
      .set(draftUpdate(input))
      .where("id", "=", input.id)
      .where("status", "=", "draft")
      .compile(),
  );
}

/**
 * Turns a draft into an email being sent (the server then sends it: see sendPendingEmail), and
 * keeps what it will look like in this tab until the server has saved its body.
 */
export async function sendDraft(
  input: Omit<DraftInput, "ownerUuid">,
  shown: PendingBody,
): Promise<void> {
  await typedExecute(
    db
      .updateTable("EmailMessages")
      .set(draftToSending(input))
      .where("id", "=", input.id)
      .where("status", "=", "draft")
      .compile(),
  );
  rememberPendingBody(input.id, shown);
}

/** Lists a file, already in storage, on its draft. */
export async function addDraftAttachment(row: {
  id: string;
  draftId: string;
  ownerUuid: string;
  fileName: string;
  contentType: string | null;
  sizeBytes: number;
  storagePath: string;
}): Promise<void> {
  await typedExecute(
    db
      .insertInto("EmailMessageAttachments")
      .values({
        id: row.id,
        created_at: new Date().toISOString(),
        email_message_uuid: row.draftId,
        part_id: uploadPartId(row.id),
        file_name: row.fileName,
        content_type: row.contentType,
        size_bytes: row.sizeBytes,
        content_id: null,
        is_inline: 0,
        storage_path: row.storagePath,
        draft_owner_uuid: row.ownerUuid,
      })
      .compile(),
  );
}

/** Takes a file off a draft. Its stored copy is removed by the caller. */
export async function removeDraftAttachment(id: string): Promise<void> {
  await typedExecute(
    db
      .deleteFrom("EmailMessageAttachments")
      .where("id", "=", id)
      .where("draft_owner_uuid", "is not", null)
      .compile(),
  );
}

/**
 * Throws a draft away, with its files' rows (on the server they go with it anyway; here they are
 * dropped at once so the box forgets them too). The stored files are removed by the caller.
 */
export async function deleteDraft(id: string): Promise<void> {
  await typedExecuteBatch([
    db
      .deleteFrom("EmailMessageAttachments")
      .where("email_message_uuid", "=", id)
      .where("draft_owner_uuid", "is not", null)
      .compile(),
    db.deleteFrom("EmailMessages").where("id", "=", id).where("status", "=", "draft").compile(),
  ]);
}
