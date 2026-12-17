"use client";

import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { eventConversationId } from "@/features/conversations/ids";
import { useMemo } from "react";

type Row = {
  id: string;
  message_id: string | null;
  user_uuid: string | null;
  read_at: string | null;
};

/** messageId → list of user uuids who have read that message */
export type EventReadReceiptMap = Map<string, string[]>;

export type EventReadReceipt = {
  userUuid: string;
  readAt: string;
};

/** messageId → readers with timestamps, sorted oldest-first */
export type EventReadReceiptDetailsMap = Map<string, EventReadReceipt[]>;

/**
 * Reactive read receipts for all messages in one event chat.
 * Joins receipts to messages so we only get data for this event's conversation.
 */
export function useEventReadReceipts(eventUuid: string) {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("ConversationMessageReadReceipts as rr")
        .innerJoin("ConversationMessages as m", "m.id", "rr.message_id")
        .select([
          "rr.id as id",
          "rr.message_id as message_id",
          "rr.user_uuid as user_uuid",
          "rr.read_at as read_at",
        ])
        .where("m.conversation_uuid", "=", eventConversationId(eventUuid))
        .compile(),
    [eventUuid],
  );

  const { data, isLoading } = useTypedQuery(compiled, expect<Row>());

  // Group by message id for O(1) lookup when rendering each bubble.
  const receiptsByMessage = useMemo<EventReadReceiptMap>(() => {
    const map = new Map<string, string[]>();
    for (const r of data ?? []) {
      if (!r.message_id || !r.user_uuid) continue;
      const existing = map.get(r.message_id) ?? [];
      existing.push(r.user_uuid);
      map.set(r.message_id, existing);
    }
    return map;
  }, [data]);

  const receiptDetailsByMessage = useMemo<EventReadReceiptDetailsMap>(() => {
    const map = new Map<string, EventReadReceipt[]>();
    for (const r of data ?? []) {
      if (!r.message_id || !r.user_uuid || !r.read_at) continue;
      const existing = map.get(r.message_id) ?? [];
      existing.push({ userUuid: r.user_uuid, readAt: r.read_at });
      map.set(r.message_id, existing);
    }
    for (const [messageId, readers] of map) {
      readers.sort((a, b) => a.readAt.localeCompare(b.readAt));
      map.set(messageId, readers);
    }
    return map;
  }, [data]);

  return { receiptsByMessage, receiptDetailsByMessage, isLoading };
}
