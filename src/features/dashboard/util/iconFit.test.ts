import { describe, expect, it } from "vitest";
import {
  coinMustBeInline,
  iconScale,
  iconsReserve,
  iconTopY,
  labelWidthForIcons,
  MIN_ICON_SCALE,
  MIN_LABEL_WIDTH,
} from "./iconFit";

// `innerHeight` is the height of an event's stripe inside the section's margins: the whole cell
// minus 4 px (46), a half of it for two events sharing the cell (21), a third for three (12.67).

describe("iconScale", () => {
  it("is 1 in a whole cell and in the stripe of one of two events", () => {
    expect(iconScale(46)).toBe(1);
    expect(iconScale(21)).toBe(1);
  });

  it("is 1 as long as the biggest icon, the 20 px coin, still fits", () => {
    expect(iconScale(18)).toBe(1);
  });

  it("shrinks the icons to fit the stripe of one of three events", () => {
    expect(iconScale(50 / 3 - 4)).toBeCloseTo(0.733, 2);
  });

  it("never shrinks them below 40 %", () => {
    expect(MIN_ICON_SCALE).toBe(0.4);
    expect(iconScale(2)).toBe(0.4);
    expect(iconScale(0)).toBe(0.4);
  });
});

describe("iconTopY", () => {
  it("is the top of the section when the icons are not shrunk", () => {
    expect(iconTopY(18, 46)).toBe(0);
    expect(iconTopY(20, 21)).toBe(0);
  });

  it("centres a shrunk icon in the stripe", () => {
    // Stripe of 16.67 px, section 4 px below its top: an icon of 13.2 px sits 1.73 px from the
    // top of the stripe, which is -2.27 px in the section.
    const innerHeight = 50 / 3 - 4;
    expect(iconTopY(13.2, innerHeight)).toBeCloseTo(-2.27, 2);
  });

  it("keeps a shrunk icon inside the stripe", () => {
    const stripe = 50 / 3;
    for (const iconHeight of [13.2, 14.67, 11.7]) {
      const topInStripe = iconTopY(iconHeight, stripe - 4) + 4;
      expect(topInStripe).toBeGreaterThanOrEqual(0);
      expect(topInStripe + iconHeight).toBeLessThanOrEqual(stripe);
    }
  });
});

describe("iconsReserve", () => {
  it("is 20 px for each icon that follows the name on its first line", () => {
    expect(iconsReserve({ hasGoodshuffle: false, hasAlert: false, coinInline: false })).toBe(0);
    expect(iconsReserve({ hasGoodshuffle: true, hasAlert: false, coinInline: false })).toBe(20);
    expect(iconsReserve({ hasGoodshuffle: false, hasAlert: true, coinInline: false })).toBe(20);
    expect(iconsReserve({ hasGoodshuffle: true, hasAlert: true, coinInline: false })).toBe(40);
  });

  it("counts the coin only when it has to sit on that line too", () => {
    expect(iconsReserve({ hasGoodshuffle: true, hasAlert: true, coinInline: true })).toBe(60);
    expect(iconsReserve({ hasGoodshuffle: false, hasAlert: false, coinInline: true })).toBe(20);
  });
});

describe("coinMustBeInline", () => {
  it("is false in a whole cell, where the coin can go below the name or into the corner", () => {
    expect(coinMustBeInline(46)).toBe(false);
  });

  it("is true in the stripe of an event that shares its cell, where there is no room below", () => {
    expect(coinMustBeInline(21)).toBe(true);
    expect(coinMustBeInline(12.67)).toBe(true);
  });

  it("changes at 38 px: below that the corner would be on the row of the other icons", () => {
    expect(coinMustBeInline(38)).toBe(false);
    expect(coinMustBeInline(37.9)).toBe(true);
  });
});

describe("labelWidthForIcons", () => {
  it("leaves the name alone when the icons fit after it", () => {
    expect(labelWidthForIcons({ availableWidth: 92, labelWidth: 40, reserve: 20 })).toBe(92);
    expect(labelWidthForIcons({ availableWidth: 92, labelWidth: 68, reserve: 20 })).toBe(92);
  });

  it("leaves the name alone when there are no icons", () => {
    expect(labelWidthForIcons({ availableWidth: 92, labelWidth: 90, reserve: 0 })).toBe(92);
  });

  it("narrows the name to leave room for the icons when they would run past the edge", () => {
    // One alert badge after a name that fills a one-day event: 92 - 4 - 20.
    expect(labelWidthForIcons({ availableWidth: 92, labelWidth: 85, reserve: 20 })).toBe(68);
    // GoodShuffle and an alert after a two-day name: 192 - 4 - 40.
    expect(labelWidthForIcons({ availableWidth: 192, labelWidth: 185, reserve: 40 })).toBe(148);
  });

  it("does not squeeze the name below 24 px, however many icons there are", () => {
    expect(MIN_LABEL_WIDTH).toBe(24);
    expect(labelWidthForIcons({ availableWidth: 92, labelWidth: 85, reserve: 60 })).toBe(28);
    expect(labelWidthForIcons({ availableWidth: 60, labelWidth: 55, reserve: 60 })).toBe(24);
  });

  it("never gives the name more room than the event has", () => {
    expect(labelWidthForIcons({ availableWidth: 20, labelWidth: 18, reserve: 20 })).toBe(20);
  });

  it("has no limit when the name has none", () => {
    expect(
      labelWidthForIcons({ availableWidth: undefined, labelWidth: 500, reserve: 40 }),
    ).toBeUndefined();
  });

  it("keeps the badge inside the event for any width", () => {
    // The badge starts at label + 4 + (GoodShuffle 20) and is 18 px wide.
    for (const available of [92, 192, 292, 492]) {
      for (const natural of [30, 60, 90, 190, 290, 490].filter((n) => n <= available)) {
        const reserve = iconsReserve({ hasGoodshuffle: true, hasAlert: true, coinInline: false });
        const width = labelWidthForIcons({
          availableWidth: available,
          labelWidth: natural,
          reserve,
        });
        const label = Math.min(natural, width as number);
        expect(label + 4 + 20 + 18).toBeLessThanOrEqual(available);
      }
    }
  });
});
