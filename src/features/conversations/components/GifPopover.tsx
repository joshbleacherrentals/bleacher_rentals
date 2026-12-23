"use client";

import type { ReactNode } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import type { MessageGif } from "../utils/gifs";
import { GifPicker } from "./GifPicker";

/** The GIF search, over the "+" it is opened from (`children`). */
export function GifPopover({
  apiKey,
  open,
  onOpenChange,
  onPick,
  onClosed,
  children,
}: {
  apiKey: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (gif: MessageGif) => void;
  /** Puts the focus back in the message box. */
  onClosed: () => void;
  children: ReactNode;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <div>{children}</div>
      </PopoverAnchor>
      {/* In a portal, so a ticket window or the chat's own scrolling never cuts it off. */}
      <PopoverPrimitive.Portal>
        <PopoverContent
          align="start"
          side="top"
          collisionPadding={8}
          aria-label="Send a GIF"
          // Escape closes the popup only, not the ticket window behind it (it listens on `window`).
          onEscapeKeyDown={(event) => event.stopPropagation()}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onClosed();
          }}
          className="z-[100] h-[26rem] max-h-(--radix-popover-content-available-height) w-[22rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-lg p-0 shadow-lg"
        >
          {apiKey && (
            <GifPicker
              apiKey={apiKey}
              onPick={(gif) => {
                onOpenChange(false);
                onPick(gif);
              }}
            />
          )}
        </PopoverContent>
      </PopoverPrimitive.Portal>
    </Popover>
  );
}
