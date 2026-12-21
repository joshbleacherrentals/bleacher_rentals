import { describe, expect, it } from "vitest";
import { tooltipPlacement } from "./tooltipPlacement";

const viewport = { viewportWidth: 1400, viewportHeight: 800 };

describe("tooltipPlacement", () => {
  it("puts the tooltip right of the pointer and below it, 12 px away", () => {
    expect(tooltipPlacement({ x: 100, y: 200, ...viewport })).toEqual({ left: 112, top: 212 });
  });

  it("flips to the left of the pointer when it is within 300 px of the right edge", () => {
    expect(tooltipPlacement({ x: 1150, y: 200, ...viewport })).toEqual({ right: 262, top: 212 });
    expect(tooltipPlacement({ x: 1100, y: 200, ...viewport })).toEqual({ left: 1112, top: 212 });
  });

  it("stays below the pointer unless it would not fit: a short tooltip has 48 px of room", () => {
    expect(tooltipPlacement({ x: 100, y: 752, ...viewport })).toEqual({ left: 112, top: 764 });
    expect(tooltipPlacement({ x: 100, y: 753, ...viewport })).toEqual({ left: 112, bottom: 59 });
  });

  it("flips above the pointer when a tall tooltip does not fit below it", () => {
    const tall = { bottomRoom: 300 };
    expect(tooltipPlacement({ x: 100, y: 500, ...viewport, ...tall })).toEqual({
      left: 112,
      top: 512,
    });
    expect(tooltipPlacement({ x: 100, y: 501, ...viewport, ...tall })).toEqual({
      left: 112,
      bottom: 311,
    });
  });

  it("flips on both sides in the bottom right corner", () => {
    expect(tooltipPlacement({ x: 1300, y: 780, ...viewport })).toEqual({ right: 112, bottom: 32 });
  });
});
