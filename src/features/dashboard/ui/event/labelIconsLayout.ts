import { EventSpanType } from "../../util/Events";
import { CELL_HEIGHT } from "../../values/constants";
import {
  DEPOSIT_COIN_SIZE,
  iconsEndX,
  labelWidthBesideCoin,
  placeDepositCoinSlot,
  stripeInnerHeight,
} from "../../util/depositCoinPlacement";
import {
  coinMustBeInline,
  iconScale,
  iconTopY,
  iconsReserve,
  labelWidthForIcons,
} from "../../util/iconFit";
import { LabelText } from "./LabelText";

export type LabelIconsLayout = {
  /** The width the event's name should wrap to: narrower to leave room for the icons. */
  labelWidth: number | undefined;
  /** Where the deposit coin goes in the label section, or null when there is no overdue deposit. */
  coin: { x: number; y: number } | null;
  /** How much the icons are shrunk to fit the stripe: 1, unless events share the cell. */
  scale: number;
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
 * One place that decides how an event's icons (the GoodShuffle icon, the alert badge, the deposit
 * coin) and its name share the label section. `PinnableSection` takes the width for the name and
 * the icon scale, `attachDepositCoin` and `layoutAlertBadge` take positions, so they always agree.
 *
 *  - The icons follow the name on its first line. A name that fills the event's width would push
 *    them past its edge, where they are cut off or hidden, so the name is narrowed to leave room
 *    (`labelWidthForIcons`) and wraps, or ends in dots, sooner.
 *  - In a stripe too thin for the icons (three events in a cell) they are drawn smaller and
 *    centred (`iconScale`), and the coin has to sit on that first line as well.
 *  - The coin is placed for the name as it is then (`placeDepositCoinSlot`). When that leaves only
 *    the corner of the event, the name is narrowed once more, so no letters run under the coin.
 *
 * An event with no icon is left as it was.
 */
export function layoutLabelIcons({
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
}): LabelIconsLayout {
  const scale = iconScale(innerHeight);
  const hasGoodshuffle = !!span.ev.goodshuffleUrl;
  const alertCount = span.ev.alertCount ?? 0;
  const hasDeposit = span.ev.depositOverdueDays !== undefined;

  if (!hasGoodshuffle && alertCount <= 0 && !hasDeposit) {
    return { labelWidth: availableWidth, coin: null, scale };
  }

  // The name as the tile shows it, to see whether the icons fit after it.
  const natural = measureLabel(span, availableWidth, isAccessible, innerHeight);
  const reserve = iconsReserve({
    hasGoodshuffle,
    hasAlert: alertCount > 0,
    coinInline: hasDeposit && coinMustBeInline(innerHeight),
  });
  let labelWidth = labelWidthForIcons({ availableWidth, labelWidth: natural.width, reserve });
  const dims =
    labelWidth === availableWidth
      ? natural
      : measureLabel(span, labelWidth, isAccessible, innerHeight);

  if (!hasDeposit) return { labelWidth, coin: null, scale };

  const { x, y, slot } = placeDepositCoinSlot({
    nextX: iconsEndX({ labelWidth: dims.width, hasGoodshuffle, alertCount }),
    labelHeight: dims.height,
    availableWidth,
    innerHeight,
  });

  if (slot === "corner" && labelWidth !== undefined) {
    labelWidth = Math.min(labelWidth, labelWidthBesideCoin(availableWidth) ?? labelWidth);
  }

  return {
    labelWidth,
    // Beside the name the coin is level with the other icons; below it and in the corner it is
    // where `placeDepositCoinSlot` put it.
    coin: { x, y: slot === "inline" ? iconTopY(DEPOSIT_COIN_SIZE * scale, innerHeight) : y },
    scale,
  };
}
