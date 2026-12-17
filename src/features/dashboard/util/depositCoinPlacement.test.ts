import { describe, it, expect } from "vitest";
import { DEPOSIT_COIN_SIZE, ICON_STEP, iconsEndX, placeDepositCoin } from "./depositCoinPlacement";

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

  it("has no room below a two-line label in a one-day event, so it takes the corner", () => {
    // Two lines end at y = 27; the 20 px badge would then run to y = 49, past the cell's 46.
    const pos = placeDepositCoin({
      availableWidth: 92,
      innerHeight: 46,
      nextX: 90,
      labelHeight: 30,
    });
    expect(pos).toEqual({ x: 92 - DEPOSIT_COIN_SIZE, y: 0 });
  });

  it("keeps the coin inside the event, in the top right corner, when the text leaves no room at all", () => {
    const pos = placeDepositCoin({
      availableWidth: 92,
      innerHeight: 46,
      nextX: 90,
      labelHeight: 45,
    });
    expect(pos).toEqual({ x: 92 - DEPOSIT_COIN_SIZE, y: 0 });
  });

  it("has no width limit when the label has none", () => {
    expect(
      placeDepositCoin({ availableWidth: undefined, innerHeight: 46, nextX: 900, labelHeight: 15 }),
    ).toEqual({ x: 900, y: 0 });
  });
});
