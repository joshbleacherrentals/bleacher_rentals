"use client";

import { messageSummary, type MessageAttachment } from "../utils/attachments";
import type { MessageGif } from "../utils/gifs";
import { truncateReplyPreview } from "../utils/replyPreview";

type Props = {
  authorName: string;
  bodyPreview: string;
  onJump: () => void;
  /** Bubble is on the right (own message). */
  isOwnBubble: boolean;
};

/** Clickable quoted parent message inside a reply bubble. */
export function MessageReplyQuote({ authorName, bodyPreview, onJump, isOwnBubble }: Props) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onJump();
      }}
      className={[
        "mb-2 w-full text-left rounded-md border-l-2 pl-2 pr-1 py-1 transition cursor-pointer",
        "hover:opacity-80",
        isOwnBubble ? "border-blue-500 bg-blue-200/40" : "border-blue-500 bg-black/5",
      ].join(" ")}
    >
      <p className="text-[11px] font-semibold text-blue-600 truncate">{authorName}</p>
      <p className="text-[11px] text-gray-600 truncate">{bodyPreview}</p>
    </button>
  );
}

/** Quote preview of a message: its text, or what its files are, or that it is a GIF. */
export function replyQuotePreview(
  body: string,
  files: readonly MessageAttachment[] = [],
  gif: MessageGif | null = null,
): string {
  return truncateReplyPreview(messageSummary(body, files, gif));
}
