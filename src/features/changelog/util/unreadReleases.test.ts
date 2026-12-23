import { describe, expect, it } from "vitest";
import {
  NOTHING_OPENED,
  releasedSince,
  unreadReleases,
  withOpened,
  withSeen,
} from "./unreadReleases";

const rows = [
  { version: "1.9.0", released_at: "2026-12-01 12:00:00+00" },
  { version: "1.10.0", released_at: "2026-12-10 12:00:00+00" },
  { version: "1.11.0", released_at: "2026-12-10 12:00:00+00" },
  { version: null, released_at: "2026-12-20 12:00:00+00" },
  { version: "1.12.0", released_at: null },
];

describe("releasedSince", () => {
  it("gives the releases after the last look, whatever shape the dates have", () => {
    expect(releasedSince(rows, "2026-12-01T12:00:00.000Z")).toEqual(["1.10.0", "1.11.0"]);
    expect(releasedSince(rows, "2026-12-10T12:00:00.000Z")).toEqual([]);
  });

  it("gives only the newest to someone who never looked", () => {
    expect(releasedSince(rows, null)).toEqual(["1.11.0"]);
    expect(releasedSince([], null)).toEqual([]);
  });
});

describe("unread releases", () => {
  it("stay unread after looking at the list, until each is opened", () => {
    let state = withSeen(NOTHING_OPENED, ["1.10.0", "1.11.0"]);
    // The next visit: nothing is newer than the last look.
    expect(unreadReleases(state, [])).toEqual(["1.10.0", "1.11.0"]);
    state = withOpened(state, ["1.11.0"]);
    expect(unreadReleases(state, [])).toEqual(["1.10.0"]);
    expect(unreadReleases(state, ["1.12.0"])).toEqual(["1.10.0", "1.12.0"]);
  });

  it("leaves out one opened from a link before the list was looked at", () => {
    const state = withOpened(NOTHING_OPENED, ["1.11.0"]);
    expect(unreadReleases(state, ["1.10.0", "1.11.0"])).toEqual(["1.10.0"]);
    expect(withSeen(state, ["1.10.0", "1.11.0"]).pending).toEqual(["1.10.0"]);
  });
});
