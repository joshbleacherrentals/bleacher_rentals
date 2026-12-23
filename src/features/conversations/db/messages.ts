import { db } from "@/components/providers/SystemProvider";
import { typedExecute, typedWriteTransaction } from "@/lib/powersync/typedQuery";
import type { ConversationRef } from "../types";
import type { NewAttachment } from "../utils/attachments";
import type { MessageGif } from "../utils/gifs";
import { ensureConversation } from "./ensureConversation";
import { insertMessageMentions, replaceMessageMentions } from "./mentions";

/** Payload for inserting a new message into a conversation. */
export type SendMessageInput = {
  /** Chosen by the caller when files were already uploaded under it; otherwise a new one. */
  id?: string;
  conversation: ConversationRef;
  userUuid: string;
  body: string;
  /** System messages (e.g. "X joined") — rendered differently in the UI. */
  isSystem?: boolean;
  /** Users @mentioned in this message (stored in ConversationMessageMentions). */
  mentionedUserUuids?: string[];
  /** Parent message when this is a reply. */
  replyToMessageId?: string | null;
  /** Files already uploaded. With at least one, `body` may be empty. */
  attachments?: NewAttachment[];
  /** A GIF from KLIPY. With one, `body` may be empty. */
  gif?: MessageGif;
};

/**
 * Writes a chat message to the local PowerSync DB, creating the conversation locally first if it
 * is not there yet (a parent created offline), and its files in the same transaction. PowerSync syncs the rows to Supabase; other clients
 * pick them up reactively.
 */
export async function sendMessage(input: SendMessageInput): Promise<string> {
  const id = input.id ?? crypto.randomUUID();
  const now = Date.now();
  const attachments = input.attachments ?? [];

  await typedWriteTransaction(async (tx) => {
    const conversationUuid = await ensureConversation(tx, input.conversation);
    const insert = db
      .insertInto("ConversationMessages")
      .values({
        id,
        conversation_uuid: conversationUuid,
        user_uuid: input.userUuid,
        body: input.body,
        is_system: input.isSystem ? 1 : 0,
        reply_to_message_id: input.replyToMessageId ?? null,
        created_at: new Date(now).toISOString(),
        gif_url: input.gif?.url ?? null,
        gif_slug: input.gif?.slug ?? null,
        gif_title: input.gif?.title ?? null,
        gif_width: input.gif?.width ?? null,
        gif_height: input.gif?.height ?? null,
      })
      .compile();
    await tx.execute(insert.sql, [...insert.parameters]);

    // After the message: the server accepts a file only on a message that is already there.
    for (const [index, file] of attachments.entries()) {
      const insertFile = db
        .insertInto("ConversationMessageAttachments")
        .values({
          id: file.id,
          message_id: id,
          user_uuid: input.userUuid,
          storage_path: file.storagePath,
          file_name: file.fileName,
          content_type: file.contentType,
          size_bytes: file.sizeBytes,
          width: file.width,
          height: file.height,
          // A millisecond apart, which keeps their order.
          created_at: new Date(now + index).toISOString(),
        })
        .compile();
      await tx.execute(insertFile.sql, [...insertFile.parameters]);
    }
  });

  const mentionTargets = (input.mentionedUserUuids ?? []).filter(
    (uuid) => uuid && uuid !== input.userUuid,
  );
  if (mentionTargets.length > 0) {
    await insertMessageMentions(id, mentionTargets);
  }

  return id;
}

export type UpdateMessageInput = {
  messageId: string;
  body: string;
  mentionedUserUuids?: string[];
};

/** Updates message body and sets edited_at. Replaces @mentions when provided. */
export async function updateMessage(input: UpdateMessageInput): Promise<void> {
  await typedExecute(
    db
      .updateTable("ConversationMessages")
      .set({
        body: input.body,
        edited_at: new Date().toISOString(),
      })
      .where("id", "=", input.messageId)
      .compile(),
  );

  if (input.mentionedUserUuids !== undefined) {
    await replaceMessageMentions(input.messageId, input.mentionedUserUuids);
  }
}
