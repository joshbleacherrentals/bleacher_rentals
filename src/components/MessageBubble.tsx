import type { ReactNode } from "react";

/** "Jane Smith" → "JS"; "?" for no name. */
export function nameInitials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0]?.[0] ?? "");
  return letters.toUpperCase() || "?";
}

/**
 * One message in a conversation, the same look everywhere: the internal chat and Allô texts. An
 * initials circle, the sender and time above, then the bubble; our side on the right in light blue,
 * theirs on the left in grey.
 *
 * Extras stay with their own feature: `wrapBubble` puts something around the bubble (the chat's
 * right-click menu), `meta` adds to the line above ("edited"), `footer` goes under it (read
 * receipts, a text that failed). `highlight` rings a message that mentions the reader.
 */
export function MessageBubble({
  mine,
  initials,
  name,
  time,
  meta,
  footer,
  highlight = false,
  bubbleClassName = "",
  wrapBubble,
  children,
}: {
  mine: boolean;
  initials: string;
  name: string;
  time: string;
  meta?: ReactNode;
  footer?: ReactNode;
  highlight?: boolean;
  bubbleClassName?: string;
  wrapBubble?: (bubble: ReactNode) => ReactNode;
  children: ReactNode;
}) {
  const bubble = (
    <div
      className={`cursor-default whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm text-gray-900 ${
        mine
          ? "rounded-tr-none bg-blue-100"
          : highlight
            ? "rounded-tl-none bg-amber-50 ring-2 ring-amber-300"
            : "rounded-tl-none bg-gray-100"
      } ${bubbleClassName}`}
    >
      {children}
    </div>
  );

  return (
    <div className={`flex gap-2 ${mine ? "flex-row-reverse" : "flex-row"}`}>
      <div
        className="flex size-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-medium text-white"
        style={{ backgroundColor: mine ? "#4a90d9" : "#6b7280" }}
      >
        {initials}
      </div>

      <div className={`flex max-w-[80%] flex-col ${mine ? "items-end" : "items-start"}`}>
        <div className={`mb-0.5 flex items-baseline gap-2 ${mine ? "flex-row-reverse" : ""}`}>
          <span className="text-xs font-medium text-gray-700">{name}</span>
          <span className="text-[10px] text-gray-400">{time}</span>
          {meta}
        </div>
        {wrapBubble ? wrapBubble(bubble) : bubble}
        {footer}
      </div>
    </div>
  );
}
