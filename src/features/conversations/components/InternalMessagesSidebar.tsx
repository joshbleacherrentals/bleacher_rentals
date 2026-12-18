"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { displayName, useRoadmapUsers } from "@/app/roadmap/_lib/hooks/useRoadmapUsers";
import { createErrorToast } from "@/components/toasts/ErrorToast";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { leaveConversation, markConversationUnread } from "../db/membership";
import { useConversationList } from "../hooks/useConversationList";
import { useInternalChatCapabilities } from "../hooks/useInternalChatCapabilities";
import type { ConversationRef } from "../types";
import { ConversationListItem } from "./ConversationListItem";
import { CONVERSATION_TOPICS, ConversationTopicRail } from "./ConversationTopicRail";
import { useConversationTopicStore } from "../state/useConversationTopicStore";
import { conversationsOfTopic, topicHasUnread } from "../utils/topics";
import { ChatMembersModal } from "./ChatMembersModal";

type Props = {
  selectedConversationUuid: string | null;
};

export function InternalMessagesSidebar({ selectedConversationUuid }: Props) {
  const router = useRouter();
  const { conversations: allConversations } = useConversationList();
  const topic = useConversationTopicStore((s) => s.topic);
  const setTopic = useConversationTopicStore((s) => s.setTopic);
  const conversations = useMemo(
    () => conversationsOfTopic(allConversations, topic),
    [allConversations, topic],
  );
  const topicEntry = CONVERSATION_TOPICS.find((t) => t.topic === topic) ?? CONVERSATION_TOPICS[0];
  const TopicIcon = topicEntry.icon;
  const { userMap } = useRoadmapUsers();
  const userId = usePermissionsStore((s) => s.userId);
  // The list holds only the conversations the user is subscribed to, so every row is "a chat the
  // user is in" — the same answer useConversationMemberAccess gives inside one.
  const { manageChatMembers: canManageMembers } = useInternalChatCapabilities(true);

  const [membersConversation, setMembersConversation] = useState<ConversationRef | null>(null);
  const [busyConversationUuid, setBusyConversationUuid] = useState<string | null>(null);

  const handleLeaveChat = useCallback(
    async (conversation: ConversationRef) => {
      if (!userId || busyConversationUuid) return;

      setBusyConversationUuid(conversation.id);
      try {
        await leaveConversation(conversation, userId, displayName(userMap.get(userId)));
        createSuccessToast(["You left the chat."]);
        if (selectedConversationUuid === conversation.id) {
          router.push("/messages/internal");
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        createErrorToast(["Failed to leave chat", message]);
      } finally {
        setBusyConversationUuid(null);
      }
    },
    [busyConversationUuid, router, selectedConversationUuid, userId, userMap],
  );

  const handleMarkUnread = useCallback(
    async (conversationUuid: string) => {
      if (!userId || busyConversationUuid) return;

      setBusyConversationUuid(conversationUuid);
      try {
        await markConversationUnread(conversationUuid, userId);
        createSuccessToast(["Chat marked as unread."]);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        createErrorToast(["Failed to mark chat as unread", message]);
      } finally {
        setBusyConversationUuid(null);
      }
    },
    [busyConversationUuid, userId],
  );

  return (
    <>
      <ConversationTopicRail
        selected={topic}
        onSelect={setTopic}
        hasUnread={(t) => topicHasUnread(allConversations, t)}
      />
      <aside className="w-72 flex-shrink-0 border-r border-gray-200 flex flex-col min-h-0 bg-white">
        <div className="px-4 py-3 border-b border-gray-200 bg-white flex-shrink-0 flex items-center gap-2">
          <TopicIcon className="size-4 text-gray-500" />
          <h2 className="text-sm font-semibold text-gray-900">{topicEntry.name}</h2>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0">
          {conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center text-gray-400">
              <MessageSquare className="size-8 mb-2" strokeWidth={1.5} />
              <p className="text-sm">No conversations yet</p>
              <p className="text-xs mt-1">
                Join a chat from an event&apos;s Messages tab or a ticket&apos;s window
              </p>
            </div>
          ) : (
            conversations.map((conversation) => {
              const ref = { id: conversation.conversationUuid, kind: conversation.kind };
              return (
                <ConversationListItem
                  key={conversation.conversationUuid}
                  conversation={conversation}
                  showKindIcon={topic === "all"}
                  isActive={selectedConversationUuid === conversation.conversationUuid}
                  canManageMembers={canManageMembers}
                  actionsDisabled={busyConversationUuid === conversation.conversationUuid}
                  onLeaveChat={() => void handleLeaveChat(ref)}
                  onChatMembers={() => setMembersConversation(ref)}
                  onMarkUnread={() => void handleMarkUnread(conversation.conversationUuid)}
                />
              );
            })
          )}
        </div>
      </aside>

      {membersConversation && (
        <ChatMembersModal
          conversation={membersConversation}
          open={Boolean(membersConversation)}
          onOpenChange={(open) => {
            if (!open) setMembersConversation(null);
          }}
        />
      )}
    </>
  );
}
