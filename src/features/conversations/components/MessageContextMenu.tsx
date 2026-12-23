"use client";

import { Copy, Ellipsis, Eye, Pencil, Reply } from "lucide-react";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ReactionPicker } from "./ReactionPicker";

/** What can be done with a message. What is left out is not offered. */
export type MessageActions = {
  body: string;
  onReact?: (emoji: string) => void;
  onReply?: () => void;
  onEdit?: () => void;
  onViewReadReceipts?: () => void;
};

async function copy(body: string) {
  try {
    await navigator.clipboard.writeText(body.trim());
    createSuccessToast(["Message copied to clipboard."]);
  } catch {
    createErrorToastNoThrow(["The message could not be copied."]);
  }
}

/** The one list behind the right-click menu and the "…" button. */
function menuItems({ body, onReply, onEdit, onViewReadReceipts }: MessageActions) {
  const items = [
    { label: "Reply", icon: Reply, run: onReply },
    { label: "Copy", icon: Copy, run: body.trim() ? () => void copy(body) : undefined },
    { label: "Edit", icon: Pencil, run: onEdit },
    { label: "View read receipts", icon: Eye, run: onViewReadReceipts },
  ];
  return items.flatMap(({ label, icon, run }) =>
    // Deferred until the menu has closed: a dialog opened before would fight it for the focus.
    run ? [{ label, Icon: icon, select: () => void window.setTimeout(run, 0) }] : [],
  );
}

/** Right-click (or a long press) on a message. */
export function MessageContextMenu({
  actions,
  children,
}: {
  actions: MessageActions;
  children: React.ReactNode;
}) {
  const items = menuItems(actions);
  if (items.length === 0) return children;
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        {items.map(({ label, Icon, select }) => (
          <ContextMenuItem key={label} onSelect={select}>
            <Icon />
            {label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}

const BUTTON =
  "flex size-7 cursor-pointer items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none";

/**
 * React, reply and "…" at a message's top right. Shown while the message is hovered, while one of them
 * has the focus or is open, and, on a touch screen, once the message is tapped (`shown`).
 */
export function MessageToolbar({ actions, shown }: { actions: MessageActions; shown: boolean }) {
  const items = menuItems(actions);
  if (!actions.onReact && items.length === 0) return null;
  return (
    <div
      className={cn(
        "pointer-events-none absolute -top-4 right-4 z-10 flex rounded-md border border-gray-200 bg-white p-0.5 opacity-0 shadow-sm",
        "group-hover/message:pointer-events-auto group-hover/message:opacity-100",
        "focus-within:pointer-events-auto focus-within:opacity-100",
        "has-[[aria-expanded=true]]:pointer-events-auto has-[[aria-expanded=true]]:opacity-100",
        shown && "pointer-events-auto opacity-100",
      )}
    >
      {actions.onReact && <ReactionPicker onPick={actions.onReact} className={BUTTON} />}
      {actions.onReply && (
        <button type="button" aria-label="Reply" onClick={actions.onReply} className={BUTTON}>
          <Reply className="size-4" />
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="More actions" className={BUTTON}>
            <Ellipsis className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-52"
          // The focus would hold the toolbar open after the menu is gone.
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          {items.map(({ label, Icon, select }) => (
            <DropdownMenuItem key={label} onSelect={select}>
              <Icon />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
