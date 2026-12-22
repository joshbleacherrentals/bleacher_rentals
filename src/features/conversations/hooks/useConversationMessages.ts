"use client";

import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { useMemo } from "react";
import type { MessageGif } from "../utils/gifs";

/** Raw row shape from PowerSync (booleans stored as 0/1 integers). */
type Row = {
  id: string;
  conversation_uuid: string | null;
  user_uuid: string | null;
  body: string | null;
  created_at: string | null;
  edited_at: string | null;
  reply_to_message_id: string | null;
  is_system: number | null;
  gif_url: string | null;
  gif_slug: string | null;
  gif_title: string | null;
  gif_width: number | null;
  gif_height: number | null;
};

/** One message of a conversation, in the shape the chat components use. */
export type ChatMessage = {
  id: string;
  conversation_uuid: string;
  user_uuid: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  reply_to_message_id: string | null;
  is_system: boolean;
  gif: MessageGif | null;
};

/** Normalizes PowerSync integers/nulls into app-friendly types. */
function toMessage(row: Row): ChatMessage {
  return {
    id: row.id,
    conversation_uuid: row.conversation_uuid ?? "",
    user_uuid: row.user_uuid ?? "",
    body: row.body ?? "",
    created_at: row.created_at ?? "",
    edited_at: row.edited_at ?? null,
    reply_to_message_id: row.reply_to_message_id ?? null,
    is_system: row.is_system === 1,
    gif: row.gif_url
      ? {
          url: row.gif_url,
          slug: row.gif_slug ?? "",
          title: row.gif_title ?? "GIF",
          width: row.gif_width,
          height: row.gif_height,
        }
      : null,
  };
}

/**
 * Reactive hook: all messages of one conversation, oldest first, soft-deleted ones left
 * out. Re-runs when ConversationMessages changes locally or via sync.
 */
export function useConversationMessages(conversationUuid: string) {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("ConversationMessages")
        .select([
          "id",
          "conversation_uuid",
          "user_uuid",
          "body",
          "created_at",
          "edited_at",
          "reply_to_message_id",
          "is_system",
          "gif_url",
          "gif_slug",
          "gif_title",
          "gif_width",
          "gif_height",
        ])
        .where("conversation_uuid", "=", conversationUuid)
        .where("deleted_at", "is", null)
        .orderBy("created_at", "asc")
        .compile(),
    [conversationUuid],
  );

  const { data, isLoading, error } = useTypedQuery(compiled, expect<Row>());

  const messages = useMemo<ChatMessage[]>(() => (data ?? []).map(toMessage), [data]);

  return { messages, isLoading, error };
}
