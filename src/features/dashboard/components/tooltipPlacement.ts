const TOOLTIP_OFFSET = 12;
const RIGHT_EDGE_THRESHOLD = 300;
const DEFAULT_BOTTOM_ROOM = 48;

/** The CSS offsets of a fixed tooltip: exactly one of left/right and one of top/bottom. */
export type TooltipPlacement =
  | { left: number; top: number }
  | { left: number; bottom: number }
  | { right: number; top: number }
  | { right: number; bottom: number };

/**
 * Where a tooltip goes relative to the pointer: right of it and below it, flipped to the left
 * within 300 px of the right edge and above it when `bottomRoom` px do not remain below. A short
 * tooltip needs little room; a list of alerts is tall and passes more.
 */
export function tooltipPlacement({
  x,
  y,
  viewportWidth,
  viewportHeight,
  bottomRoom = DEFAULT_BOTTOM_ROOM,
}: {
  x: number;
  y: number;
  viewportWidth: number;
  viewportHeight: number;
  bottomRoom?: number;
}): TooltipPlacement {
  const nearRightEdge = x > viewportWidth - RIGHT_EDGE_THRESHOLD;
  const nearBottom = y > viewportHeight - bottomRoom;

  const horizontal = nearRightEdge
    ? { right: viewportWidth - x + TOOLTIP_OFFSET }
    : { left: x + TOOLTIP_OFFSET };
  const vertical = nearBottom
    ? { bottom: viewportHeight - y + TOOLTIP_OFFSET }
    : { top: y + TOOLTIP_OFFSET };

  return { ...horizontal, ...vertical } as TooltipPlacement;
}
