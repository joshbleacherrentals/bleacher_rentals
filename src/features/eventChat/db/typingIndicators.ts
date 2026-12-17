import { db } from "@/components/providers/SystemProvider";
import { typedWriteTransaction } from "@/lib/powersync/typedQuery";
import { eventConversationId, typingIndicatorId } from "@/features/conversations/ids";

/**
 * Upserts a typing indicator for the current user on an event chat.
 * Other clients read ConversationTypingIndicators reactively to show "X is typing…".
 *
 * One row per (conversation, user). The lookup and the write share one write transaction, so two
 * quick keystrokes cannot both insert, and a new row gets the stable `typingIndicatorId`, so
 * another device's or tab's row merges on upload instead of breaking the unique constraint.
 */
export async function setEventTyping(eventUuid: string, userUuid: string, isTyping: boolean) {
  const conversationUuid = eventConversationId(eventUuid);
  const newId = await typingIndicatorId(conversationUuid, userUuid);
  const updatedAt = new Date().toISOString();

  await typedWriteTransaction(async (tx) => {
    const lookup = db
      .selectFrom("ConversationTypingIndicators")
      .select(["id"])
      .where("conversation_uuid", "=", conversationUuid)
      .where("user_uuid", "=", userUuid)
      .limit(1)
      .compile();
    const rows = await tx.getAll<{ id: string }>(lookup.sql, [...lookup.parameters]);

    const write =
      rows.length > 0
        ? // Existing row: flip is_typing and bump updated_at (used for stale detection).
          db
            .updateTable("ConversationTypingIndicators")
            .set({ is_typing: isTyping ? 1 : 0, updated_at: updatedAt })
            .where("id", "=", rows[0].id)
            .compile()
        : db
            .insertInto("ConversationTypingIndicators")
            .values({
              id: newId,
              conversation_uuid: conversationUuid,
              user_uuid: userUuid,
              is_typing: isTyping ? 1 : 0,
              updated_at: updatedAt,
            })
            .compile();
    await tx.execute(write.sql, [...write.parameters]);
  });
}
