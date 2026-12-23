import { describe, expect, it } from "vitest";
import {
  hasNewerRelease,
  newestAnnouncement,
  shouldOfferRefresh,
  shouldOpenWindow,
} from "./announcement";

const releases = [
  { version: "1.12.0", title: "Next", announce: true },
  { version: "1.11.0", title: "Small fixes" },
  { version: "1.10.0", title: "Big", announce: true },
  { version: "1.9.0", title: "Older big", announce: true },
];
const big = { version: "1.10.0", title: "Big" };
const reader = {
  tabVersion: "1.11.0",
  seen: null as string | null,
  joinedAt: "2026-01-01 00:00:00+00",
  releasedAt: "2026-12-01 00:00:00+00",
};

describe("newestAnnouncement", () => {
  it("is the newest announced release that is out", () => {
    expect(newestAnnouncement(releases, "1.11.0")).toEqual(big);
    expect(newestAnnouncement(releases, "1.12.0")?.version).toBe("1.12.0");
    expect(newestAnnouncement(releases, "1.8.0")).toBeNull();
  });
});

describe("shouldOpenWindow", () => {
  it("opens for someone who has not seen it, even some releases later", () => {
    expect(shouldOpenWindow(big, reader)).toBe(true);
    expect(shouldOpenWindow(big, { ...reader, seen: "1.9.0" })).toBe(true);
  });

  it("does not open again, nor for an older one", () => {
    expect(shouldOpenWindow(big, { ...reader, seen: "1.10.0" })).toBe(false);
    expect(shouldOpenWindow(big, { ...reader, seen: "1.12.0" })).toBe(false);
    expect(shouldOpenWindow(null, reader)).toBe(false);
  });

  it("does not open in a tab that still runs older code", () => {
    expect(shouldOpenWindow(big, { ...reader, tabVersion: "1.9.0" })).toBe(false);
  });

  it("does not open for someone who joined after the release", () => {
    expect(shouldOpenWindow(big, { ...reader, joinedAt: "2026-12-02 00:00:00+00" })).toBe(false);
    expect(shouldOpenWindow(big, { ...reader, releasedAt: null })).toBe(true);
  });
});

describe("shouldOfferRefresh", () => {
  it("only when a refresh brings an announced release this person has not seen", () => {
    expect(shouldOfferRefresh(big, { tabVersion: "1.9.0", seen: null })).toBe(true);
    expect(shouldOfferRefresh(big, { tabVersion: "1.9.0", seen: "1.10.0" })).toBe(false);
    expect(shouldOfferRefresh(big, { tabVersion: "1.10.0", seen: null })).toBe(false);
    expect(shouldOfferRefresh(null, { tabVersion: "1.9.0", seen: null })).toBe(false);
  });
});

describe("hasNewerRelease", () => {
  it("compares versions as numbers, and skips what is not a version", () => {
    expect(hasNewerRelease([{ version: "1.10.0" }], "1.9.0")).toBe(true);
    expect(hasNewerRelease([{ version: "1.9.0" }, { version: null }], "1.10.0")).toBe(false);
    expect(hasNewerRelease([{ version: "next" }], "1.10.0")).toBe(false);
  });
});
