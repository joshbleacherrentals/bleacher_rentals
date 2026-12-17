import type { Kysely } from "kysely";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import type { ConversationKind } from "../types";
import { subscribedSubjectsQuery, type SubjectPart } from "../kinds";

/**
 * The data behind `useChatNotifications`, as five small queries and plain JS rules instead
 * of two queries with four and five JOINs. Spec: docs/specs/slow-local-db-step1-split-watchers.md.
 *
 * The rules below return what the two old queries returned (same rows, same NULL behaviour);
 * `chatNotificationsData.differential.test.ts` checks that against the old SQL.
 *
 * This module never imports `SystemProvider`, so it runs in Node tests: the builder takes the
 * Kysely instance as a parameter. It is deliberately independent of the conversations hook's
 * module: each hook has its own copy of these rules, so that either commit reverts alone.
 */

export type SubscriptionPart = {
  conversation_uuid: string | null;
  unread: number | null;
};

export type { SubjectPart };

export type MessagePart = {
  id: string;
  conversation_uuid: string | null;
  user_uuid: string | null;
  created_at: string | null;
};

export type ReceiptPart = {
  message_id: string | null;
};

export type MentionPart = {
  message_id: string | null;
};

export type ChatNotificationsParts = {
  subscriptions: SubscriptionPart[];
  subjects: SubjectPart[];
  messages: MessagePart[];
  receipts: ReceiptPart[];
  mentions: MentionPart[];
};

/** One chat with something unread, as the old unread query returned it. */
export type UnreadChat = {
  conversationUuid: string;
  kind: ConversationKind;
  title: string | null;
  /** NULL only when every qualifying message has no `created_at`. */
  latestMessageAt: string | null;
};

/**
 * The five small queries for one user. Every one is bound to the user's id, directly or through
 * the subquery of the user's own subscriptions, so none of them reads another user's rows. There
 * is no JOIN: subjects and messages are selected with `where ... in (subquery)`.
 */
export function buildChatNotificationsQueries(db: Kysely<PowerSyncDB>, userUuid: string) {
  /**
   * The conversations the user is subscribed to.
   */
  const subscribedConversations = () =>
    db
      .selectFrom("ConversationSubscriptions as es")
      .select("es.conversation_uuid")
      .where("es.user_uuid", "=", userUuid);

  return {
    subscriptions: db
      .selectFrom("ConversationSubscriptions as es")
      .select(["es.conversation_uuid", "es.unread"])
      .where("es.user_uuid", "=", userUuid)
      .compile(),

    subjects: subscribedSubjectsQuery(db, userUuid).compile(),

    messages: db
      .selectFrom("ConversationMessages as m")
      .select(["m.id", "m.conversation_uuid", "m.user_uuid", "m.created_at"])
      .where("m.conversation_uuid", "in", subscribedConversations())
      // Soft-deleted messages are never shown, so they count for nothing here either.
      .where("m.deleted_at", "is", null)
      .compile(),

    receipts: db
      .selectFrom("ConversationMessageReadReceipts as rr")
      .select("rr.message_id")
      .where("rr.user_uuid", "=", userUuid)
      .compile(),

    mentions: db
      .selectFrom("ConversationMessageMentions as men")
      .select("men.message_id")
      .where("men.mentioned_user_uuid", "=", userUuid)
      .compile(),
  };
}

/**
 * `m.user_uuid != me` in the old SQL: NULL when the author is NULL, which is not true, so a
 * message with no author is never "from someone else".
 */
function isFromSomeoneElse(message: MessagePart, me: string): boolean {
  return message.user_uuid !== null && message.user_uuid !== me;
}

/**
 * The chats with something unread. A chat is returned when, among the messages of a subscribed,
 * visible conversation, one is from someone else without a receipt of mine, or the subscription is
 * flagged unread (then every message of that conversation qualifies, mine included). A
 * conversation with no qualifying message gives no row. `latestMessageAt` is the text maximum of
 * `created_at` over the qualifying messages, ignoring NULL.
 *
 * Inner joins dropped a subscription with no conversation id or whose parent (the event) is not
 * synced locally, and `e.deleted = 0` is false for a NULL flag; the same rows are dropped here
 * (`SubjectPart.hidden`).
 */
export function unreadChats(parts: ChatNotificationsParts, me: string): UnreadChat[] {
  const subjectById = new Map(
    parts.subjects.map((subject) => [subject.conversation_uuid, subject]),
  );
  const read = new Set<string>();
  for (const receipt of parts.receipts) {
    if (receipt.message_id !== null) read.add(receipt.message_id);
  }

  const messagesByConversation = new Map<string, MessagePart[]>();
  for (const message of parts.messages) {
    if (message.conversation_uuid === null) continue;
    const list = messagesByConversation.get(message.conversation_uuid);
    if (list) list.push(message);
    else messagesByConversation.set(message.conversation_uuid, [message]);
  }

  const chats = new Map<string, UnreadChat>();

  for (const subscription of parts.subscriptions) {
    if (subscription.conversation_uuid === null) continue;
    const subject = subjectById.get(subscription.conversation_uuid);
    if (!subject || subject.hidden !== 0) continue;

    for (const message of messagesByConversation.get(subscription.conversation_uuid) ?? []) {
      const unread = isFromSomeoneElse(message, me) && !read.has(message.id);
      if (!unread && subscription.unread !== 1) continue;

      let chat = chats.get(subscription.conversation_uuid);
      if (!chat) {
        chat = {
          conversationUuid: subscription.conversation_uuid,
          kind: subject.kind,
          title: subject.title,
          latestMessageAt: null,
        };
        chats.set(subscription.conversation_uuid, chat);
      }
      if (
        message.created_at !== null &&
        (chat.latestMessageAt === null || message.created_at > chat.latestMessageAt)
      ) {
        chat.latestMessageAt = message.created_at;
      }
    }
  }

  return [...chats.values()];
}

/**
 * The conversations with an unread message that mentions me: the mentioned message is from
 * someone else, has no receipt of mine, and sits in a visible conversation I am subscribed to. A
 * mention whose message is not synced is dropped, as the inner join dropped it.
 */
export function unreadMentionConversationIds(
  parts: ChatNotificationsParts,
  me: string,
): Set<string> {
  const subjectById = new Map(
    parts.subjects.map((subject) => [subject.conversation_uuid, subject]),
  );
  const messageById = new Map(parts.messages.map((message) => [message.id, message]));
  const subscribed = new Set<string>();
  for (const subscription of parts.subscriptions) {
    if (subscription.conversation_uuid !== null) subscribed.add(subscription.conversation_uuid);
  }
  const read = new Set<string>();
  for (const receipt of parts.receipts) {
    if (receipt.message_id !== null) read.add(receipt.message_id);
  }

  const conversationIds = new Set<string>();
  for (const mention of parts.mentions) {
    if (mention.message_id === null) continue;
    const message = messageById.get(mention.message_id);
    if (!message || message.conversation_uuid === null) continue;
    if (!subscribed.has(message.conversation_uuid)) continue;
    if (subjectById.get(message.conversation_uuid)?.hidden !== 0) continue;
    if (!isFromSomeoneElse(message, me) || read.has(message.id)) continue;
    conversationIds.add(message.conversation_uuid);
  }
  return conversationIds;
}
