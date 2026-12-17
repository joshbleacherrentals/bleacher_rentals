import { describe, it, expect } from "vitest";
import { unionHitArea } from "./unionHitArea";

describe("unionHitArea", () => {
  const area = unionHitArea([
    { x: 0, y: 0, width: 100, height: 50 },
    { x: 171, y: 4, width: 20, height: 20 },
  ]);

  it("contains a point of the first box", () => {
    expect(area.contains(50, 25)).toBe(true);
  });

  it("contains a point of the second box, far from the first", () => {
    expect(area.contains(180, 10)).toBe(true);
  });

  it("does not contain the gap between the boxes", () => {
    expect(area.contains(140, 10)).toBe(false);
  });

  it("does not contain a point below the second box", () => {
    expect(area.contains(180, 40)).toBe(false);
  });

  it("includes the edges that Pixi's own Rectangle includes on the left and top, not right and bottom", () => {
    expect(area.contains(0, 0)).toBe(true);
    expect(area.contains(100, 25)).toBe(false);
    expect(area.contains(50, 50)).toBe(false);
  });
});
