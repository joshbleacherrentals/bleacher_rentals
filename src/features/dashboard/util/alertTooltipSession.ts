import { useTooltipStore } from "../state/useTooltipStore";
import { buildAlertTooltip, type AlertDetailRow, type AlertTarget } from "./alertTooltip";

/**
 * The alert tooltip of the one badge under the pointer.
 *
 * The alerts are read from the local database when the pointer enters the badge, not kept in
 * memory for every event of the grid, so the tooltip appears a moment after the pointer arrives.
 * That moment is where it can go wrong, and this class handles it: a pointer that has already
 * left, or has moved on to another badge, must not get the tooltip of the badge it left.
 *
 * Only a tooltip of kind "alerts" is hidden or moved: the tooltip of another icon (the deposit
 * coin) and the address under the cursor are not this class's to touch.
 */
export class AlertTooltipSession {
  private generation = 0;
  private x = 0;
  private y = 0;

  constructor(private readonly load: (target: AlertTarget) => Promise<readonly AlertDetailRow[]>) {}

  /** The pointer came onto a badge: read its alerts and show them where the pointer is by then. */
  enter(target: AlertTarget, x: number, y: number) {
    const generation = ++this.generation;
    this.x = x;
    this.y = y;

    this.load(target).then(
      (rows) => {
        if (generation !== this.generation) return;
        const tooltip = buildAlertTooltip(rows);
        if (!tooltip) return;
        useTooltipStore.getState().show({ kind: "alerts", ...tooltip }, this.x, this.y);
      },
      () => {
        // The alerts could not be read: no tooltip is better than a wrong one.
      },
    );
  }

  /** The pointer moved over the badge: the tooltip follows it. */
  move(x: number, y: number) {
    this.x = x;
    this.y = y;
    const { content, show } = useTooltipStore.getState();
    if (content?.kind === "alerts") show(content, x, y);
  }

  /** The pointer left the badge, or the badge went away under it. */
  leave() {
    this.generation++;
    const { content, hide } = useTooltipStore.getState();
    if (content?.kind === "alerts") hide();
  }
}
