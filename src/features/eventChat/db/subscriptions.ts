import { db } from "@/components/providers/SystemProvider";
import { typedExecute, typedWriteTransaction } from "@/lib/powersync/typedQuery";
import { ensureEventConversation } from "@/features/conversations/db/ensureEventConversation";
import { eventConversationId } from "@/features/conversations/ids";

/**
 * Adds a user to an event chat (idempotent — safe if already subscribed), creating the event's
 * conversation locally first if it is not there yet. Returns the subscription row id.
 */
export async function subscribeToEvent(eventUuid: string, userUuid: string): Promise<string> {
  return typedWriteTransaction(async (tx) => {
    const conversationUuid = await ensureEventConversation(tx, eventUuid);

    const lookup = db
      .selectFrom("ConversationSubscriptions")
      .select(["id"])
      .where("conversation_uuid", "=", conversationUuid)
      .where("user_uuid", "=", userUuid)
      .limit(1)
      .compile();
    const existing = await tx.getAll<{ id: string }>(lookup.sql, [...lookup.parameters]);
    if (existing.length > 0) return existing[0].id;

    const id = crypto.randomUUID();
    const insert = db
      .insertInto("ConversationSubscriptions")
      .values({
        id,
        conversation_uuid: conversationUuid,
        user_uuid: userUuid,
        created_at: new Date().toISOString(),
        unread: 0,
      })
      .compile();
    await tx.execute(insert.sql, [...insert.parameters]);

    // TODO: notify only the added user — "You were added to the chat" (in-app badge / email TBD).

    return id;
  });
}

/** Removes a user from an event chat so they can read but not write or manage members. */
export async function unsubscribeFromEvent(eventUuid: string, userUuid: string) {
  await typedExecute(
    db
      .deleteFrom("ConversationSubscriptions")
      .where("conversation_uuid", "=", eventConversationId(eventUuid))
      .where("user_uuid", "=", userUuid)
      .compile(),
  );
}

/** Marks the conversation unread for this user (does not clear read receipts). */
export async function markEventChatUnread(eventUuid: string, userUuid: string) {
  await typedExecute(
    db
      .updateTable("ConversationSubscriptions")
      .set({ unread: 1 })
      .where("conversation_uuid", "=", eventConversationId(eventUuid))
      .where("user_uuid", "=", userUuid)
      .compile(),
  );
}

/** Clears the conversation unread flag (e.g. when the user reads the chat). */
export async function clearEventChatUnread(eventUuid: string, userUuid: string) {
  await typedExecute(
    db
      .updateTable("ConversationSubscriptions")
      .set({ unread: 0 })
      .where("conversation_uuid", "=", eventConversationId(eventUuid))
      .where("user_uuid", "=", userUuid)
      .compile(),
  );
}
