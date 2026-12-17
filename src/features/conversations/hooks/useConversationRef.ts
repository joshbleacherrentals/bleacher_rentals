"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { conversationKinds } from "../kinds";
import type { ConversationKind, ConversationRef } from "../types";

function isConversationKind(kind: string | null): kind is ConversationKind {
  return kind !== null && Object.hasOwn(conversationKinds, kind);
}

/**
 * The conversation behind a /messages/internal/[conversationId] link: its id and the kind read
 * from the local `Conversations` row. `null` while that row is loading.
 *
 * A conversation that is not there locally yet is an event's: links to the chat existed before
 * any other kind did, and an event created offline has no conversation until its first message
 * creates one (`ensureConversation`) or the server's comes back.
 */
export function useConversationRef(conversationUuid: string): ConversationRef | null {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("Conversations")
        .select(["kind"])
        .where("id", "=", conversationUuid)
        .limit(1)
        .compile(),
    [conversationUuid],
  );
  const { data, isLoading } = useTypedQuery(compiled, expect<{ kind: string | null }>());
  const kind = data?.[0]?.kind ?? null;

  return useMemo(() => {
    if (isLoading) return null;
    return { id: conversationUuid, kind: isConversationKind(kind) ? kind : "event" };
  }, [conversationUuid, isLoading, kind]);
}
