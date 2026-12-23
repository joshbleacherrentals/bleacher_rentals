import { Container, Text, Graphics, Application } from "pixi.js";
import { EventSpanType } from "../../util/Events";
import { LabelText } from "./LabelText";
import { GoodShuffleIcon } from "./GoodShuffleIcon";
import { AlertBadge } from "./AlertBadge";
import { ALERT_BADGE_SIZE, alertBadgeX, stripeInnerHeight } from "../../util/depositCoinPlacement";
import { layoutLabelIcons } from "./labelIconsLayout";
import { iconTopY } from "../../util/iconFit";
import { CELL_HEIGHT } from "../../values/constants";
import { Baker } from "../../util/Baker";
import { loadEventForModal } from "@/features/eventConfiguration/functions/loadEventForModal";

/** The GoodShuffle icon is drawn 16 px square (see GoodShuffleIcon). */
const GOODSHUFFLE_ICON_SIZE = 16;

/**
 * Event cell label that can render in different modes for optimal caching
 * - static: Just text, can be fully baked
 * - dynamic: Text + static triangle, can be baked as unit
 * - separated: Text baked separately, triangle rendered live for animation
 */
export class PinnableSection extends Container {
  private labelText: LabelText;
  private eventInfo: EventSpanType;

  constructor(
    eventInfo: EventSpanType,
    app: Application,
    baker: Baker,
    availableWidth?: number,
    isAccessible: boolean = true,
    /** The height of the event's stripe inside the section's margins (see `stripeInnerHeight`). */
    innerHeight: number = stripeInnerHeight(CELL_HEIGHT),
  ) {
    super();
    this.position.set(4, 4);

    this.eventInfo = eventInfo;

    // Make clickable
    this.eventMode = "static";
    this.cursor = "pointer";
    this.on("pointerdown", this.handleClick.bind(this));

    // Always create the static label. An event with icons may get a narrower name, so that the
    // icons after it stay inside the event, and one with an overdue deposit, so that it ends before
    // the coin in the corner. In a thin stripe the icons are shrunk (`scale`) to fit it.
    const { labelWidth, scale } = layoutLabelIcons({
      span: eventInfo,
      availableWidth,
      isAccessible,
      innerHeight,
    });
    this.labelText = new LabelText(eventInfo, labelWidth, isAccessible, innerHeight);
    const labelDimensions = this.labelText.getNameLabelDimensions();
    const hasGoodshuffle = !!eventInfo.ev.goodshuffleUrl;

    if (eventInfo.ev.goodshuffleUrl) {
      const gsLogo = new GoodShuffleIcon(baker, eventInfo.ev.goodshuffleUrl);
      if (scale === 1) {
        gsLogo.position.set(labelDimensions.width + 4, 0);
        this.addChild(gsLogo);
      } else {
        // The icon animates its own scale on hover, so the shrinking is done on a holder around it.
        const holder = new Container();
        holder.addChild(gsLogo);
        holder.scale.set(scale);
        holder.position.set(
          labelDimensions.width + 4,
          iconTopY(GOODSHUFFLE_ICON_SIZE * scale, innerHeight),
        );
        this.addChild(holder);
      }
    }

    // Damage is shown by the red cell overlay (damageOverlayRanges), not by this badge: a damaged
    // bleacher used to add +1 here, so an event with no alert at all still wore one and there was
    // nothing to open in the event form.
    const alertCount = eventInfo.ev.alertCount ?? 0;
    if (alertCount > 0) {
      // Hovering the badge says what is wrong. Its alerts are those of the event and of its place
      // on this bleacher, the same the badge counted (the open event's place is `alertBleacher…`).
      const badge = new AlertBadge(
        baker,
        alertCount,
        {
          eventUuid: eventInfo.ev.eventUuid,
          bleacherEventUuid: eventInfo.ev.alertBleacherEventUuid ?? eventInfo.ev.bleacherEventUuid,
        },
        scale,
      );
      badge.position.set(
        alertBadgeX({ labelWidth: labelDimensions.width, hasGoodshuffle }),
        iconTopY(ALERT_BADGE_SIZE * scale, innerHeight),
      );
      this.addChild(badge);
    }

    // The deposit coin is not drawn here: it is live, outside the baked picture (attachDepositCoin),
    // and starts where these icons end (iconsEndX).

    this.addChild(this.labelText);

    // console.log("PinnableSection");
  }

  private async handleClick(e: any) {
    // Don't handle if clicking on an interactive child (like GoodShuffleIcon)
    // Check if the target or any parent is an interactive element
    let target = e.target;
    while (target && target !== this) {
      // The alert badge is only hoverable (it shows a tooltip): a click on it opens the event.
      if (
        target.eventMode === "static" &&
        target !== this.labelText &&
        !(target instanceof AlertBadge)
      ) {
        return; // Let the child handle it
      }
      target = target.parent;
    }

    await loadEventForModal(this.eventInfo.ev.eventUuid, "dashboard");
  }

  /**
   * Clean up resources
   */
  destroy(options?: Parameters<Container["destroy"]>[0]) {
    // Clean up hover event listeners
    this.off("pointerenter");
    this.off("pointerleave");

    // Logo will be cleaned up automatically if it's a child
    super.destroy(options);
  }
}
