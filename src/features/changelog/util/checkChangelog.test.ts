import { describe, expect, it } from "vitest";
import type { Release } from "../releases/types";
import { type CheckInput, checkChangelog, releasePath } from "./checkChangelog";

const release: Release = {
  version: "1.1.0",
  title: "Something useful",
  blurb: "Something genuinely useful shipped in this release.",
  changes: [{ slug: "a", title: "A", area: "general", summary: "S", details: "D" }],
};

const valid: CheckInput = {
  headVersion: "1.1.0",
  baseVersion: "1.0.0",
  release,
  addedFiles: [releasePath("1.1.0"), "src/foo.ts"],
};

const reason = (change: Partial<CheckInput>) => {
  const result = checkChangelog({ ...valid, ...change });
  return result.ok ? null : result.reason;
};

describe("checkChangelog", () => {
  it("passes when the version is bumped and its release page is added", () => {
    expect(checkChangelog(valid)).toEqual({ ok: true });
  });

  it("fails when the version was not bumped", () => {
    expect(reason({ headVersion: "1.0.0" })).toContain("still 1.0.0");
  });

  it("fails when the version is not semver", () => {
    expect(reason({ headVersion: "1.1" })).toContain("major.minor.patch");
  });

  it("fails when the release is missing or not listed, and says where it goes", () => {
    expect(reason({ release: null })).toContain(releasePath("1.1.0"));
    expect(reason({ release: null })).toContain("releases/index.ts");
  });

  it("explains the new place to someone who still adds a markdown file", () => {
    expect(reason({ release: null, addedFiles: ["versions/1.1.0.md"] })).toContain("old format");
  });

  it("fails on a placeholder", () => {
    expect(reason({ release: { ...release, title: " " } })).toContain("title");
    expect(reason({ release: { ...release, blurb: "TODO" } })).toContain("blurb");
    expect(reason({ release: { ...release, changes: [] } })).toContain("no changes");
  });

  it("fails when the day is typed by hand", () => {
    expect(reason({ release: { ...release, releasedOn: "2026-12-22" } })).toContain("releasedOn");
  });

  it("fails when the page was already there before this pull request", () => {
    expect(reason({ addedFiles: ["src/foo.ts"] })).toContain("not added by this pull request");
  });
});
