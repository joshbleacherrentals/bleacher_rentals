/** Width and height of the deposit badge, in grid pixels. */
export const DEPOSIT_COIN_SIZE = 20;

/** The room one icon takes after the label: the GoodShuffle icon and the alert badge each. */
export const ICON_STEP = 20;

/** The label is drawn at y = -3 in the section, and the coin keeps 2 px clear of it. */
const LABEL_TOP = -3;
const GAP_BELOW_LABEL = 2;

/** The gap kept between the text and a coin that sits in the corner beside it. */
const COIN_TEXT_GAP = 2;
/** The text is never squeezed narrower than this to make room for the coin. */
const MIN_WRAP_WIDTH = 40;

/** The margin above the label inside an event's stripe (the label section sits 4 px down). */
const SECTION_TOP_MARGIN = 4;

/**
 * The height of an event's stripe inside the section's margins, for `placeDepositCoin`. A cell with
 * one event is one stripe of the whole cell; events that share a cell each take a part of it.
 */
export function stripeInnerHeight(stripeHeight: number): number {
  return Math.max(0, stripeHeight - SECTION_TOP_MARGIN);
}

/** Width and height of the alert badge, in grid pixels (the circle `AlertBadge` draws). */
export const ALERT_BADGE_SIZE = 18;

/**
 * Where the alert badge starts, in section pixels: after the label and a 4 px gap, and after the
 * GoodShuffle icon when the event has one. The GoodShuffle icon comes first.
 */
export function alertBadgeX({
  labelWidth,
  hasGoodshuffle,
}: {
  labelWidth: number;
  hasGoodshuffle: boolean;
}): number {
  return labelWidth + 4 + (hasGoodshuffle ? ICON_STEP : 0);
}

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
  return alertBadgeX({ labelWidth, hasGoodshuffle }) + (alertCount > 0 ? ICON_STEP : 0);
}

/**
 * Where `placeDepositCoinSlot` put the coin: "inline" after the text and icons, "below" a one-line
 * label, or in the "corner" of the event when there is no room beside or below the text.
 */
export type DepositCoinSlot = "inline" | "below" | "corner";

/**
 * Where the deposit coin goes inside an event's label section (x, y in section pixels), and which
 * of the three places it took.
 *
 * 1. Right after the label and the icons that are already there, on the first line.
 * 2. When that runs past the event's right edge (a one-day event with a long name: the edge is
 *    only about 100 px away, and what lies beyond it is clipped or belongs to the next event),
 *    below the label, at the left.
 * 3. When the label is so tall that there is no room below it either, in the bottom right corner
 *    of the event. It is the last resort: it can cover the end of a lower line of the name, but it
 *    is never drawn outside the event, and never on the alert badge or the GoodShuffle icon. Those
 *    sit on the first line, and on a name that wraps they sit at the right edge, which is exactly
 *    where a top right corner would put the coin. The bottom right corner starts one icon row
 *    (20 px) below them, as long as the event is at least two icon rows high (`innerHeight` 40+).
 */
export function placeDepositCoinSlot({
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
  /**
   * The height of the event's stripe inside the section's margins: the whole cell minus 4 px, or
   * less when events overlap and share the cell.
   */
  innerHeight: number;
}): { x: number; y: number; slot: DepositCoinSlot } {
  const size = DEPOSIT_COIN_SIZE;
  if (availableWidth === undefined || nextX + size <= availableWidth) {
    return { x: nextX, y: 0, slot: "inline" };
  }

  const belowY = labelHeight + LABEL_TOP + GAP_BELOW_LABEL;
  if (belowY + size <= innerHeight) return { x: 0, y: Math.round(belowY), slot: "below" };

  return {
    x: Math.max(0, availableWidth - size),
    y: Math.max(0, innerHeight - size),
    slot: "corner",
  };
}

/** Where the deposit coin goes (x, y in section pixels); see `placeDepositCoinSlot`. */
export function placeDepositCoin(args: Parameters<typeof placeDepositCoinSlot>[0]): {
  x: number;
  y: number;
} {
  const { x, y } = placeDepositCoinSlot(args);
  return { x, y };
}

/**
 * The width the name may use when the coin sits in the corner (`slot` "corner"): the text wraps
 * before the coin instead of running under it. The coin keeps a small gap from the text, and the
 * text is never squeezed below 40 px (nor given more room than it had).
 */
export function labelWidthBesideCoin(availableWidth: number | undefined): number | undefined {
  if (availableWidth === undefined) return undefined;
  return Math.max(
    Math.min(availableWidth, MIN_WRAP_WIDTH),
    availableWidth - DEPOSIT_COIN_SIZE - COIN_TEXT_GAP,
  );
}
