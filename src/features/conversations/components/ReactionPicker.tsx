"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { SmilePlus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// Loaded the first time someone opens it: the emoji list is large and most visits never need it.
const EmojiPicker = dynamic(() => import("emoji-picker-react"), {
  ssr: false,
  loading: () => <p className="px-4 py-3 text-xs text-gray-400">Loading…</p>,
});

/** The row shown first: 👍 ❤️ 😂 😮 😢 🙏. The "+" after it opens every emoji, with search. */
const COMMON_REACTIONS = ["1f44d", "2764-fe0f", "1f602", "1f62e", "1f622", "1f64f"];

type Props = {
  onPick: (emoji: string) => void;
};

/**
 * The add-a-reaction button on a bubble's top right corner, and its emoji popup. Place it inside a
 * `group/message relative` element: it shows while that is hovered, while it is open or focused, and
 * always on a touch screen, which has no hover.
 */
export function ReactionPicker({ onPick }: Props) {
  const [open, setOpen] = useState(false);

  const pick = ({ emoji }: { emoji: string }) => {
    setOpen(false);
    onPick(emoji);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Add a reaction"
          className={cn(
            "absolute -right-2.5 -top-2.5 z-10 flex size-6 cursor-pointer items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 shadow-sm transition-opacity hover:text-gray-900",
            "opacity-0 focus-visible:opacity-100 group-hover/message:opacity-100 [@media(hover:none)]:opacity-100",
            open && "opacity-100",
          )}
        >
          <SmilePlus className="size-3.5" />
        </button>
      </PopoverTrigger>
      {/* In a portal, so a ticket window or the chat's own scrolling never cuts it off. */}
      <PopoverPrimitive.Portal>
        <PopoverContent
          align="end"
          side="top"
          collisionPadding={8}
          // Escape closes the popup only, not the ticket window behind it (it listens on `window`).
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
