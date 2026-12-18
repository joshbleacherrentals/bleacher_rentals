"use client";

import { usePathname } from "next/navigation";
import { useInternalChatCapabilities } from "@/features/conversations/hooks/useInternalChatCapabilities";
import { InternalMessagesSidebar } from "@/features/conversations/components/InternalMessagesSidebar";

export default function InternalMessagesLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { useInternalChat: canUseInternalChat } = useInternalChatCapabilities();

  const selectedConversationUuid = pathname.match(/^\/messages\/internal\/([^/]+)/)?.[1] ?? null;

  if (!canUseInternalChat) {
    return (
      <p className="text-sm text-gray-500 p-6 py-8 text-center">
        Internal chat is not available for your role yet.
      </p>
    );
  }

  return (
    // Fills the page under the header, edge to edge, like a page rather than a card.
    <div className="flex h-full min-h-[520px] overflow-hidden bg-white">
      <InternalMessagesSidebar selectedConversationUuid={selectedConversationUuid} />
      <div className="flex-1 min-w-0 flex flex-col min-h-0">{children}</div>
    </div>
  );
}
