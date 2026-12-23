import { db } from "@/components/providers/SystemProvider";
import { typedWriteTransaction } from "@/lib/powersync/typedQuery";
import { messageReactionId } from "../ids";

/**
 * Adds the user's reaction to a message, or takes it back if it is there. Taking it back is a soft
 * delete, and reacting again reuses the row: one row per message, person and emoji. The read and the
 * write share a transaction, so a double click adds then removes instead of writing twice.
 */
export async function toggleMessageReaction(
  messageId: string,
  userUuid: string,
  emoji: string,
): Promise<void> {
  const id = await messageReactionId(messageId, userUuid, emoji);

  await typedWriteTransaction(async (tx) => {
    const lookup = db
      .selectFrom("ConversationMessageReactions")
      .select(["id", "deleted_at"])
      .where("message_id", "=", messageId)
      .where("user_uuid", "=", userUuid)
      .where("emoji", "=", emoji)
      .limit(1)
      .compile();
    const [existing] = await tx.getAll<{ id: string; deleted_at: string | null }>(lookup.sql, [
      ...lookup.parameters,
    ]);

    const now = new Date().toISOString();
    const write = existing
      ? db
          .updateTable("ConversationMessageReactions")
          // Added again: it counts from now, so its pill goes after the others.
          .set(existing.deleted_at ? { deleted_at: null, created_at: now } : { deleted_at: now })
          .where("id", "=", existing.id)
          .compile()
      : db
          .insertInto("ConversationMessageReactions")
          .values({
            id,
            message_id: messageId,
            user_uuid: userUuid,
            emoji,
            created_at: now,
            deleted_at: null,
          })
          .compile();
    await tx.execute(write.sql, [...write.parameters]);
  });
}
