import { Container, Graphics, Sprite, FederatedPointerEvent } from "pixi.js";
import { Baker } from "../../util/Baker";
import { DEPOSIT_COIN_SIZE } from "../../util/depositCoinPlacement";
import { depositOverdueLabel } from "../../util/depositOverdueLabel";
import { DEPOSIT_COIN_SVG, DEPOSIT_COIN_VIEW_BOX } from "../../util/depositCoinSvg";
import { useTooltipStore } from "../../state/useTooltipStore";
import { openApHref } from "@/features/accountantCollections/utils/invoiceUrl";

/**
 * A dollar badge on an event whose deposit is overdue. Hover shows "Deposit overdue — N days";
 * a click opens the event's invoice page in Collections in a new tab.
 *
 * Same pattern as GoodShuffleIcon: a static, clickable Container with a baked texture. The click
 * is a `pointertap` (down and up on the icon), so a grid drag that happens to end over it does
 * not open the invoice, and it stops there so the event behind it does not also open.
 */
export class DepositOverdueIcon extends Container {
  private iconSprite: Sprite;
  private isHovering = false;
  private readonly eventUuid: string;
  private readonly tooltipText: string;

  constructor(baker: Baker, eventUuid: string, daysOverdue: number) {
    super();
    this.eventUuid = eventUuid;
    this.tooltipText = depositOverdueLabel(daysOverdue);

    const size = DEPOSIT_COIN_SIZE;
    this.iconSprite = new Sprite(
      baker.getTexture(
        "DepositOverdueIcon:badge-dollar-sign:filled",
        { width: size, height: size },
        (c) => {
          const icon = new Graphics().svg(DEPOSIT_COIN_SVG);
          icon.scale.set(size / DEPOSIT_COIN_VIEW_BOX);
          c.addChild(icon);
        },
      ),
    );
    this.addChild(this.iconSprite);

    this.eventMode = "static";
    this.cursor = "pointer";
    this.on("pointerenter", this.onHoverStart, this);
    this.on("pointermove", this.onHoverMove, this);
    this.on("pointerleave", this.onHoverEnd, this);
    this.on("pointertap", this.onTap, this);
  }

  private onHoverStart(e: FederatedPointerEvent) {
    this.isHovering = true;
    useTooltipStore
      .getState()
      .show({ kind: "text", text: this.tooltipText }, e.client.x, e.client.y);
  }

  private onHoverMove(e: FederatedPointerEvent) {
    if (!this.isHovering) return;
    useTooltipStore
      .getState()
      .show({ kind: "text", text: this.tooltipText }, e.client.x, e.client.y);
  }

  private onHoverEnd() {
    this.resetHoverState();
  }

  private onTap(e: FederatedPointerEvent) {
    e.stopPropagation();
    window.open(openApHref(this.eventUuid), "_blank", "noopener");
  }

  /** Called by HoverableBakedSprite when it swaps back to the baked texture. */
  public resetHoverState() {
    if (!this.isHovering) return;
    this.isHovering = false;
    const store = useTooltipStore.getState();
    if (store.content?.kind === "text") store.hide();
  }

  destroy(options?: Parameters<Container["destroy"]>[0]) {
    this.resetHoverState();
    this.off("pointerenter", this.onHoverStart, this);
    this.off("pointermove", this.onHoverMove, this);
    this.off("pointerleave", this.onHoverEnd, this);
    this.off("pointertap", this.onTap, this);
    super.destroy(options);
  }
}
