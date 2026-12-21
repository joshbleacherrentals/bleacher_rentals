import { CanvasTextMetrics, Container, Text, TextStyle } from "pixi.js";
import { EventSpanType } from "../../util/Events";
import { loadEventForModal } from "@/features/eventConfiguration/functions/loadEventForModal";
import { loadSubrentalEventById } from "../../db/client/loadSubrentalEventById";
import { maxLinesThatFit, truncateLinesWithEllipsis } from "../../util/truncateLines";

/**
 * Static event label component without any interactive elements
 * This can be safely baked into a RenderTexture for performance
 */
export class LabelText extends Container {
  private nameLabel: Text;
  private addressLabel?: Text;
  private eventInfo: EventSpanType;

  /**
   * @param innerHeight The height of the event's stripe inside the section's margins. A name too
   *   tall for it is cut to the lines that fit and ends in three dots. Leave it out to get the
   *   name in full (to measure it).
   */
  constructor(
    eventInfo: EventSpanType,
    availableWidth?: number,
    isAccessible: boolean = true,
    innerHeight?: number,
  ) {
    super();

    this.eventInfo = eventInfo;

    // Make clickable
    this.eventMode = "static";
    this.cursor = "pointer";
    this.on("pointerdown", this.handleClick.bind(this));

    // Determine text color based on booked status
    const isBooked = !!eventInfo.ev.booked;
    const isSubrental = !!eventInfo.ev.isSubrental;
    const eventColor = isSubrental
      ? 0x6366f1 // indigo-500
      : eventInfo.ev.hslHue != null
        ? this.hslToRgbInt(eventInfo.ev.hslHue, isAccessible ? 60 : 20, isAccessible ? 60 : 70)
        : 0x808080;
    const textColor = isBooked && !isSubrental ? 0x000000 : isSubrental ? 0x000000 : eventColor;

    // Event name (main label)
    const style = new TextStyle({
      fontFamily: "Helvetica",
      fontSize: 13,
      fontWeight: "500",
      align: "left",
      fill: textColor,
      ...(availableWidth != null && { wordWrap: true, wordWrapWidth: availableWidth }),
    });
    const name = isSubrental ? "SUB-RENTAL" : `${eventInfo.ev.eventName}`;
    let text = name;
    if (innerHeight !== undefined) {
      text = this.fitToHeight(name, style, availableWidth, innerHeight);
      // The cut name is already broken into lines that fit. Pixi would wrap it a second time, and
      // a word wider than the label (it is never broken) then gets an empty line after it, which
      // pushes the last visible line, the one with the dots, out of the event.
      if (text !== name) style.wordWrap = false;
    }
    this.nameLabel = new Text({ text, style });
    this.nameLabel.position.set(-2, -3);
    this.addChild(this.nameLabel);
  }

  /**
   * The name as it fits the event's stripe: the lines that fit, the last one ending in three dots
   * when the name goes on below the stripe.
   */
  private fitToHeight(
    name: string,
    style: TextStyle,
    availableWidth: number | undefined,
    innerHeight: number,
  ): string {
    const metrics = CanvasTextMetrics.measureText(name, style);
    const maxLines = maxLinesThatFit(innerHeight, metrics.lineHeight);
    if (metrics.lines.length <= maxLines) return name;

    return truncateLinesWithEllipsis({
      lines: metrics.lines,
      maxLines,
      maxWidth: availableWidth,
      measure: (text) => CanvasTextMetrics.measureText(text, style, undefined, false).width,
    }).join("\n");
  }

  private async handleClick(e: any) {
    // Don't handle if clicking on an interactive child (like GoodShuffleIcon)
    if (e.target !== this && e.target.eventMode === "static") {
      return;
    }

    if (this.eventInfo.ev.isSubrental) {
      await loadSubrentalEventById(this.eventInfo.ev.eventUuid);
      return;
    }

    await loadEventForModal(this.eventInfo.ev.eventUuid, "dashboard");
  }

  /**
   * Convert HSL to RGB integer for text color
   */
  private hslToRgbInt(h: number, s: number, l: number): number {
    const S = s / 100,
      L = l / 100;
    const C = (1 - Math.abs(2 * L - 1)) * S;
    const X = C * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = L - C / 2;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) [r, g, b] = [C, X, 0];
    else if (h < 120) [r, g, b] = [X, C, 0];
    else if (h < 180) [r, g, b] = [0, C, X];
    else if (h < 240) [r, g, b] = [0, X, C];
    else if (h < 300) [r, g, b] = [X, 0, C];
    else [r, g, b] = [C, 0, X];
    const R = Math.round((r + m) * 255);
    const G = Math.round((g + m) * 255);
    const B = Math.round((b + m) * 255);
    return (R << 16) | (G << 8) | B;
  }

  /**
   * Get the dimensions needed for positioning additional elements (entire container)
   */
  public getLabelDimensions(): { width: number; height: number } {
    const bounds = this.getBounds();
    return { width: bounds.width, height: bounds.height };
  }

  /**
   * Get the dimensions of just the name label (excluding address)
   */
  public getNameLabelDimensions(): { width: number; height: number } {
    const bounds = this.nameLabel.getBounds();
    return { width: bounds.width, height: bounds.height };
  }
}
