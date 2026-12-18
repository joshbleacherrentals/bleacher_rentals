"use client";

import Link from "next/link";
import { DateTime } from "luxon";
import type { ChatConversation } from "../hooks/useConversationList";
import { conversationKinds } from "../kinds";
import { ConversationContextMenu } from "./ConversationContextMenu";

type Props = {
  conversation: ChatConversation;
  /** In the All list, each row shows its kind's icon. */
  showKindIcon?: boolean;
  isActive: boolean;
  canManageMembers: boolean;
  actionsDisabled?: boolean;
  onLeaveChat: () => void;
  onChatMembers: () => void;
  onMarkUnread: () => void;
};

export function ConversationListItem({
  conversation,
  showKindIcon = false,
  isActive,
  canManageMembers,
  actionsDisabled = false,
  onLeaveChat,
  onChatMembers,
  onMarkUnread,
}: Props) {
  const kind = conversationKinds[conversation.kind];
  const KindIcon = kind.icon;
  const timeLabel = DateTime.fromISO(conversation.latestMessageAt).toRelative() ?? "";

  return (
    <ConversationContextMenu
      canManageMembers={canManageMembers}
      onLeaveChat={actionsDisabled ? () => {} : onLeaveChat}
      onChatMembers={actionsDisabled ? () => {} : onChatMembers}
      onMarkUnread={actionsDisabled ? () => {} : onMarkUnread}
    >
      <Link
        href={`/messages/internal/${conversation.conversationUuid}`}
        className={[
          "block px-4 py-3 border-b border-gray-100 transition cursor-pointer",
          isActive
            ? "bg-blue-50 border-l-2 border-l-blue-500"
            : conversation.hasUnreadMention
              ? "bg-amber-50 hover:bg-amber-100 border-l-2 border-l-amber-400"
              : conversation.hasUnread
                ? "hover:bg-gray-50 border-l-2 border-l-blue-300"
                : "hover:bg-gray-50 border-l-2 border-l-transparent",
        ].join(" ")}
      >
        <p
          className={`text-sm truncate ${
            conversation.hasUnread || conversation.hasUnreadMention
              ? "font-semibold text-gray-900"
              : "font-medium text-gray-800"
          }`}
        >
          {showKindIcon && (
            <KindIcon
              aria-label={kind.topic}
              className="mr-1.5 inline-block size-3.5 -translate-y-px text-gray-400"
            />
          )}
          {conversation.title}
        </p>
        <p className="text-xs text-gray-500 mt-0.5 truncate">
          {conversation.hasUnreadMention ? (
            <span className="text-amber-700 font-medium">Mention · </span>
          ) : conversation.hasUnread ? (
            <span className="text-blue-600 font-medium">Unread · </span>
          ) : null}
          {timeLabel || "Active chat"}
        </p>
      </Link>
    </ConversationContextMenu>
  );
}
