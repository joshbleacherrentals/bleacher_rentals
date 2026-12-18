import { db } from "@/components/providers/SystemProvider";
import { typedExecute, typedWriteTransaction } from "@/lib/powersync/typedQuery";
import type { ConversationRef } from "../types";
import { ensureConversation } from "./ensureConversation";
import { insertMessageMentions, replaceMessageMentions } from "./mentions";

/** Payload for inserting a new message into a conversation. */
export type SendMessageInput = {
  conversation: ConversationRef;
  userUuid: string;
  body: string;
  /** System messages (e.g. "X joined") — rendered differently in the UI. */
  isSystem?: boolean;
  /** Users @mentioned in this message (stored in ConversationMessageMentions). */
  mentionedUserUuids?: string[];
  /** Parent message when this is a reply. */
  replyToMessageId?: string | null;
};

/**
 * Writes a chat message to the local PowerSync DB, creating the conversation locally first if it
 * is not there yet (a parent created offline). PowerSync syncs the rows to Supabase; other clients
 * pick them up reactively.
 */
export async function sendMessage(input: SendMessageInput): Promise<string> {
  const id = crypto.randomUUID();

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
        created_at: new Date().toISOString(),
      })
      .compile();
    await tx.execute(insert.sql, [...insert.parameters]);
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
