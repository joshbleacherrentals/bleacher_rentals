import { DEPOSIT_COIN_SIZE, ICON_STEP } from "./depositCoinPlacement";

/** The icons are never drawn smaller than this, however thin the stripe is. */
export const MIN_ICON_SCALE = 0.4;

/** The name is never squeezed narrower than this to make room for the icons beside it. */
export const MIN_LABEL_WIDTH = 24;

/** The gap between the name and the first icon (see `alertBadgeX`). */
const NAME_ICON_GAP = 4;

/**
 * Below this height of a stripe the deposit coin cannot sit below the name or in the corner of the
 * event: the corner would be on the row of the other icons. It then has to sit on that row, beside
 * the name (see `placeDepositCoinSlot`).
 */
const COIN_ROOM_INNER_HEIGHT = 38;

/**
 * How much the icons of an event (the alert badge, the GoodShuffle icon, the deposit coin) are
 * shrunk to fit the stripe the event has. `innerHeight` is the stripe inside the section's margins:
 * 46 for a whole cell, 21 for one of two events that share it, 12.67 for one of three.
 *
 * A stripe of two events still holds the biggest icon, the 20 px coin; only three or more events in
 * one cell make the stripe thinner than the icons, and they are drawn smaller then instead of being
 * cut off at its edge.
 */
export function iconScale(innerHeight: number): number {
  const scale = (innerHeight + 2) / DEPOSIT_COIN_SIZE;
  return Math.min(1, Math.max(MIN_ICON_SCALE, scale));
}

/**
 * The top of an icon, in section pixels. Icons that are not shrunk sit at the top of the section,
 * level with the first line of the name. Shrunk icons are centred in the stripe, so they are not
 * cut off at either edge.
 */
export function iconTopY(iconHeight: number, innerHeight: number): number {
  if (iconScale(innerHeight) === 1) return 0;
  // The stripe is `innerHeight + 4` high and the section starts 4 px below its top.
  return (innerHeight - iconHeight - 4) / 2;
}

/**
 * The room the icons need after the name on its first line, in px: one step for the GoodShuffle
 * icon, one for the alert badge, and one for the deposit coin when it has to sit there too.
 */
export function iconsReserve({
  hasGoodshuffle,
  hasAlert,
  coinInline,
}: {
  hasGoodshuffle: boolean;
  hasAlert: boolean;
  coinInline: boolean;
}): number {
  return ICON_STEP * ((hasGoodshuffle ? 1 : 0) + (hasAlert ? 1 : 0) + (coinInline ? 1 : 0));
}

/** Whether the stripe is too thin for the deposit coin to go anywhere but beside the name. */
export function coinMustBeInline(innerHeight: number): boolean {
  return innerHeight < COIN_ROOM_INNER_HEIGHT;
}

/**
 * The width a name may use so that the icons after it stay inside the event.
 *
 * A name that fills the event's width pushes the icons past its edge, where they are cut off or
 * hidden. When they would not fit after the name, the name is narrowed (and wraps or ends in dots
 * sooner); when they do fit, nothing changes. The icons come first: the name is narrowed even
 * when it ends up short, down to `MIN_LABEL_WIDTH`.
 */
export function labelWidthForIcons({
  availableWidth,
  labelWidth,
  reserve,
}: {
  /** The width the event gives the name; undefined when it has no limit. */
  availableWidth: number | undefined;
  /** The width of the name as it would be without the icons. */
  labelWidth: number;
  /** What `iconsReserve` says the icons need. */
  reserve: number;
}): number | undefined {
  if (availableWidth === undefined) return undefined;
  if (reserve <= 0 || labelWidth + NAME_ICON_GAP + reserve <= availableWidth) return availableWidth;

  return Math.min(
    availableWidth,
    Math.max(MIN_LABEL_WIDTH, availableWidth - NAME_ICON_GAP - reserve),
  );
}
