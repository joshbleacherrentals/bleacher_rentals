import { db } from "@/components/providers/SystemProvider";
import { typedExecute, typedWriteTransaction } from "@/lib/powersync/typedQuery";
import type { ConversationRef } from "../types";
import type { NotifySetting } from "../utils/chatAlerts";
import { ensureConversation } from "./ensureConversation";

/**
 * Adds a user to a conversation (idempotent — safe if already subscribed), creating the
 * conversation locally first if it is not there yet. Returns the subscription row id.
 */
export async function subscribeToConversation(
  conversation: ConversationRef,
  userUuid: string,
): Promise<string> {
  return typedWriteTransaction(async (tx) => {
    const conversationUuid = await ensureConversation(tx, conversation);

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

/** Removes a user from a conversation so they can read but not write or manage members. */
export async function unsubscribeFromConversation(conversationUuid: string, userUuid: string) {
  await typedExecute(
    db
      .deleteFrom("ConversationSubscriptions")
      .where("conversation_uuid", "=", conversationUuid)
      .where("user_uuid", "=", userUuid)
      .compile(),
  );
}

/** Marks the conversation unread for this user (does not clear read receipts). */
export async function markConversationUnread(conversationUuid: string, userUuid: string) {
  await typedExecute(
    db
      .updateTable("ConversationSubscriptions")
      .set({ unread: 1 })
      .where("conversation_uuid", "=", conversationUuid)
      .where("user_uuid", "=", userUuid)
      .compile(),
  );
}

/** Clears the conversation unread flag (e.g. when the user reads the chat). */
export async function clearConversationUnread(conversationUuid: string, userUuid: string) {
  await typedExecute(
    db
      .updateTable("ConversationSubscriptions")
      .set({ unread: 0 })
      .where("conversation_uuid", "=", conversationUuid)
      .where("user_uuid", "=", userUuid)
      .compile(),
  );
}

/** What this user hears from the conversation: every message, mentions and replies, or nothing. */
export async function setConversationNotify(
  conversationUuid: string,
  userUuid: string,
  notify: NotifySetting,
) {
  await typedExecute(
    db
      .updateTable("ConversationSubscriptions")
      .set({ notify })
      .where("conversation_uuid", "=", conversationUuid)
      .where("user_uuid", "=", userUuid)
      .compile(),
  );
}
