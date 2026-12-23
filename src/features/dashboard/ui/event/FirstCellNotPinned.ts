import { Application, Container, Graphics, Rectangle } from "pixi.js";
import { EventInfo } from "../../util/Events";
import { EventBody } from "./EventBody";
import { Baker } from "../../util/Baker";
import { PinnableSection } from "./PinnableSection";
import { attachDepositCoin } from "./attachDepositCoin";
import { layoutAlertBadge } from "./alertBadgeLayout";
import { stripeInnerHeight } from "../../util/depositCoinPlacement";
import { unionHitArea } from "../../util/unionHitArea";
import { HoverableBakedSprite } from "../../util/HoverableBakedSprite";
import { CELL_WIDTH } from "../../values/constants";

/**
 * Event cell using HoverableBakedSprite for performance + interactivity
 * Demonstrates the power of the reusable hoverable baked sprite pattern
 */
export class FirstCellNotPinned extends HoverableBakedSprite {
  constructor(
    eventInfo: EventInfo,
    firstVisibleColIndex: number,
    currentColIndex: number,
    app: Application,
    baker: Baker,
    dimensions: { width: number; height: number },
    topOffset: number = 0,
    stripeHeight: number = dimensions.height,
    isAccessible: boolean = true,
  ) {
    // Use the reusable HoverableBakedSprite with our content builder
    const spanCols = eventInfo.span ? eventInfo.span.end - eventInfo.span.start + 1 : 1;
    const spanPixelWidth = spanCols * CELL_WIDTH;

    super(
      baker,
      `FirstCellNotPinned:${eventInfo.span?.ev.eventUuid}:top${topOffset}:sh${stripeHeight}:a${eventInfo.span?.ev.alertCount ?? 0}:d${eventInfo.span?.ev.depositOverdueDays !== undefined ? 1 : 0}:${isAccessible ? "acc" : "noacc"}`,
      (container) => {
        // Build the event content (unmasked — full event body visible)
        const eventCell = new EventBody(eventInfo, baker, dimensions, topOffset, isAccessible);
        container.addChild(eventCell);

        const spanWidth = eventInfo.span
          ? (eventInfo.span.end - eventInfo.span.start + 1) * CELL_WIDTH - 8
          : undefined;
        const eventCellLabel = new PinnableSection(
          eventInfo.span!,
          app,
          baker,
          spanWidth,
          isAccessible,
          stripeInnerHeight(stripeHeight),
        );
        eventCellLabel.position.y = topOffset + 4;

        // Mask only the label to its stripe so it doesn't bleed into shorter overlapping events
        // EventBody stays unmasked so the full body is always visible
        const labelWrapper = new Container();
        labelWrapper.addChild(eventCellLabel);
        const stripeMask = new Graphics()
          .rect(0, 0, spanPixelWidth, topOffset + stripeHeight - 1)
          .fill(0xffffff);
        labelWrapper.addChild(stripeMask);
        labelWrapper.mask = stripeMask;
        container.addChild(labelWrapper);
      },
      // dimensions
    );

    // The baked container spans every day in the event. Restrict its own hover
    // hit area to its start cell so it cannot capture a work tracker rendered in
    // a later cell. Those later cells have their own EventBody click targets.
    this.hitArea = new Rectangle(0, 0, dimensions.width, dimensions.height);

    // The deposit coin is live and sits after the event name, often over a later day. Pixi drops a
    // container's children when the pointer is outside its hit area, so the coin's box joins it.
    if (eventInfo.span) {
      const spanWidth = (eventInfo.span.end - eventInfo.span.start + 1) * CELL_WIDTH - 8;
      const coinBox = attachDepositCoin({
        owner: this,
        span: eventInfo.span,
        baker,
        availableWidth: spanWidth,
        isAccessible,
        origin: { x: 4, y: topOffset + 4 },
        innerHeight: stripeInnerHeight(stripeHeight),
      });

      // The alert badge shows its tooltip only when the tile is live, and a badge after a long name
      // lies beyond the first cell, so its box joins the hit area as well.
      const badge = layoutAlertBadge({
        span: eventInfo.span,
        availableWidth: spanWidth,
        isAccessible,
        innerHeight: stripeInnerHeight(stripeHeight),
      });
      const badgeBox = badge && {
        ...badge,
        x: 4 + badge.x,
        y: topOffset + 4 + badge.y,
      };

      if (coinBox || badgeBox) {
        this.hitArea = unionHitArea([
          { x: 0, y: 0, width: dimensions.width, height: dimensions.height },
          ...(coinBox ? [coinBox] : []),
          ...(badgeBox ? [badgeBox] : []),
        ]);
      }
    }
  }

  /**
   * Get the dimensions needed for positioning additional elements
   */
  public getLabelDimensions(): { width: number; height: number } {
    const bounds = this.getBounds();
    return { width: bounds.width, height: bounds.height };
  }
}
