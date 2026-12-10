"use client";

import type { ReactNode, SyntheticEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

/**
 * The layer the Work Tracker window sits in when it is opened from a repair window
 * (docs/specs/repair-work-tracker.md 4.6).
 *
 * A repair window is a modal Radix dialog. While one is open Radix turns off pointer events on the
 * body, hides everything outside the dialog from assistive technology, keeps focus inside it and
 * treats a click outside it as "close". `WorkTrackerModal` is a plain element, so rendered next to the
 * repair window it was outside all of that: its first click went to the repair window's overlay and
 * closed the repair window, and focus and scrolling were taken from it.
 *
 * Putting it inside its own Radix dialog makes it the top layer of the stack. Radix then lets the
 * window take the pointer, focus and scrolling, and leaves the layers under it alone. The layer draws
 * nothing of its own: `WorkTrackerModal` keeps its backdrop, its card and its own way of closing, so
 * Escape and a click outside do nothing here, exactly as on the Dashboard.
 *
 * The z-index is that of `WorkTrackerModal` (z-[2000]), above the repair layer (z-[1150]).
 */
const stopEvent = (event: SyntheticEvent) => event.stopPropagation();

export function WorkTrackerLayer({ children }: { children: ReactNode }) {
  return (
    <DialogPrimitive.Root open modal>
      <DialogPrimitive.Portal>
        {/* Transparent. It is here for the scroll lock Radix attaches to a dialog's overlay: without
            it the lock of the repair window underneath would still be the top one and would block
            scrolling inside the Work Tracker window. */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-[2000]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-[2000] outline-none"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogPrimitive.Title className="sr-only">Work Tracker</DialogPrimitive.Title>
          {/* The lists of the window (Bleacher, Driver, the type of a line, the address
              suggestions) are portaled to <body>, outside this dialog, and Radix's scroll lock
              cancels the wheel over anything outside the dialog: such a list could not be
              scrolled. A portal still bubbles React events to its React parent, so stopping the
              wheel and touch here, before they reach the lock on the document, covers every one of
              them, whatever component draws it. Scrolling itself is the browser's, untouched. */}
          <div className="contents" onWheel={stopEvent} onTouchMove={stopEvent}>
            {children}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
