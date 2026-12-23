"use client";

import { messageSummary, type MessageAttachment } from "../utils/attachments";
import type { MessageGif } from "../utils/gifs";
import { truncateReplyPreview } from "../utils/replyPreview";

type Props = {
  authorName: string;
  bodyPreview: string;
  onJump: () => void;
};

/** Clickable quoted parent message above a reply. */
export function MessageReplyQuote({ authorName, bodyPreview, onJump }: Props) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onJump();
      }}
      className="my-0.5 block max-w-full cursor-pointer truncate border-l-2 border-lighterBlue pl-2 text-left text-xs text-gray-500 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
    >
      <span className="font-medium text-lightBlue">{authorName}</span>
      {bodyPreview && `: ${bodyPreview}`}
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
