import { describe, expect, it } from "vitest";
import { buildConfetti, CONFETTI_COUNT, isBirthdayGreetingDay } from "./birthdayHeader.logic";

describe("isBirthdayGreetingDay", () => {
  it.each([
    ["2026-12-17T23:59:00", false],
    ["2026-12-18T00:00:00", true],
    ["2026-12-19T23:59:00", true],
    ["2026-12-20T00:00:00", false],
    ["2026-11-18T12:00:00", false],
    ["2027-12-18T12:00:00", true],
    ["2027-12-19T12:00:00", true],
  ])("%s -> %s", (iso, expected) => {
    expect(isBirthdayGreetingDay(new Date(iso))).toBe(expected);
  });
});

describe("buildConfetti", () => {
  const pieces = buildConfetti();

  it("makes the agreed number of pieces", () => {
    expect(pieces).toHaveLength(CONFETTI_COUNT);
  });

  it("keeps every piece inside the header width", () => {
    for (const p of pieces) {
      expect(p.leftPercent).toBeGreaterThanOrEqual(1);
      expect(p.leftPercent).toBeLessThanOrEqual(97);
    }
  });

  it("uses several colours", () => {
    expect(new Set(pieces.map((p) => p.color)).size).toBeGreaterThanOrEqual(5);
  });

  it("starts every fall part-way through and never runs at zero speed", () => {
    for (const p of pieces) {
      expect(p.delaySeconds).toBeLessThanOrEqual(0);
      expect(p.fallSeconds).toBeGreaterThan(0);
      expect(p.spinSeconds).toBeGreaterThan(0);
    }
  });

  it("is the same on every call", () => {
    expect(buildConfetti()).toEqual(pieces);
  });
});
