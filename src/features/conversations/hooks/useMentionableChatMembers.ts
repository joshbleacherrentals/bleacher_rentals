"use client";

import { useMemo } from "react";
import {
  chatUserDisplayName,
  useChatEligibleUsers,
  type ChatEligibleUser,
} from "./useChatEligibleUsers";
import { useConversationSubscriptions } from "./useConversationSubscriptions";

/**
 * Admins / AMs who are subscribed to this conversation — eligible @mention targets.
 * Excludes the current user (you cannot mention yourself).
 */
export function useMentionableChatMembers(
  conversationUuid: string,
  currentUserUuid: string | null,
) {
  const { users } = useChatEligibleUsers();
  const { subscribedUserIds } = useConversationSubscriptions(conversationUuid);

  const members = useMemo(
    () =>
      users
        .filter((u) => subscribedUserIds.has(u.userUuid))
        .filter((u) => u.userUuid !== currentUserUuid)
        .sort((a, b) => chatUserDisplayName(a).localeCompare(chatUserDisplayName(b))),
    [users, subscribedUserIds, currentUserUuid],
  );

  return { members };
}

export type { ChatEligibleUser };
