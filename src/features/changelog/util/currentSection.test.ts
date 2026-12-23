import { describe, expect, it } from "vitest";
import { currentSection } from "./currentSection";

const page = { height: 800, contentHeight: 4000 };
const starts = [100, 1000, 2000, 3300, 3500, 3700, 3850];
const at = (scrollTop: number) => currentSection(starts, { ...page, scrollTop });

describe("currentSection", () => {
  it("is the first section at the top, even before it starts", () => {
    expect(at(0)).toBe(0);
    expect(currentSection([500], { ...page, scrollTop: 0 })).toBe(0);
  });

  it("changes once a section reaches a quarter down the window", () => {
    expect(at(799)).toBe(0);
    expect(at(800)).toBe(1);
  });

  it("gives every section a turn, in order, up to the last at the very end", () => {
    const seen = Array.from({ length: 3201 }, (_, y) => at(y));
    expect([...new Set(seen)]).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(at(3200)).toBe(6);
  });

  it("is the first when everything fits in the window", () => {
    expect(currentSection([0, 200], { scrollTop: 0, height: 800, contentHeight: 700 })).toBe(0);
  });
});
