import { db } from "@/components/providers/SystemProvider";
import { typedExecute, typedWriteTransaction } from "@/lib/powersync/typedQuery";
import { ensureEventConversation } from "@/features/conversations/db/ensureEventConversation";
import { insertEventMessageMentions, replaceEventMessageMentions } from "./mentions";

/** Payload for inserting a new message into an event's conversation. */
export type SendEventMessageInput = {
  eventUuid: string;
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
 * Writes a chat message to the local PowerSync DB for one event's conversation, creating the
 * conversation locally first if it is not there yet (an event created offline). PowerSync syncs
 * the rows to Supabase; other clients pick them up reactively.
 */
export async function sendEventMessage(input: SendEventMessageInput): Promise<string> {
  const id = crypto.randomUUID();

  await typedWriteTransaction(async (tx) => {
    const conversationUuid = await ensureEventConversation(tx, input.eventUuid);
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
    await insertEventMessageMentions(id, mentionTargets);
  }

  return id;
}

export type UpdateEventMessageInput = {
  messageId: string;
  body: string;
  mentionedUserUuids?: string[];
};

/** Updates message body and sets edited_at. Replaces @mentions when provided. */
export async function updateEventMessage(input: UpdateEventMessageInput): Promise<void> {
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
    await replaceEventMessageMentions(input.messageId, input.mentionedUserUuids);
  }
}
