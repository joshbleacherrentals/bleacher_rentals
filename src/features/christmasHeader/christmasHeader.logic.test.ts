import { describe, expect, it } from "vitest";
import { buildFlakes, FLAKE_COUNT, isChristmasSeason } from "./christmasHeader.logic";

describe("isChristmasSeason", () => {
  it.each([
    ["2026-12-19T23:59:00", false],
    ["2026-12-20T00:00:00", true],
    ["2026-12-25T12:00:00", true],
    ["2026-12-31T23:59:00", true],
    ["2027-01-01T00:00:00", true],
    ["2027-01-14T23:59:00", true],
    ["2027-01-15T00:00:00", false],
    ["2026-12-01T12:00:00", false],
    ["2026-07-04T12:00:00", false],
  ])("%s -> %s", (iso, expected) => {
    expect(isChristmasSeason(new Date(iso))).toBe(expected);
  });
});

describe("buildFlakes", () => {
  const flakes = buildFlakes();

  it("makes the agreed number of flakes", () => {
    expect(flakes).toHaveLength(FLAKE_COUNT);
  });

  it("spreads flakes across the width without stacking two at one spot", () => {
    expect(new Set(flakes.map((f) => f.leftPercent)).size).toBe(FLAKE_COUNT);
    for (const f of flakes) {
      expect(f.leftPercent).toBeGreaterThanOrEqual(2);
      expect(f.leftPercent).toBeLessThanOrEqual(97);
    }
  });

  it("starts every fall part-way through (negative delay) and never runs at zero speed", () => {
    for (const f of flakes) {
      expect(f.delaySeconds).toBeLessThanOrEqual(0);
      expect(f.fallSeconds).toBeGreaterThan(0);
      expect(f.swaySeconds).toBeGreaterThan(0);
    }
  });

  it("is the same on every call", () => {
    expect(buildFlakes()).toEqual(flakes);
  });
});
