"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { conversationKinds } from "../kinds";
import type { ConversationKind } from "../types";
import {
  buildChatConversationsQueries,
  conversationRows,
  unreadConversationIds,
  unreadMentionConversationIds,
  type ConversationRow,
  type SubjectPart,
  type MentionPart,
  type MessagePart,
  type ReceiptPart,
  type SubscriptionPart,
} from "../utils/chatConversationsData";

export type ChatConversation = {
  conversationUuid: string;
  kind: ConversationKind;
  title: string;
  latestMessageAt: string;
  hasUnread: boolean;
  hasUnreadMention: boolean;
};

const NO_CONVERSATIONS: ConversationRow[] = [];
const NO_CONVERSATION_IDS: ReadonlySet<string> = new Set();

/**
 * Subscribed conversations with at least one message — for /messages/internal sidebar.
 * Sorted: unread @mentions → other unread → read (by latest activity).
 *
 * Five small queries, one per table, and the rules in `chatConversationsData.ts`, instead of three
 * queries with up to five JOINs each (docs/specs/slow-local-db-step1-split-watchers.md).
 */
export function useConversationList() {
  const userUuid = usePermissionsStore((s) => s.userId);
  const safeUuid = userUuid ?? "__none__";

  const queries = useMemo(() => buildChatConversationsQueries(db, safeUuid), [safeUuid]);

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

  const rows = useMemo(
    () => (parts ? conversationRows(parts, safeUuid) : NO_CONVERSATIONS),
    [parts, safeUuid],
  );
  const unreadIds = useMemo(
    () => (parts ? unreadConversationIds(parts, safeUuid) : NO_CONVERSATION_IDS),
    [parts, safeUuid],
  );
  const mentionIds = useMemo(
    () => (parts ? unreadMentionConversationIds(parts, safeUuid) : NO_CONVERSATION_IDS),
    [parts, safeUuid],
  );

  const conversations = useMemo<ChatConversation[]>(() => {
    const items = rows
      .filter((row) => row.conversationUuid && row.latestMessageAt)
      .map((row) => ({
        conversationUuid: row.conversationUuid,
        kind: row.kind,
        title: row.title?.trim() || conversationKinds[row.kind].untitled,
        latestMessageAt: row.latestMessageAt as string,
        hasUnread: unreadIds.has(row.conversationUuid),
        hasUnreadMention: mentionIds.has(row.conversationUuid),
      }));

    return items.sort((a, b) => {
      if (a.hasUnreadMention !== b.hasUnreadMention) {
        return a.hasUnreadMention ? -1 : 1;
      }
      if (a.hasUnread !== b.hasUnread) {
        return a.hasUnread ? -1 : 1;
      }
      return b.latestMessageAt.localeCompare(a.latestMessageAt);
    });
  }, [rows, unreadIds, mentionIds]);

  return { conversations };
}
