import { ALERT_BADGE_SIZE } from "../../../util/depositCoinPlacement";
import type { Box } from "../../../util/unionHitArea";

/** The three tiles a work tracker is drawn as. */
export type TrackerTile = "full" | "half" | "small";

/** Size of the red dot a small thumbnail shows instead of the badge. */
const SMALL_DOT_SIZE = 8;

/**
 * Where a work tracker tile shows its alert, in the tile's own pixels. The tile draws the badge
 * there, and hovering this box shows the alerts of the tracker.
 *
 * Full and half tiles hold the badge in their top right corner; the textures are 101 and 52 px
 * wide (the cell and half of it, plus the 1 and 2 px that bleed over the borders). A small
 * thumbnail is 25 px square and holds a dot, a circle of radius 4 around (size - 5, 5).
 */
export function trackerAlertBox(tile: TrackerTile): Box {
  switch (tile) {
    case "full":
      return { x: 101 - ALERT_BADGE_SIZE, y: 1, width: ALERT_BADGE_SIZE, height: ALERT_BADGE_SIZE };
    case "half":
      return { x: 52 - ALERT_BADGE_SIZE, y: 1, width: ALERT_BADGE_SIZE, height: ALERT_BADGE_SIZE };
    case "small":
      return { x: 25 - 9, y: 1, width: SMALL_DOT_SIZE, height: SMALL_DOT_SIZE };
  }
}
