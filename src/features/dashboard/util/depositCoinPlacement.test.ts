import { describe, it, expect } from "vitest";
import {
  ALERT_BADGE_SIZE,
  DEPOSIT_COIN_SIZE,
  ICON_STEP,
  alertBadgeX,
  iconsEndX,
  labelWidthBesideCoin,
  placeDepositCoin,
  placeDepositCoinSlot,
  stripeInnerHeight,
} from "./depositCoinPlacement";

// The label sits at y = -3, so a label of height h ends at y = h - 3. One line is about 15.
const base = { availableWidth: 292, innerHeight: 46 };

describe("iconsEndX", () => {
  it("is the label width plus the 4 px gap when there are no other icons", () => {
    expect(iconsEndX({ labelWidth: 100, hasGoodshuffle: false, alertCount: 0 })).toBe(104);
  });

  it("moves right by one step for the GoodShuffle icon and one for the alert badge", () => {
    expect(iconsEndX({ labelWidth: 100, hasGoodshuffle: true, alertCount: 0 })).toBe(
      104 + ICON_STEP,
    );
    expect(iconsEndX({ labelWidth: 100, hasGoodshuffle: false, alertCount: 3 })).toBe(
      104 + ICON_STEP,
    );
    expect(iconsEndX({ labelWidth: 100, hasGoodshuffle: true, alertCount: 3 })).toBe(
      104 + 2 * ICON_STEP,
    );
  });
});

describe("placeDepositCoin", () => {
  it("goes right after the text and the other icons, on the first line", () => {
    expect(placeDepositCoin({ ...base, nextX: 171, labelHeight: 30 })).toEqual({ x: 171, y: 0 });
  });

  it("still goes to the right when it just fits", () => {
    const nextX = base.availableWidth - DEPOSIT_COIN_SIZE;
    expect(placeDepositCoin({ ...base, nextX, labelHeight: 15 })).toEqual({ x: nextX, y: 0 });
  });

  it("drops below a one-line label when the line has no room left (a one-day event)", () => {
    const pos = placeDepositCoin({
      availableWidth: 92,
      innerHeight: 46,
      nextX: 90,
      labelHeight: 15,
    });
    expect(pos).toEqual({ x: 0, y: 14 });
    expect(pos.y + DEPOSIT_COIN_SIZE).toBeLessThanOrEqual(46);
  });

  it("has no room below a two-line label in a one-day event, so it takes the bottom right corner", () => {
    // Two lines end at y = 27; the 20 px badge would then run to y = 49, past the cell's 46.
    const pos = placeDepositCoin({
      availableWidth: 92,
      innerHeight: 46,
      nextX: 90,
      labelHeight: 30,
    });
    expect(pos).toEqual({ x: 92 - DEPOSIT_COIN_SIZE, y: 46 - DEPOSIT_COIN_SIZE });
  });

  it("keeps the coin inside the event, in the bottom right corner, when the text leaves no room at all", () => {
    const pos = placeDepositCoin({
      availableWidth: 92,
      innerHeight: 46,
      nextX: 90,
      labelHeight: 45,
    });
    expect(pos).toEqual({ x: 92 - DEPOSIT_COIN_SIZE, y: 46 - DEPOSIT_COIN_SIZE });
  });

  it("stays inside a short stripe of an overlapping event (never below its bottom edge)", () => {
    // Two events share the cell: each stripe is 25 px, 21 px inside its margins.
    const pos = placeDepositCoin({
      availableWidth: 92,
      innerHeight: 21,
      nextX: 90,
      labelHeight: 30,
    });
    expect(pos.y).toBeGreaterThanOrEqual(0);
    expect(pos.y + DEPOSIT_COIN_SIZE).toBeLessThanOrEqual(21);
  });

  it("has no width limit when the label has none", () => {
    expect(
      placeDepositCoin({ availableWidth: undefined, innerHeight: 46, nextX: 900, labelHeight: 15 }),
    ).toEqual({ x: 900, y: 0 });
  });
});

// The alert badge is 18 px wide and the GoodShuffle icon 16; both sit on the first line, at y = 0,
// from the end of the label (see PinnableSection). The coin must never land on top of them.
const GOODSHUFFLE_ICON_SIZE = 16;

type Box = { x: number; y: number; width: number; height: number };

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** The boxes `PinnableSection` draws after the label, for the icons an event has. */
function iconBoxes(labelWidth: number, hasGoodshuffle: boolean, alertCount: number): Box[] {
  const boxes: Box[] = [];
  let x = labelWidth + 4;
  if (hasGoodshuffle) {
    boxes.push({ x, y: 0, width: GOODSHUFFLE_ICON_SIZE, height: GOODSHUFFLE_ICON_SIZE });
    x += ICON_STEP;
  }
  if (alertCount > 0) boxes.push({ x, y: 0, width: ALERT_BADGE_SIZE, height: ALERT_BADGE_SIZE });
  return boxes;
}

