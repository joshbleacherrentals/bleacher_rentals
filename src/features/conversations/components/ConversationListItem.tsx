"use client";

import type { ChatConversation } from "../hooks/useConversationList";
import { ConversationContextMenu } from "./ConversationContextMenu";
import { ConversationRow } from "./ConversationRow";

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

/** A row of the Messages → Internal list, with its right-click menu. */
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
  return (
    <ConversationContextMenu
      conversationUuid={conversation.conversationUuid}
      canManageMembers={canManageMembers}
      onLeaveChat={actionsDisabled ? () => {} : onLeaveChat}
      onChatMembers={actionsDisabled ? () => {} : onChatMembers}
      onMarkUnread={actionsDisabled ? () => {} : onMarkUnread}
    >
      <ConversationRow
        conversation={conversation}
        showKindIcon={showKindIcon}
        isActive={isActive}
      />
    </ConversationContextMenu>
  );
}
