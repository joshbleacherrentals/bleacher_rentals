"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Popover, PopoverContent, PopoverPortal, PopoverTrigger } from "@/components/ui/popover";
import { useConversationList } from "../hooks/useConversationList";
import { useRemoveExpiredDrafts } from "../hooks/useDrafts";
import { useClerkSupabaseClient } from "@/utils/supabase/useClerkSupabaseClient";
import { useChatAlerts } from "../hooks/useChatAlerts";
import { ChatAlertSettings } from "./ChatAlertSettings";
import { ConversationRow } from "./ConversationRow";
import { conversationsOfReadFilter, type ReadFilter } from "../utils/topics";

/**
 * The header's chat dropdown: every chat the user is in, newest message first, unread in bold — the
 * same list and rows as Messages → Internal. It runs to the bottom of the window and scrolls.
 * The sound and the pop-ups of new messages start here too, as the header is on every page.
 * The badge counts the unread chats and mentions of that same list.
 */
export function ChatNotificationsDropDown() {
  const [open, setOpen] = useState(false);
  // All by default; kept while the page is open.
  const [readFilter, setReadFilter] = useState<ReadFilter>("all");
  const { conversations } = useConversationList();
  // Here because the header is on every page.
  useRemoveExpiredDrafts(useClerkSupabaseClient());
  useChatAlerts(conversations);
  // A muted chat counts only for a mention.
  const unreadChatCount = conversations.filter(
    (c) => c.hasUnread && (!c.isMuted || c.hasUnreadMention),
  ).length;
  const unreadMentionCount = conversations.filter((c) => c.hasUnreadMention).length;
  const shown = conversationsOfReadFilter(conversations, readFilter);
  const hasUnread = unreadChatCount > 0;
  const hasUnreadMention = unreadMentionCount > 0;
  const badgeLabel = unreadChatCount > 99 ? "99+" : String(unreadChatCount);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className="relative flex items-center justify-center p-1.5 text-white/70 hover:text-white cursor-pointer transition-colors"
          aria-label={
            hasUnread
              ? `Chat notifications, ${unreadChatCount} unread${hasUnreadMention ? `, ${unreadMentionCount} mention${unreadMentionCount === 1 ? "" : "s"}` : ""}`
              : "Chat notifications"
          }
        >
          <MessageCircle
            className={`size-5 ${
              hasUnreadMention ? "text-red-400" : hasUnread ? "text-yellow-400" : ""
            }`}
          />
          {hasUnread && (
            <span
              className={`absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold leading-none ${
                hasUnreadMention ? "bg-red-500 text-white" : "bg-yellow-400 text-yellow-950"
              }`}
            >
              {badgeLabel}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverPortal>
        <PopoverContent
          align="end"
          sideOffset={8}
          collisionPadding={8}
          // Down to the bottom of the window (Radix's room below the trigger), scrolling inside.
          style={{ height: "var(--radix-popover-content-available-height)" }}
          className="p-0 w-[420px] overflow-hidden flex flex-col shadow-lg"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-white flex-shrink-0">
            <span className="text-sm font-semibold text-gray-900">
              Chat messages{" "}
              {hasUnread && (
                <span className={hasUnreadMention ? "text-red-500" : "text-yellow-600"}>
                  ({unreadChatCount}
                  {hasUnreadMention
                    ? ` · ${unreadMentionCount} mention${unreadMentionCount === 1 ? "" : "s"}`
                    : ""}
                  )
                </span>
              )}
            </span>
            <Link
              href="/messages/internal"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Open Messages
            </Link>
          </div>

          <div className="flex items-center gap-1 px-4 py-2 border-b border-gray-200 flex-shrink-0">
            <div className="flex flex-1 gap-1">
              {(["all", "unread"] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={readFilter === filter}
                  onClick={() => setReadFilter(filter)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    readFilter === filter
                      ? "bg-blue-50 text-blue-700"
                      : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {filter === "all" ? "All" : "Unread"}
                </button>
              ))}
            </div>
            <ChatAlertSettings />
          </div>

          <div className="overflow-y-auto flex-1 min-h-0">
            {shown.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-gray-400">
                <MessageCircle className="size-8" strokeWidth={1.5} />
                <p className="mt-2 text-sm">
                  {readFilter === "unread" ? "No unread chats" : "No chats yet"}
                </p>
              </div>
            ) : (
              shown.map((conversation) => (
                <ConversationRow
                  key={conversation.conversationUuid}
                  conversation={conversation}
                  showKindIcon
                  onOpen={() => setOpen(false)}
                />
              ))
            )}
          </div>
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  );
}
