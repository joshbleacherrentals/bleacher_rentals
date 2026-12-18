"use client";

import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { useMemo } from "react";

type SubscriptionRow = {
  id: string;
  conversation_uuid: string | null;
  user_uuid: string | null;
  created_at: string | null;
};

/** Reactive list of users subscribed to one conversation. */
export function useConversationSubscriptions(conversationUuid: string) {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("ConversationSubscriptions")
        .select(["id", "conversation_uuid", "user_uuid", "created_at"])
        .where("conversation_uuid", "=", conversationUuid)
        .compile(),
    [conversationUuid],
  );

  const { data, isLoading } = useTypedQuery(compiled, expect<SubscriptionRow>());

  const subscriptions = useMemo(
    () =>
      (data ?? []).map((r) => ({
        id: r.id,
        conversation_uuid: r.conversation_uuid ?? "",
        user_uuid: r.user_uuid ?? "",
        created_at: r.created_at ?? "",
      })),
    [data],
  );

  const subscribedUserIds = useMemo(
    () => new Set(subscriptions.map((s) => s.user_uuid)),
    [subscriptions],
  );

  return { subscriptions, subscribedUserIds, isLoading };
}

/** True when the given user is an active member of the conversation (can write). */
export function useIsSubscribedToConversation(conversationUuid: string, userUuid: string | null) {
  const { subscribedUserIds } = useConversationSubscriptions(conversationUuid);
  return useMemo(
    () => (userUuid ? subscribedUserIds.has(userUuid) : false),
    [subscribedUserIds, userUuid],
  );
}
