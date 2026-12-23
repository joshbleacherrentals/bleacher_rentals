"use client";

import { useMemo } from "react";
import { chatUserDisplayName, useChatEligibleUsers } from "./useChatEligibleUsers";
import { useConversationSubscriptions } from "./useConversationSubscriptions";

/**
 * Who can be @mentioned in this conversation: everyone who may use the chat, those already in it
 * first. Mentioning someone who is not in it (`inChat`) adds them when the message is sent.
 */
export function useMentionableChatMembers(
  conversationUuid: string,
  currentUserUuid: string | null,
) {
  const { users } = useChatEligibleUsers();
  const { subscribedUserIds: inChat } = useConversationSubscriptions(conversationUuid);

  const mentionable = useMemo(
    () =>
      users
        // You cannot mention yourself.
        .filter((u) => u.userUuid !== currentUserUuid)
        .sort(
          (a, b) =>
            Number(inChat.has(b.userUuid)) - Number(inChat.has(a.userUuid)) ||
            chatUserDisplayName(a).localeCompare(chatUserDisplayName(b)),
        ),
    [users, inChat, currentUserUuid],
  );

  return {
    mentionable,
    /** Everyone, the current user included: to highlight the mentions in messages. */
    everyone: users,
    inChat,
  };
}
