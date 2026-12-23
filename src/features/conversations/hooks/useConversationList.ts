"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { useNotifySettings } from "./useNotifySettings";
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
import { latestActivityAt, reactionsToMineQuery, type ReactionToMine } from "../utils/reactions";
import { sortConversationsByLatestMessage } from "../utils/sortConversations";

export type ChatConversation = {
  conversationUuid: string;
  kind: ConversationKind;
  title: string;
  /** The newest message, or the newest reaction to one of the reader's own messages. */
  latestMessageAt: string;
  hasUnread: boolean;
  hasUnreadMention: boolean;
  isMuted: boolean;
};

const NO_CONVERSATIONS: ConversationRow[] = [];
const NO_CONVERSATION_IDS: ReadonlySet<string> = new Set();

/**
 * Subscribed conversations with at least one message — for /messages/internal sidebar.
 * Newest activity first. A reaction to one of my messages counts as activity, and the server flags
 * the chat unread for it (`flag_reacted_conversation_unread`).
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

  // Only moves chats up the list, so the list never waits for it.
  const reactionsQuery = useMemo(() => reactionsToMineQuery(db, safeUuid), [safeUuid]);
  const { data: reactionsToMine } = useTypedQuery(reactionsQuery, expect<ReactionToMine>());

  const notifySettings = useNotifySettings();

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
        latestMessageAt: latestActivityAt(
          row.conversationUuid,
          row.latestMessageAt as string,
          reactionsToMine ?? [],
        ),
        hasUnread: unreadIds.has(row.conversationUuid),
        hasUnreadMention: mentionIds.has(row.conversationUuid),
        isMuted: notifySettings.get(row.conversationUuid) === "mute",
      }));

    // Newest message first; unread chats stay where they are, in bold (Messenger's order).
    return sortConversationsByLatestMessage(items);
  }, [rows, unreadIds, mentionIds, reactionsToMine, notifySettings]);

  return { conversations };
}
