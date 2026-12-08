"use client";

import { useRef, type ReactNode, type RefObject } from "react";
import { useFillRestOfScreen } from "@/hooks/useFillRestOfScreen";

/**
 * A box that reaches the bottom of the window and scrolls on its own, so a long list scrolls inside
 * it rather than the whole page. `bottomGapPx` is the padding left below it (the default suits a
 * padded card on a padded page). Pass `scrollRef` to scroll it yourself, as the Texts tab does to
 * open at the newest text.
 */
export function FillScreenScroll({
  children,
  className = "",
  bottomGapPx = 32,
  scrollRef,
}: {
  children: ReactNode;
  className?: string;
  bottomGapPx?: number;
  scrollRef?: RefObject<HTMLDivElement | null>;
}) {
  const ownRef = useRef<HTMLDivElement>(null);
  const ref = scrollRef ?? ownRef;
  useFillRestOfScreen(ref, { bottomGapPx });
  return (
    // Rows inside (calls, emails) widen their hover background with -mx-2; the box's own -mx-2 px-2
    // gives that room, and overflow-x-hidden keeps anything wider from scrolling sideways.
    <div ref={ref} className={`-mx-2 overflow-x-hidden overflow-y-auto px-2 ${className}`}>
      {children}
    </div>
  );
}
