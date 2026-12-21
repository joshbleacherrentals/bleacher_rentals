import { EventSpanType } from "../../util/Events";
import { CELL_HEIGHT } from "../../values/constants";
import {
  iconsEndX,
  labelWidthBesideCoin,
  placeDepositCoinSlot,
  stripeInnerHeight,
} from "../../util/depositCoinPlacement";
import { LabelText } from "./LabelText";

export type DepositCoinLayout = {
  /** The width the event's name should wrap to: narrower when the coin sits in the corner. */
  labelWidth: number | undefined;
  /** Where the coin goes in the label section, or null when the event has no overdue deposit. */
  coin: { x: number; y: number } | null;
};

/**
 * The size of the name at `width`, measured on a label that is thrown away. Give `innerHeight` to
 * measure it as the tile shows it (cut to the stripe, with the dots); leave it out for the whole name.
 */
export function measureLabel(
  span: EventSpanType,
  width: number | undefined,
  isAccessible: boolean,
  innerHeight?: number,
) {
  const label = new LabelText(span, width, isAccessible, innerHeight);
  const dims = label.getNameLabelDimensions();
  label.destroy({ children: true });
  return dims;
}

/**
 * One place that decides both things the deposit coin changes about an event: where the coin
 * goes, and how wide its name may be. `PinnableSection` takes the width for the label and
 * `attachDepositCoin` takes the position, so the two always agree.
 *
 * The coin is placed for the name at its full width (`placeDepositCoinSlot`). When that leaves
 * only the corner of the event, the name is wrapped narrower, so it ends before the coin and no
 * letters run under it. An event with no overdue deposit is left as it was.
 */
export function layoutDepositCoin({
  span,
  availableWidth,
  isAccessible,
  innerHeight = stripeInnerHeight(CELL_HEIGHT),
}: {
  span: EventSpanType;
  availableWidth: number | undefined;
  isAccessible: boolean;
  /** The height of the event's stripe inside the section's margins. */
  innerHeight?: number;
}): DepositCoinLayout {
  if (span.ev.depositOverdueDays === undefined) {
    return { labelWidth: availableWidth, coin: null };
  }

  const dims = measureLabel(span, availableWidth, isAccessible);
  const { x, y, slot } = placeDepositCoinSlot({
    nextX: iconsEndX({
      labelWidth: dims.width,
      hasGoodshuffle: !!span.ev.goodshuffleUrl,
      alertCount: span.ev.alertCount ?? 0,
    }),
    labelHeight: dims.height,
    availableWidth,
    innerHeight,
  });

  return {
    labelWidth: slot === "corner" ? labelWidthBesideCoin(availableWidth) : availableWidth,
    coin: { x, y },
  };
}
