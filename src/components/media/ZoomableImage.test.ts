import { describe, expect, it } from "vitest";
import { nextZoom, zoomPoint } from "./ZoomableImage";

describe("nextZoom", () => {
  it("goes 100%, 200%, 300% and back", () => {
    expect([1, 2, 3].map(nextZoom)).toEqual([2, 3, 1]);
  });
});

describe("zoomPoint", () => {
  const box = { left: 100, top: 50, width: 400, height: 200 };

  it("is the point of the image under the pointer", () => {
    expect(zoomPoint({ x: 300, y: 150 }, box)).toEqual({ x: 50, y: 50 });
    expect(zoomPoint({ x: 200, y: 200 }, box)).toEqual({ x: 25, y: 75 });
  });

  it("stops at the image's edges, so that no more than the image is shown", () => {
    expect(zoomPoint({ x: 0, y: 900 }, box)).toEqual({ x: 0, y: 100 });
  });

  it("is the middle while the image has no size", () => {
    expect(zoomPoint({ x: 5, y: 5 }, { left: 0, top: 0, width: 0, height: 0 })).toEqual({
      x: 50,
      y: 50,
    });
  });
});
