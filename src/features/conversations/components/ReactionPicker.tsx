"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { SmilePlus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// Loaded the first time someone opens it: the emoji list is large and most visits never need it.
const EmojiPicker = dynamic(() => import("emoji-picker-react"), {
  ssr: false,
  loading: () => <p className="px-4 py-3 text-xs text-gray-400">Loading…</p>,
});

/** The row shown first: 👍 ❤️ 😂 😮 😢 🙏. The "+" after it opens every emoji, with search. */
const COMMON_REACTIONS = ["1f44d", "2764-fe0f", "1f602", "1f62e", "1f622", "1f64f"];

type Props = {
  onPick: (emoji: string) => void;
  /** The button's look, from the bar it is in. */
  className: string;
};

/** The add-a-reaction button of a message's toolbar, and its emoji popup. */
export function ReactionPicker({ onPick, className }: Props) {
  const [open, setOpen] = useState(false);

  const pick = ({ emoji }: { emoji: string }) => {
    setOpen(false);
    onPick(emoji);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Add a reaction" className={className}>
          <SmilePlus className="size-4" />
        </button>
      </PopoverTrigger>
      {/* In a portal, so a ticket window or the chat's own scrolling never cuts it off. */}
      <PopoverPrimitive.Portal>
        <PopoverContent
          align="end"
          side="top"
          collisionPadding={8}
          // Escape closes the popup only, not the ticket window behind it (it listens on `window`).
          // The focus would hold the toolbar open after the popup is gone.
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.stopPropagation()}
          className="z-[100] w-auto border-0 bg-transparent p-0 shadow-none"
        >
          {/* The library's own size is a little big here: everything in it at 90%. */}
          <div style={{ zoom: 0.9 }}>
            <EmojiPicker
              reactionsDefaultOpen
              reactions={COMMON_REACTIONS}
              onReactionClick={pick}
              onEmojiClick={pick}
              previewConfig={{ showPreview: false }}
              height={380}
              width={320}
            />
          </div>
        </PopoverContent>
      </PopoverPrimitive.Portal>
    </Popover>
  );
}
