"use client";

import { tooltipPlacement } from "./tooltipPlacement";

/**
 * Presentational shell for dashboard hover tooltips: a fixed, pointer-transparent
 * box positioned near the cursor that flips to the left when close to the right edge
 * and above the cursor when a tall tooltip would not fit below it.
 * Shared by the address, distance and alert tooltips so positioning stays in one place.
 */
export function TooltipBox({
  x,
  y,
  bottomRoom,
  children,
}: {
  x: number;
  y: number;
  /** How much room a tooltip needs below the cursor, in px; taller tooltips pass more. */
  bottomRoom?: number;
  children: React.ReactNode;
}) {
  const style: React.CSSProperties =
    typeof window === "undefined"
      ? { left: x + 12, top: y + 12 }
      : tooltipPlacement({
          x,
          y,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          bottomRoom,
        });

  return (
    <div
      className="pointer-events-none fixed z-50 max-w-xs rounded bg-gray-900 px-2 py-1 text-xs text-white shadow-lg"
      style={style}
    >
      {children}
    </div>
  );
}
