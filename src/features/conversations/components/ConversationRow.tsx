"use client";

import type { ComponentPropsWithRef } from "react";
import Link from "next/link";
import { DateTime } from "luxon";
import type { ChatConversation } from "../hooks/useConversationList";
import { BellOff, Pencil } from "lucide-react";
import { useDraftPreview } from "../hooks/useDrafts";
import { conversationKinds } from "../kinds";

// The rest of a link's props pass through, so a wrapping `asChild` trigger (the right-click menu on
// Messages → Internal) can hand the row its ref and event handlers.
type Props = Omit<ComponentPropsWithRef<typeof Link>, "href" | "className" | "children"> & {
  conversation: ChatConversation;
  /** Each row shows its kind's icon where kinds are mixed (the All list, the header dropdown). */
  showKindIcon?: boolean;
  isActive?: boolean;
  /** Called on click, before the link navigates (the header dropdown closes itself). */
  onOpen?: () => void;
};

/**
 * One chat in a list, as on Messages → Internal and in the header's dropdown: unread in bold with a
 * blue edge, a mention in amber, the open chat in blue. A message left unsent shows as "Draft: …" in
 * place of the time, but not on the open chat, where it is in the box.
 */
export function ConversationRow({
  conversation,
  showKindIcon = false,
  isActive = false,
  onOpen,
  onClick,
  ...linkProps
}: Props) {
  const kind = conversationKinds[conversation.kind];
  const KindIcon = kind.icon;
  const savedDraft = useDraftPreview(conversation.conversationUuid);
  const draft = isActive ? null : savedDraft;
  const timeLabel = DateTime.fromISO(conversation.latestMessageAt).toRelative() ?? "";

  return (
    <Link
      {...linkProps}
      href={`/messages/internal/${conversation.conversationUuid}`}
      onClick={(event) => {
        onClick?.(event);
        onOpen?.();
      }}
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
        {conversation.isMuted && (
          <BellOff
            aria-label="Muted"
            className="ml-1.5 inline-block size-3 -translate-y-px text-gray-400"
          />
        )}
      </p>
      <p className="text-xs text-gray-500 mt-0.5 truncate">
        {conversation.hasUnreadMention ? (
          <span className="text-amber-700 font-medium">Mention · </span>
        ) : conversation.hasUnread ? (
          <span className="text-blue-600 font-medium">Unread · </span>
        ) : null}
        {draft ? (
          <>
            <Pencil aria-hidden className="mr-1 inline-block size-3 -translate-y-px" />
            <span className="font-medium text-gray-700">Draft:</span> {draft}
          </>
        ) : (
          timeLabel || "Active chat"
        )}
      </p>
    </Link>
  );
}
