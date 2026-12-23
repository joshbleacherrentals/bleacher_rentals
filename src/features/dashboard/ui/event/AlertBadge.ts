import { Container, FederatedPointerEvent, Graphics, Sprite, Text } from "pixi.js";
import { Baker } from "../../util/Baker";
import { ALERT_BADGE_SIZE } from "../../util/depositCoinPlacement";
import type { AlertTarget } from "../../util/alertTooltip";
import { alertTooltip } from "./alertTooltip";

/**
 * The red "!" on an event or a work tracker that has alerts.
 *
 * Given a `target`, the badge also tells what is wrong: while the pointer is over it, a tooltip
 * lists the title and the message of each alert. Without one (inside a baked picture, which
 * cannot react to the pointer) it is only drawn.
 *
 * It is interactive, but a click on it still opens the event: `PinnableSection` does not treat it
 * as a control that handles clicks itself.
 */
export class AlertBadge extends Sprite {
  private isHovering = false;

  constructor(
    baker: Baker,
    alertCount: number,
    private readonly target?: AlertTarget,
    /** How much the badge is shrunk to fit the thin stripe of an event that shares its cell. */
    scale: number = 1,
  ) {
    super();
    this.scale.set(scale);

    const size = ALERT_BADGE_SIZE;
    const radius = (size - 2) / 2;

    this.texture = baker.getTexture(
      `AlertBadge:${alertCount}`,
      { width: size, height: size },
      (c) => {
        const bg = new Graphics();
        bg.circle(radius + 1, radius + 1, radius).fill(0xff0000);
        c.addChild(bg);

        const label = new Text({
          // text: String(alertCount),
          text: "!",
          style: {
            fontFamily: "Helvetica",
            fontSize: 10,
            fontWeight: "bold",
            fill: 0xffffff,
            align: "center",
          },
        });
        label.anchor.set(0.5, 0.5);
        label.x = radius + 1;
        label.y = radius + 1;
        c.addChild(label);
      },
    );

    if (target) {
      this.eventMode = "static";
      this.cursor = "pointer";
      this.on("pointerenter", this.onHoverStart, this);
      this.on("pointermove", this.onHoverMove, this);
      this.on("pointerleave", this.resetHoverState, this);
    }
  }

  private onHoverStart(e: FederatedPointerEvent) {
    if (!this.target) return;
    this.isHovering = true;
    alertTooltip.enter(this.target, e.client.x, e.client.y);
  }

  private onHoverMove(e: FederatedPointerEvent) {
    if (this.isHovering) alertTooltip.move(e.client.x, e.client.y);
  }

  /** Also called by HoverableBakedSprite when it swaps back to the baked picture. */
  public resetHoverState() {
    if (!this.isHovering) return;
    this.isHovering = false;
    alertTooltip.leave();
  }

  destroy(options?: Parameters<Container["destroy"]>[0]) {
    this.resetHoverState();
    this.off("pointerenter", this.onHoverStart, this);
    this.off("pointermove", this.onHoverMove, this);
    this.off("pointerleave", this.resetHoverState, this);
    super.destroy(options);
  }
}
