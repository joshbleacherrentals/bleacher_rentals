"use client";

import { use } from "react";
import { ConversationChat } from "@/features/conversations/components/ConversationChat";
import { useConversationRef } from "@/features/conversations/hooks/useConversationRef";

export default function InternalMessagesChatPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = use(params);
  const conversation = useConversationRef(conversationId);

  if (!conversation) return null;

  return (
    <ConversationChat
      conversation={conversation}
      className="h-full border-0 rounded-none"
      showConversationActions
    />
  );
}
