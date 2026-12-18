import type { Kysely } from "kysely";
import type { PowerSyncDB } from "@/lib/powersync/AppSchema";
import type { ConversationKind } from "../types";
import { subscribedSubjectsQuery, type SubjectPart } from "../kinds";

/**
 * The data behind `useConversationList`, as five small queries and plain JS rules instead
 * of three queries with up to five JOINs each. Spec:
 * docs/specs/slow-local-db-step1-split-watchers.md.
 *
 * The rules below return what the three old queries returned (same rows, same NULL behaviour);
 * `chatConversationsData.differential.test.ts` checks that against the old SQL.
 *
 * This module never imports `SystemProvider`, so it runs in Node tests: the builder takes the
 * Kysely instance as a parameter. It is deliberately independent of the notifications hook's
 * module: each hook has its own copy of these rules and of the small queries, so that either
 * commit reverts alone.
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

export type ChatConversationsParts = {
  subscriptions: SubscriptionPart[];
  subjects: SubjectPart[];
  messages: MessagePart[];
  receipts: ReceiptPart[];
  mentions: MentionPart[];
};

/** One subscribed chat with at least one message, as the old conversations query returned it. */
export type ConversationRow = {
  conversationUuid: string;
  kind: ConversationKind;
  title: string | null;
  /** NULL only when no message of the conversation has a `created_at`. */
  latestMessageAt: string | null;
};

/**
 * The five small queries for one user. Every one is bound to the user's id, directly or through
 * the subquery of the user's own subscriptions, so none of them reads another user's rows. There
 * is no JOIN: subjects and messages are selected with `where ... in (subquery)`.
 */
export function buildChatConversationsQueries(db: Kysely<PowerSyncDB>, userUuid: string) {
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

function messagesByConversationOf(messages: MessagePart[]): Map<string, MessagePart[]> {
  const byConversation = new Map<string, MessagePart[]>();
  for (const message of messages) {
    if (message.conversation_uuid === null) continue;
    const list = byConversation.get(message.conversation_uuid);
    if (list) list.push(message);
    else byConversation.set(message.conversation_uuid, [message]);
  }
  return byConversation;
}

function receiptIdsOf(parts: ChatConversationsParts): Set<string> {
  const read = new Set<string>();
  for (const receipt of parts.receipts) {
    if (receipt.message_id !== null) read.add(receipt.message_id);
  }
  return read;
}

/**
 * The subscribed conversations whose parent is not hidden and that have at least one message.
 * `latestMessageAt` is the text maximum of `created_at` over all the conversation's messages (any
 * author), ignoring NULL.
 *
 * Inner joins dropped a subscription with no conversation id or whose parent (the event) is not
 * synced locally, and `e.deleted = 0` is false for a NULL flag; the same rows are dropped here
 * (`SubjectPart.hidden`).
 */
export function conversationRows(parts: ChatConversationsParts, me: string): ConversationRow[] {
  void me; // the parts are already the user's own; kept so the three rules share one signature
  const subjectById = new Map(
    parts.subjects.map((subject) => [subject.conversation_uuid, subject]),
  );
  const messagesByConversation = messagesByConversationOf(parts.messages);
  const rows = new Map<string, ConversationRow>();

  for (const subscription of parts.subscriptions) {
    if (subscription.conversation_uuid === null) continue;
    const subject = subjectById.get(subscription.conversation_uuid);
    if (!subject || subject.hidden !== 0) continue;

    for (const message of messagesByConversation.get(subscription.conversation_uuid) ?? []) {
      let row = rows.get(subscription.conversation_uuid);
      if (!row) {
        row = {
          conversationUuid: subscription.conversation_uuid,
          kind: subject.kind,
          title: subject.title,
          latestMessageAt: null,
        };
        rows.set(subscription.conversation_uuid, row);
      }
      if (
        message.created_at !== null &&
        (row.latestMessageAt === null || message.created_at > row.latestMessageAt)
      ) {
        row.latestMessageAt = message.created_at;
      }
    }
  }

  return [...rows.values()];
}

/**
 * The conversations with something unread: among the messages of a subscribed, visible
 * conversation, one is from someone else without a receipt of mine, or the subscription is flagged
 * unread (then any message of the conversation is enough). A conversation with no messages is
 * never returned.
 */
export function unreadConversationIds(parts: ChatConversationsParts, me: string): Set<string> {
  const subjectById = new Map(
    parts.subjects.map((subject) => [subject.conversation_uuid, subject]),
  );
  const messagesByConversation = messagesByConversationOf(parts.messages);
  const read = receiptIdsOf(parts);
  const conversationIds = new Set<string>();

  for (const subscription of parts.subscriptions) {
    if (subscription.conversation_uuid === null) continue;
    const subject = subjectById.get(subscription.conversation_uuid);
    if (!subject || subject.hidden !== 0) continue;

    for (const message of messagesByConversation.get(subscription.conversation_uuid) ?? []) {
      const unread = isFromSomeoneElse(message, me) && !read.has(message.id);
      if (unread || subscription.unread === 1) {
        conversationIds.add(subscription.conversation_uuid);
        break;
      }
    }
  }
  return conversationIds;
}

/**
 * The conversations with an unread message that mentions me: the mentioned message is from
 * someone else, has no receipt of mine, and sits in a visible conversation I am subscribed to. A
 * mention whose message is not synced is dropped, as the inner join dropped it.
 */
export function unreadMentionConversationIds(
  parts: ChatConversationsParts,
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
  const read = receiptIdsOf(parts);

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
