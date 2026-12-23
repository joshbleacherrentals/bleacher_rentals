import { Container } from "pixi.js";
import { Baker } from "../../util/Baker";
import { EventSpanType } from "../../util/Events";
import { CELL_HEIGHT } from "../../values/constants";
import { stripeInnerHeight, DEPOSIT_COIN_SIZE } from "../../util/depositCoinPlacement";
import type { Box } from "../../util/unionHitArea";
import { layoutLabelIcons } from "./labelIconsLayout";
import { DepositOverdueIcon } from "./DepositOverdueIcon";

/** Above the baked picture and the live content of the event, which sit at zIndex 0. */
const COIN_Z_INDEX = 1;

/**
 * Adds the deposit coin of an event as a live child of `owner`, outside its baked picture.
 *
 * An event is a baked picture that turns live only when the pointer is over its hit area, so a
 * coin drawn into the picture would be dead wherever the hit area does not reach (the second day of
 * an event). Here the coin is always live, and the caller widens the hit area by the box returned.
 * The coin is placed exactly where it would be in the label section at `origin`: after the label
 * and the icons `PinnableSection` draws (`iconsEndX`).
 *
 * Returns the coin's box in `owner`'s coordinates, or null when the event has no overdue deposit.
 */
export function attachDepositCoin({
  owner,
  span,
  baker,
  availableWidth,
  isAccessible,
  origin,
  innerHeight = stripeInnerHeight(CELL_HEIGHT),
  zIndex = COIN_Z_INDEX,
}: {
  owner: Container;
  span: EventSpanType;
  baker: Baker;
  availableWidth: number | undefined;
  isAccessible: boolean;
  /** Where the label section sits in `owner`. */
  origin: { x: number; y: number };
  /**
   * The height the coin may use inside the section's margins. Less than a cell when events overlap
   * and each takes a stripe of it, so the coin never lands in another event's stripe.
   */
  innerHeight?: number;
  /**
   * Where the coin sits among the siblings of `owner` that are sorted by zIndex. It must be above
   * the label it belongs to, and below the next event's label when events overlap.
   */
  zIndex?: number;
}): Box | null {
  const days = span.ev.depositOverdueDays;
  if (days === undefined) return null;

  // The same layout `PinnableSection` takes the width of the name from, so the two agree.
  const { coin: pos, scale } = layoutLabelIcons({
    span,
    availableWidth,
    isAccessible,
    innerHeight,
  });
  if (!pos) return null;

  const coin = new DepositOverdueIcon(baker, span.ev.eventUuid, days);
  coin.scale.set(scale);
  coin.position.set(origin.x + pos.x, origin.y + pos.y);
  coin.zIndex = zIndex;
  owner.sortableChildren = true;
  owner.addChild(coin);

  return {
    x: origin.x + pos.x,
    y: origin.y + pos.y,
    width: DEPOSIT_COIN_SIZE * scale,
    height: DEPOSIT_COIN_SIZE * scale,
  };
}
