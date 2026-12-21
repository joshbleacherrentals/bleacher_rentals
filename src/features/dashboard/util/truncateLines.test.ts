import { describe, it, expect } from "vitest";
import { maxLinesThatFit, truncateLinesWithEllipsis } from "./truncateLines";

// Every character is 7 px wide, so the widths in these tests are easy to follow.
const measure = (text: string) => text.length * 7;

describe("maxLinesThatFit", () => {
  it("fits three lines of 15 px in a whole cell (46 px inside the margins)", () => {
    expect(maxLinesThatFit(46, 15)).toBe(3);
  });

  it("fits one line in a stripe of an event that shares its cell with another", () => {
    expect(maxLinesThatFit(21, 15)).toBe(1);
  });

  it("always keeps one line, even in a stripe thinner than a line", () => {
    expect(maxLinesThatFit(12.7, 15)).toBe(1);
    expect(maxLinesThatFit(0, 15)).toBe(1);
  });

  it("counts more lines when there is more room", () => {
    expect(maxLinesThatFit(76, 15)).toBe(5);
  });
});

describe("truncateLinesWithEllipsis", () => {
  it("leaves the lines alone when they all fit", () => {
    const lines = ["TEST -", "Wimberley -", "New Year's"];
    expect(truncateLinesWithEllipsis({ lines, maxLines: 3, maxWidth: 100, measure })).toEqual(
      lines,
    );
  });

  it("cuts the lines that do not fit and ends the last visible one with three dots", () => {
    const lines = ["TEST -", "Wimberley -", "New", "Eve Event"];
    expect(truncateLinesWithEllipsis({ lines, maxLines: 3, maxWidth: 100, measure })).toEqual([
      "TEST -",
      "Wimberley -",
      "New...",
    ]);
  });

  it("shortens the last visible line when the dots would not fit after it", () => {
    // 70 px wide: "New Year's" is 70 px, and the dots need 21 px more, so 7 letters are left.
    const lines = ["TEST -", "Wimberley -", "New Year's", "Eve Event"];
    expect(truncateLinesWithEllipsis({ lines, maxLines: 3, maxWidth: 70, measure })).toEqual([
      "TEST -",
      "Wimberley -",
      "New Yea...",
    ]);
  });

  it("keeps the dots inside the width, never wider than the label may be", () => {
    const lines = ["a", "bbbbbbbbbb", "c", "d"];
    const result = truncateLinesWithEllipsis({ lines, maxLines: 2, maxWidth: 49, measure });
    expect(measure(result[1])).toBeLessThanOrEqual(49);
    expect(result[1].endsWith("...")).toBe(true);
  });

  it("takes the space off the end of the last line before the dots", () => {
    expect(
      truncateLinesWithEllipsis({
        lines: ["abc", "de f ", "x"],
        maxLines: 2,
        maxWidth: 200,
        measure,
      }),
    ).toEqual(["abc", "de f..."]);
  });

  it("adds the dots without shortening when there is no width limit", () => {
    expect(
      truncateLinesWithEllipsis({
        lines: ["one", "two", "three"],
        maxLines: 2,
        maxWidth: undefined,
        measure,
      }),
    ).toEqual(["one", "two..."]);
  });

  it("leaves just the dots when not even one letter fits beside them", () => {
    expect(
      truncateLinesWithEllipsis({ lines: ["WWWWWWWWWW", "b"], maxLines: 1, maxWidth: 20, measure }),
    ).toEqual(["..."]);
  });

  it("keeps at least one line", () => {
    expect(
      truncateLinesWithEllipsis({ lines: ["one", "two"], maxLines: 0, maxWidth: 100, measure }),
    ).toEqual(["one..."]);
  });

  it("does not change the lines it was given", () => {
    const lines = ["one", "two", "three"];
    truncateLinesWithEllipsis({ lines, maxLines: 1, maxWidth: 100, measure });
    expect(lines).toEqual(["one", "two", "three"]);
  });
});
