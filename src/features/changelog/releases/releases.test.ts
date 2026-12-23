import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compareVersions, isValidVersion } from "../util/compareVersions";
import { RELEASES } from "./index";
import {
  areasOf,
  filterReleases,
  formatReleaseDay,
  groupByMonth,
  releaseDay,
  toListedRelease,
  withReleaseDates,
} from "./releaseList";
import type { Release } from "./types";

const change = (slug: string, area: "quotes" | "messages", title: string) => ({
  slug,
  area,
  title,
  summary: "",
  details: "",
});
const releases = (
  [
    { version: "3.0.0", title: "Coming", blurb: "", changes: [change("x", "quotes", "X")] },
    {
      version: "2.0.0",
      releasedOn: "2026-12-01",
      title: "Fun",
      blurb: "For chats.",
      changes: [change("gif", "messages", "Send a GIF")],
    },
    {
      version: "1.0.0",
      releasedOn: "2026-11-30",
      title: "Start",
      blurb: "",
      changes: [change("chat", "messages", "Team chat"), change("pdf", "quotes", "Invoice PDF")],
    },
  ] satisfies Release[]
).map(toListedRelease);

const found = (filter: Parameters<typeof filterReleases>[1]) =>
  filterReleases(releases, filter).map((r) => [r.version, r.changes.map((c) => c.slug)]);

describe("filterReleases", () => {
  it("shows everything, in order, without a filter", () => {
    expect(found({ area: null, search: " " })).toEqual([
      ["3.0.0", ["x"]],
      ["2.0.0", ["gif"]],
      ["1.0.0", ["chat", "pdf"]],
    ]);
  });

  it("keeps the changes of one area, and drops a release that has none", () => {
    expect(found({ area: "messages", search: "" })).toEqual([
      ["2.0.0", ["gif"]],
      ["1.0.0", ["chat"]],
    ]);
  });

  it("needs every word, in any order and case, and finds the area's name", () => {
    expect(found({ area: null, search: "pdf INVOICE" })).toEqual([["1.0.0", ["pdf"]]]);
    expect(found({ area: "messages", search: "invoice" })).toEqual([]);
    expect(found({ area: null, search: "bookings pdf" })).toEqual([["1.0.0", ["pdf"]]]);
  });

  it("finds a release by its own title, blurb or version, inside the chosen area", () => {
    expect(found({ area: null, search: "2.0.0" })).toEqual([["2.0.0", []]]);
    expect(found({ area: null, search: "fun chats" })).toEqual([["2.0.0", []]]);
    expect(found({ area: "quotes", search: "fun" })).toEqual([]);
  });
});

describe("the list", () => {
  it("groups by month, with what is not released yet first", () => {
    expect(groupByMonth(releases).map((g) => [g.month, g.releases.length])).toEqual([
      ["Coming up", 1],
      ["December 2026", 1],
      ["November 2026", 1],
    ]);
  });

  it("writes the day as it is in the file, in any time zone", () => {
    expect(formatReleaseDay("2026-12-01")).toBe("Dec 1, 2026");
    expect(formatReleaseDay(undefined)).toBe("Not released yet");
  });

  it("takes the day from the file, then from the deploy's record, in Toronto", () => {
    expect(releaseDay("2026-12-23 02:00:00+00")).toBe("2026-12-22");
    expect(releaseDay("2026-12-23T18:00:00.000Z")).toBe("2026-12-23");
    expect(releaseDay(null)).toBeNull();
    const dates = new Map([
      ["3.0.0", "2026-12-22"],
      ["2.0.0", "2027-01-01"],
    ]);
    const days = withReleaseDates(releases, { dates, isLoading: false }).map((r) => r.releasedOn);
    expect(days).toEqual(["2026-12-22", "2026-12-01", "2026-11-30"]);
  });

  it("does not call a release unreleased while the days are loading", () => {
    const shown = (isLoading: boolean) =>
      withReleaseDates(releases, { dates: new Map(), isLoading }).map((r) => r.version);
    expect(shown(true)).toEqual(["2.0.0", "1.0.0"]);
    expect(shown(false)).toEqual(["3.0.0", "2.0.0", "1.0.0"]);
  });

  it("lists each area once, in the fixed order", () => {
    expect(areasOf(releases[2].changes)).toEqual(["quotes", "messages"]);
  });
});

describe("the releases", () => {
  it("are newest first, each version once", () => {
    const versions = RELEASES.map((r) => r.version);
    expect(versions).toEqual([...new Set(versions)].sort((a, b) => compareVersions(b, a)));
  });

  it("lists every release that has a folder", () => {
    const folders = readdirSync(__dirname, { withFileTypes: true }).filter((f) => f.isDirectory());
    expect(folders.map((f) => f.name).sort()).toEqual(RELEASES.map((r) => r.version).sort());
  });

  it.each(RELEASES)("$version has a valid version, day and links", (release) => {
    expect(isValidVersion(release.version)).toBe(true);
    if (release.releasedOn) expect(release.releasedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const slugs = release.changes.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9-]+$/);
  });

  // An old release must keep showing the app as it was, so its examples are copies.
  it("has examples that do not use the app's live components", () => {
    const allowed =
      /^(\.\/|react$|next\/image$|lucide-react$|@\/lib\/utils$|@\/features\/changelog\/(components\/DemoFrame|hooks\/useDemoLoop)$)/;
    const files = readdirSync(__dirname, { recursive: true, encoding: "utf8" }).filter((f) =>
      /demos\/.*\.tsx?$/.test(f),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = readFileSync(join(__dirname, file), "utf8");
      for (const [, from] of source.matchAll(/from\s+"([^"]+)"/g)) {
        expect(from, `${file} imports ${from}`).toMatch(allowed);
      }
    }
  });
});
