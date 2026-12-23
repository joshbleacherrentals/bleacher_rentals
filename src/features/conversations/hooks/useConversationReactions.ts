"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { groupReactions, type ReactionRow } from "../utils/reactions";

/** Reactive emoji reactions of one conversation, by message; those taken back are left out. */
export function useConversationReactions(conversationUuid: string) {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("ConversationMessageReactions as r")
        .innerJoin("ConversationMessages as m", "m.id", "r.message_id")
        .select([
          "r.message_id as message_id",
          "r.user_uuid as user_uuid",
          "r.emoji as emoji",
          "r.created_at as created_at",
        ])
        .where("m.conversation_uuid", "=", conversationUuid)
        .where("m.deleted_at", "is", null)
        .where("r.deleted_at", "is", null)
        .compile(),
    [conversationUuid],
  );

  const { data } = useTypedQuery(compiled, expect<ReactionRow>());
  const reactionsByMessage = useMemo(() => groupReactions(data ?? []), [data]);

  return { reactionsByMessage };
}
