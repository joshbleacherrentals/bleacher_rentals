"use client";

import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { eventConversationId } from "@/features/conversations/ids";
import { useMemo } from "react";

/** Raw row shape from PowerSync (booleans stored as 0/1 integers). */
type Row = {
  id: string;
  event_uuid: string | null;
  user_uuid: string | null;
  body: string | null;
  created_at: string | null;
  edited_at: string | null;
  reply_to_message_id: string | null;
  is_system: number | null;
};

/**
 * One message of an event's conversation, in the shape the chat components use. `event_uuid` is
 * the conversation's id, which is the event's id (docs/specs/conversations-01-internal-chat.md, O2).
 */
export type EventMessage = {
  id: string;
  event_uuid: string;
  user_uuid: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  reply_to_message_id: string | null;
  is_system: boolean;
};

/** Normalizes PowerSync integers/nulls into app-friendly types. */
function toMessage(row: Row): EventMessage {
  return {
    id: row.id,
    event_uuid: row.event_uuid ?? "",
    user_uuid: row.user_uuid ?? "",
    body: row.body ?? "",
    created_at: row.created_at ?? "",
    edited_at: row.edited_at ?? null,
    reply_to_message_id: row.reply_to_message_id ?? null,
    is_system: row.is_system === 1,
  };
}

/**
 * Reactive hook: all messages of one event's conversation, oldest first, soft-deleted ones left
 * out. Re-runs when ConversationMessages changes locally or via sync.
 */
export function useEventMessages(eventUuid: string) {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("ConversationMessages")
        .select([
          "id",
          "conversation_uuid as event_uuid",
          "user_uuid",
          "body",
          "created_at",
          "edited_at",
          "reply_to_message_id",
          "is_system",
        ])
        .where("conversation_uuid", "=", eventConversationId(eventUuid))
        .where("deleted_at", "is", null)
        .orderBy("created_at", "asc")
        .compile(),
    [eventUuid],
  );

  const { data, isLoading, error } = useTypedQuery(compiled, expect<Row>());

  const messages = useMemo<EventMessage[]>(() => (data ?? []).map(toMessage), [data]);

  return { messages, isLoading, error };
}
