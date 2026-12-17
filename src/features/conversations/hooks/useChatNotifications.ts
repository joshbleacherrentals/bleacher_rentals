"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { conversationKinds } from "../kinds";
import type { ConversationKind } from "../types";
import {
  buildChatNotificationsQueries,
  unreadChats,
  unreadMentionConversationIds,
  type SubjectPart,
  type MentionPart,
  type MessagePart,
  type ReceiptPart,
  type SubscriptionPart,
  type UnreadChat,
} from "../utils/chatNotificationsData";

/** One row per conversation in the notifications modal (not per message). */
export type ChatNotification = {
  conversationUuid: string;
  kind: ConversationKind;
  title: string;
  latestMessageAt: string;
  /** True when an unread message @mentions the current user. */
  hasUnreadMention: boolean;
};

const NO_CHATS: UnreadChat[] = [];
const NO_CONVERSATION_IDS: ReadonlySet<string> = new Set();

/**
 * Unread internal chat notifications for the current user.
 *
 * Rules:
 * - Only subscribed conversations (ConversationSubscriptions) can notify.
 * - One notification per chat, regardless of how many unread messages.
 * - Unread = message from someone else with no read receipt for this user.
 * - hasUnreadMention = an unread message that @mentions the user (ConversationMessageMentions).
 * - Clears reactively when the user opens the chat (markMessagesRead).
 *
 * Five small queries, one per table, and the rules in `chatNotificationsData.ts`, instead of two
 * queries with four and five JOINs: the JOINs re-ran on every commit to any of their tables, and
 * this hook is mounted in the Header on every page
 * (docs/specs/slow-local-db-step1-split-watchers.md).
 */
export function useChatNotifications() {
  const userUuid = usePermissionsStore((s) => s.userId);
  const safeUuid = userUuid ?? "__none__";

  const queries = useMemo(() => buildChatNotificationsQueries(db, safeUuid), [safeUuid]);

  const subscriptionsPart = useTypedQuery(queries.subscriptions, expect<SubscriptionPart>());
  const subjectsPart = useTypedQuery(queries.subjects, expect<SubjectPart>());
  const messagesPart = useTypedQuery(queries.messages, expect<MessagePart>());
  const receiptsPart = useTypedQuery(queries.receipts, expect<ReceiptPart>());
  const mentionsPart = useTypedQuery(queries.mentions, expect<MentionPart>());

  // Nothing is returned until every part has loaded, and when any part fails, as while the old
  // queries loaded or failed: a half-loaded set is never read.
  const ready = [subscriptionsPart, subjectsPart, messagesPart, receiptsPart, mentionsPart].every(
    (part) => !part.isLoading && !part.error,
  );
  const parts = useMemo(
    () =>
      ready
        ? {
            subscriptions: subscriptionsPart.data ?? [],
            subjects: subjectsPart.data ?? [],
            messages: messagesPart.data ?? [],
            receipts: receiptsPart.data ?? [],
            mentions: mentionsPart.data ?? [],
          }
        : null,
    [
      ready,
      subscriptionsPart.data,
      subjectsPart.data,
      messagesPart.data,
      receiptsPart.data,
      mentionsPart.data,
    ],
  );

  const unreadRows = useMemo(
    () => (parts ? unreadChats(parts, safeUuid) : NO_CHATS),
    [parts, safeUuid],
  );
  const mentionConversationIds = useMemo(
    () => (parts ? unreadMentionConversationIds(parts, safeUuid) : NO_CONVERSATION_IDS),
    [parts, safeUuid],
  );

  const notifications = useMemo<ChatNotification[]>(() => {
    const items = unreadRows
      .filter((row) => row.conversationUuid && row.latestMessageAt)
      .map((row) => ({
        conversationUuid: row.conversationUuid,
        kind: row.kind,
        title: row.title?.trim() || conversationKinds[row.kind].untitled,
        latestMessageAt: row.latestMessageAt as string,
        hasUnreadMention: mentionConversationIds.has(row.conversationUuid),
      }));

    // @mention chats first, then most recent activity.
    return items.sort((a, b) => {
      if (a.hasUnreadMention !== b.hasUnreadMention) {
        return a.hasUnreadMention ? -1 : 1;
      }
      return b.latestMessageAt.localeCompare(a.latestMessageAt);
    });
  }, [mentionConversationIds, unreadRows]);

  const unreadChatCount = notifications.length;
  const unreadMentionCount = notifications.filter((n) => n.hasUnreadMention).length;

  return { notifications, unreadChatCount, unreadMentionCount };
}
