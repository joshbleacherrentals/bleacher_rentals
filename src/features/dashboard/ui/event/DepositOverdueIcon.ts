import { Container, Graphics, Sprite, FederatedPointerEvent } from "pixi.js";
import { Baker } from "../../util/Baker";
import { DEPOSIT_COIN_SIZE } from "../../util/depositCoinPlacement";
import { depositOverdueLabel } from "../../util/depositOverdueLabel";
import { useTooltipStore } from "../../state/useTooltipStore";
import { openApHref } from "@/features/accountantCollections/utils/invoiceUrl";

/**
 * The lucide `badge-dollar-sign` icon, with the paths of lucide-react 0.487.0
 * (node_modules/lucide-react/dist/esm/icons/badge-dollar-sign.js), 24 x 24, round caps and joins.
 * Pixi cannot draw a React component, so the paths are copied; they are not changed. The colour
 * is ours: black, like the event name next to it, and no fill, as lucide draws it.
 */
const BADGE_PATH =
  "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z";
const DOLLAR_PATHS = ["M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8", "M12 18V6"];
const ICON_VIEW_BOX = 24;

const STROKE = "#000000";
const STROKE_ATTRS = `stroke="${STROKE}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;

const ICON_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ICON_VIEW_BOX} ${ICON_VIEW_BOX}">` +
  `<path d="${BADGE_PATH}" fill="none" ${STROKE_ATTRS}/>` +
  DOLLAR_PATHS.map((d) => `<path d="${d}" fill="none" ${STROKE_ATTRS}/>`).join("") +
  `</svg>`;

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
        "DepositOverdueIcon:badge-dollar-sign",
        { width: size, height: size },
        (c) => {
          const icon = new Graphics().svg(ICON_SVG);
          icon.scale.set(size / ICON_VIEW_BOX);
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
