import { Container } from "pixi.js";
import { Baker } from "../../util/Baker";
import { EventSpanType } from "../../util/Events";
import { CELL_HEIGHT } from "../../values/constants";
import { iconsEndX, placeDepositCoin, DEPOSIT_COIN_SIZE } from "../../util/depositCoinPlacement";
import type { Box } from "../../util/unionHitArea";
import { LabelText } from "./LabelText";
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
}: {
  owner: Container;
  span: EventSpanType;
  baker: Baker;
  availableWidth: number | undefined;
  isAccessible: boolean;
  /** Where the label section sits in `owner`. */
  origin: { x: number; y: number };
}): Box | null {
  const days = span.ev.depositOverdueDays;
  if (days === undefined) return null;

  // The same measurement `PinnableSection` makes, on a label that is thrown away.
  const label = new LabelText(span, availableWidth, isAccessible);
  const dims = label.getNameLabelDimensions();
  label.destroy({ children: true });

  const pos = placeDepositCoin({
    nextX: iconsEndX({
      labelWidth: dims.width,
      hasGoodshuffle: !!span.ev.goodshuffleUrl,
      alertCount: span.ev.alertCount ?? 0,
    }),
    labelHeight: dims.height,
    availableWidth,
    innerHeight: CELL_HEIGHT - 4,
  });

  const coin = new DepositOverdueIcon(baker, span.ev.eventUuid, days);
  coin.position.set(origin.x + pos.x, origin.y + pos.y);
  coin.zIndex = COIN_Z_INDEX;
  owner.sortableChildren = true;
  owner.addChild(coin);

  return {
    x: origin.x + pos.x,
    y: origin.y + pos.y,
    width: DEPOSIT_COIN_SIZE,
    height: DEPOSIT_COIN_SIZE,
  };
}
