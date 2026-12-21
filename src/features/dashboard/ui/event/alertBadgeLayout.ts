import { EventSpanType } from "../../util/Events";
import { CELL_HEIGHT } from "../../values/constants";
import { ALERT_BADGE_SIZE, alertBadgeX, stripeInnerHeight } from "../../util/depositCoinPlacement";
import type { Box } from "../../util/unionHitArea";
import { layoutDepositCoin, measureLabel } from "./depositCoinLayout";

/**
 * Where the alert badge of an event sits in its label section (the section's own pixels), or null
 * when the event has no alert. It follows the name as the tile shows it: narrower when the deposit
 * coin takes the corner, cut when the name is too tall.
 *
 * `FirstCellNotPinned` needs it before anything is drawn, to make the badge part of the area that
 * wakes the tile up: a badge after a long name lies beyond the first cell.
 */
export function layoutAlertBadge({
  span,
  availableWidth,
  isAccessible,
  innerHeight = stripeInnerHeight(CELL_HEIGHT),
}: {
  span: EventSpanType;
  availableWidth: number | undefined;
  isAccessible: boolean;
  innerHeight?: number;
}): Box | null {
  if ((span.ev.alertCount ?? 0) <= 0) return null;

  const { labelWidth } = layoutDepositCoin({ span, availableWidth, isAccessible, innerHeight });
  const dims = measureLabel(span, labelWidth, isAccessible, innerHeight);

  return {
    x: alertBadgeX({ labelWidth: dims.width, hasGoodshuffle: !!span.ev.goodshuffleUrl }),
    y: 0,
    width: ALERT_BADGE_SIZE,
    height: ALERT_BADGE_SIZE,
  };
}
