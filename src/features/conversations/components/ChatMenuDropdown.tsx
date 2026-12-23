"use client";

import { CircleDot, LogOut, MoreVertical, Users } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotifyMenu } from "./NotifyMenu";

type Props = {
  conversationUuid: string;
  canManageMembers: boolean;
  onChatMembers: () => void;
  onLeaveChat?: () => void;
  onMarkUnread?: () => void;
  leaveDisabled?: boolean;
  markUnreadDisabled?: boolean;
};

/**
 * Chat header menu — same item style as message context menu (PKM).
 */
export function ChatMenuDropdown({
  conversationUuid,
  canManageMembers,
  onChatMembers,
  onLeaveChat,
  onMarkUnread,
  leaveDisabled = false,
  markUnreadDisabled = false,
}: Props) {
  const handleChatMembers = () => {
    window.setTimeout(() => onChatMembers(), 0);
  };

  const handleLeaveChat = () => {
    window.setTimeout(() => onLeaveChat?.(), 0);
  };

  const handleMarkUnread = () => {
    window.setTimeout(() => onMarkUnread?.(), 0);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="p-2 rounded-md border border-gray-300 bg-white text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition cursor-pointer flex-shrink-0"
          title="Chat menu"
          aria-label="Chat menu"
        >
          <MoreVertical className="size-4" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={handleLeaveChat} disabled={leaveDisabled}>
          <LogOut />
          {leaveDisabled ? "Leaving…" : "Leave chat"}
        </DropdownMenuItem>
        {canManageMembers && (
          <DropdownMenuItem onSelect={handleChatMembers}>
            <Users />
            Chat members
          </DropdownMenuItem>
        )}
        <NotifyMenu menu="dropdown" conversationUuid={conversationUuid} />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleMarkUnread} disabled={markUnreadDisabled}>
          <CircleDot />
          {markUnreadDisabled ? "Marking…" : "Mark unread"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