describe("placeDepositCoin never covers the alert badge or the GoodShuffle icon", () => {
  // A one-day event: 92 px wide, 46 px high inside its margins, labels of 1 to 4 lines.
  const availableWidth = 92;
  const innerHeight = 46;
  const lineHeight = 15;

  for (const lines of [1, 2, 3, 4]) {
    for (const labelWidth of [40, 70, 88]) {
      for (const hasGoodshuffle of [false, true]) {
        for (const alertCount of [0, 1]) {
          it(`${lines} line(s), label ${labelWidth} px, goodshuffle ${hasGoodshuffle}, alerts ${alertCount}`, () => {
            const coinPos = placeDepositCoin({
              nextX: iconsEndX({ labelWidth, hasGoodshuffle, alertCount }),
              labelHeight: lines * lineHeight,
              availableWidth,
              innerHeight,
            });
            const coin: Box = {
              ...coinPos,
              width: DEPOSIT_COIN_SIZE,
              height: DEPOSIT_COIN_SIZE,
            };
            for (const icon of iconBoxes(labelWidth, hasGoodshuffle, alertCount)) {
              expect(overlaps(coin, icon)).toBe(false);
            }
          });
        }
      }
    }
  }

  it("reproduces the reported case: a 3-line name with an alert badge", () => {
    // Label 70 px wide: the alert badge sits at x = 74, the coin used to land at x = 72, y = 0.
    const coinPos = placeDepositCoin({
      nextX: iconsEndX({ labelWidth: 70, hasGoodshuffle: false, alertCount: 1 }),
      labelHeight: 45,
      availableWidth,
      innerHeight,
    });
    const coin: Box = { ...coinPos, width: DEPOSIT_COIN_SIZE, height: DEPOSIT_COIN_SIZE };
    expect(overlaps(coin, { x: 74, y: 0, width: ALERT_BADGE_SIZE, height: ALERT_BADGE_SIZE })).toBe(
      false,
    );
  });
});

describe("stripeInnerHeight", () => {
  it("is the stripe height minus the 4 px margin above the label", () => {
    expect(stripeInnerHeight(50)).toBe(46);
  });

  it("shrinks with the stripe when events share a cell", () => {
    expect(stripeInnerHeight(25)).toBe(21);
    expect(stripeInnerHeight(50 / 3)).toBeCloseTo(12.67, 2);
  });

  it("never goes below zero for a stripe thinner than the margin", () => {
    expect(stripeInnerHeight(3)).toBe(0);
  });
});

describe("placeDepositCoinSlot", () => {
  const wide = { availableWidth: 292, innerHeight: 46 };
  const oneDay = { availableWidth: 92, innerHeight: 46 };

  it("is inline when the coin fits after the text and the icons", () => {
    expect(placeDepositCoinSlot({ ...wide, nextX: 171, labelHeight: 30 })).toEqual({
      x: 171,
      y: 0,
      slot: "inline",
    });
  });

  it("is below a one-line label that has no room left on its line", () => {
    expect(placeDepositCoinSlot({ ...oneDay, nextX: 90, labelHeight: 15 })).toEqual({
      x: 0,
      y: 14,
      slot: "below",
    });
  });

  it("is the corner when the label leaves no room beside or below it", () => {
    expect(placeDepositCoinSlot({ ...oneDay, nextX: 90, labelHeight: 45 })).toEqual({
      x: 92 - DEPOSIT_COIN_SIZE,
      y: 46 - DEPOSIT_COIN_SIZE,
      slot: "corner",
    });
  });

  it("is inline when the label has no width limit", () => {
    expect(
      placeDepositCoinSlot({
        availableWidth: undefined,
        innerHeight: 46,
        nextX: 900,
        labelHeight: 15,
      }),
    ).toEqual({ x: 900, y: 0, slot: "inline" });
  });

  it("gives the same position as placeDepositCoin", () => {
    for (const labelHeight of [15, 30, 45, 60]) {
      for (const nextX of [20, 90, 200]) {
        const { x, y } = placeDepositCoinSlot({ ...oneDay, nextX, labelHeight });
        expect({ x, y }).toEqual(placeDepositCoin({ ...oneDay, nextX, labelHeight }));
      }
    }
  });
});

describe("labelWidthBesideCoin", () => {
  it("leaves room for the coin and a 2 px gap on the right of the text", () => {
    expect(labelWidthBesideCoin(92)).toBe(92 - DEPOSIT_COIN_SIZE - 2);
  });

  it("has no limit when the label has none", () => {
    expect(labelWidthBesideCoin(undefined)).toBeUndefined();
  });

  it("does not squeeze the text below 40 px", () => {
    expect(labelWidthBesideCoin(50)).toBe(40);
  });

  it("never gives the text more room than it had", () => {
    expect(labelWidthBesideCoin(30)).toBe(30);
  });
});

describe("alertBadgeX", () => {
  it("is the label width plus the 4 px gap when the event has no GoodShuffle icon", () => {
    expect(alertBadgeX({ labelWidth: 70, hasGoodshuffle: false })).toBe(74);
  });

  it("moves right by one step for the GoodShuffle icon, which comes first", () => {
    expect(alertBadgeX({ labelWidth: 70, hasGoodshuffle: true })).toBe(74 + ICON_STEP);
  });

  it("is where the other icons end when the event has an alert and nothing after it", () => {
    for (const hasGoodshuffle of [false, true]) {
      expect(iconsEndX({ labelWidth: 70, hasGoodshuffle, alertCount: 1 })).toBe(
        alertBadgeX({ labelWidth: 70, hasGoodshuffle }) + ICON_STEP,
      );
    }
  });

  it("knows the badge is 18 px, the size AlertBadge draws", () => {
    expect(ALERT_BADGE_SIZE).toBe(18);
  });
});
