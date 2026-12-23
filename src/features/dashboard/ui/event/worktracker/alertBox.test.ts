import { describe, it, expect } from "vitest";
import { ALERT_BADGE_SIZE } from "../../../util/depositCoinPlacement";
import { trackerAlertBox } from "./alertBox";

describe("trackerAlertBox", () => {
  it("is the alert badge in the top right corner of a full-cell tracker (101 px wide)", () => {
    expect(trackerAlertBox("full")).toEqual({
      x: 101 - ALERT_BADGE_SIZE,
      y: 1,
      width: ALERT_BADGE_SIZE,
      height: ALERT_BADGE_SIZE,
    });
  });

  it("is the alert badge in the top right corner of a half-cell tracker (52 px wide)", () => {
    expect(trackerAlertBox("half")).toEqual({
      x: 52 - ALERT_BADGE_SIZE,
      y: 1,
      width: ALERT_BADGE_SIZE,
      height: ALERT_BADGE_SIZE,
    });
  });

  it("is the red dot in the top right corner of a small thumbnail (25 px square)", () => {
    // The dot is a circle of radius 4 around (size - 5, 5).
    expect(trackerAlertBox("small")).toEqual({ x: 25 - 9, y: 1, width: 8, height: 8 });
  });

  it("stays inside its tile", () => {
    const tiles = { full: 101, half: 52, small: 25 } as const;
    for (const kind of ["full", "half", "small"] as const) {
      const box = trackerAlertBox(kind);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(tiles[kind]);
    }
  });
});
