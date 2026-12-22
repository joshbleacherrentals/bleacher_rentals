import type { Transaction } from "@powersync/web";
import { db } from "@/components/providers/SystemProvider";
import { expect, typedGetAll, typedWriteTransaction } from "@/lib/powersync/typedQuery";
import type { ConversationRef } from "../types";
import { ensureConversation } from "./ensureConversation";

export { clearConversationUnread, markConversationUnread } from "./subscriptions";

/** A system message ("X added Y to the conversation.") and the user it is posted as. */
export type ChatSystemMessage = { userUuid: string; body: string };

/** Inserts the same ConversationMessages row `sendMessage` writes for a system message. */
async function insertSystemMessage(
  tx: Transaction,
  conversationUuid: string,
  message: ChatSystemMessage,
): Promise<void> {
  const insert = db
    .insertInto("ConversationMessages")
    .values({
      id: crypto.randomUUID(),
      conversation_uuid: conversationUuid,
      user_uuid: message.userUuid,
      body: message.body,
      is_system: 1,
      reply_to_message_id: null,
      created_at: new Date().toISOString(),
    })
    .compile();
  await tx.execute(insert.sql, [...insert.parameters]);
}

/**
 * Adds a user to a conversation and posts the system message, in one write transaction: both are
 * written or neither (they used to be three separate calls, so the subscription could be written
 * and the message fail). Idempotent like `subscribeToConversation`: a user who is already
 * subscribed keeps the subscription, and the message is still posted. Returns the subscription
 * row id.
 */
export async function addConversationMember(
  conversation: ConversationRef,
  targetUserUuid: string,
  message: ChatSystemMessage | null,
): Promise<string> {
  return typedWriteTransaction(async (tx) => {
    const conversationUuid = await ensureConversation(tx, conversation);
    const lookup = db
      .selectFrom("ConversationSubscriptions")
      .select(["id"])
      .where("conversation_uuid", "=", conversationUuid)
      .where("user_uuid", "=", targetUserUuid)
      .limit(1)
      .compile();
    const existing = await tx.getAll<{ id: string }>(lookup.sql, [...lookup.parameters]);

    let subscriptionId: string;
    if (existing.length > 0) {
      subscriptionId = existing[0].id;
    } else {
      subscriptionId = crypto.randomUUID();
      const insert = db
        .insertInto("ConversationSubscriptions")
        .values({
          id: subscriptionId,
          conversation_uuid: conversationUuid,
          user_uuid: targetUserUuid,
          created_at: new Date().toISOString(),
          unread: 0,
        })
        .compile();
      await tx.execute(insert.sql, [...insert.parameters]);
    }

    if (message) await insertSystemMessage(tx, conversationUuid, message);
    return subscriptionId;
  });
}

/**
 * Removes a user from a conversation and posts the system message, in one write transaction:
 * both are written or neither. A user who is not subscribed loses nothing, and the message is
 * still posted, as before.
 */
export async function removeConversationMember(
  conversation: ConversationRef,
  targetUserUuid: string,
  message: ChatSystemMessage | null,
): Promise<void> {
  await typedWriteTransaction(async (tx) => {
    if (message) await ensureConversation(tx, conversation);
    const remove = db
      .deleteFrom("ConversationSubscriptions")
      .where("conversation_uuid", "=", conversation.id)
      .where("user_uuid", "=", targetUserUuid)
      .compile();
    await tx.execute(remove.sql, [...remove.parameters]);

    if (message) await insertSystemMessage(tx, conversation.id, message);
  });
}

/** Unsubscribe the current user and post a system leave message. */
export async function leaveConversation(
  conversation: ConversationRef,
  userUuid: string,
  actorName: string,
) {
  await removeConversationMember(conversation, userUuid, {
    userUuid,
    body: `${actorName} left the chat.`,
  });
}

/**
 * Adds the people a message mentioned who are not in the conversation yet, each with the usual
 * "X added Y" line. Call it after the message is written. Each person is a write transaction of
 * their own, apart from the message's: when someone else has just added the same person, the server
 * refuses the second subscription, and what is refused takes the rest of its transaction with it.
 */
export async function addMentionedMembers(
  conversation: ConversationRef,
  actor: { userUuid: string; name: string },
  people: { userUuid: string; name: string }[],
): Promise<void> {
  if (people.length === 0) return;
  const subscribed = await typedGetAll(
    db
      .selectFrom("ConversationSubscriptions")
      .select(["user_uuid"])
      .where("conversation_uuid", "=", conversation.id)
      .compile(),
    expect<{ user_uuid: string | null }>(),
  );
  const inChat = new Set(subscribed.map((row) => row.user_uuid));

  for (const person of people) {
    if (inChat.has(person.userUuid)) continue;
    await addConversationMember(conversation, person.userUuid, {
      userUuid: actor.userUuid,
      body: `${actor.name} added ${person.name} to the conversation.`,
    });
  }
}
