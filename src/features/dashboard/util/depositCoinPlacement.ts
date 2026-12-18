/** Width and height of the deposit badge, in grid pixels. */
export const DEPOSIT_COIN_SIZE = 20;

/** The room one icon takes after the label: the GoodShuffle icon and the alert badge each. */
export const ICON_STEP = 20;

/** The label is drawn at y = -3 in the section, and the coin keeps 2 px clear of it. */
const LABEL_TOP = -3;
const GAP_BELOW_LABEL = 2;

/**
 * Where the icons that follow the label end, in section pixels: the label, a 4 px gap, then one
 * step for the GoodShuffle icon and one for the alert badge when the event has them. This is the
 * x that `PinnableSection` places those two icons from, and where the deposit coin starts.
 */
export function iconsEndX({
  labelWidth,
  hasGoodshuffle,
  alertCount,
}: {
  labelWidth: number;
  hasGoodshuffle: boolean;
  alertCount: number;
}): number {
  return labelWidth + 4 + (hasGoodshuffle ? ICON_STEP : 0) + (alertCount > 0 ? ICON_STEP : 0);
}

/**
 * Where the deposit coin goes inside an event's label section (x, y in section pixels).
 *
 * 1. Right after the label and the icons that are already there, on the first line.
 * 2. When that runs past the event's right edge (a one-day event with a long name: the edge is
 *    only about 100 px away, and what lies beyond it is clipped or belongs to the next event),
 *    below the label, at the left.
 * 3. When the label is so tall that there is no room below it either, in the top right corner of
 *    the event. It is the last resort: it can cover the end of the first line, but it is never
 *    drawn outside the event.
 */
export function placeDepositCoin({
  nextX,
  labelHeight,
  availableWidth,
  innerHeight,
}: {
  /** The x after the label and the icons before the coin. */
  nextX: number;
  labelHeight: number;
  /** The width the label may use; undefined when it has no limit. */
  availableWidth: number | undefined;
  /** The height of the event's first cell inside the section's margins. */
  innerHeight: number;
}): { x: number; y: number } {
  const size = DEPOSIT_COIN_SIZE;
  if (availableWidth === undefined || nextX + size <= availableWidth) return { x: nextX, y: 0 };

  const belowY = labelHeight + LABEL_TOP + GAP_BELOW_LABEL;
  if (belowY + size <= innerHeight) return { x: 0, y: Math.round(belowY) };

  return { x: Math.max(0, availableWidth - size), y: 0 };
}
