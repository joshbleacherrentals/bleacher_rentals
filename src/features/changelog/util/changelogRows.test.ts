import { describe, expect, it } from "vitest";
import { changelogRows } from "./changelogRows";

const release = (version: string) => ({ version, title: `T ${version}`, blurb: "B" });
const releases = ["1.11.0", "1.10.0", "1.9.0", "1.8.0"].map(release);

describe("changelogRows", () => {
  it("adds what is missing, oldest first, by version and not by text", () => {
    const rows = changelogRows(releases, { deployed: "1.11.0", existing: new Set(["1.8.0"]) });
    expect(rows.map((r) => r.version)).toEqual(["1.9.0", "1.10.0", "1.11.0"]);
    expect(rows[0].body_md).toBe("T 1.9.0\n\nB");
  });

  it("leaves out a release that is written but not deployed yet", () => {
    const rows = changelogRows(releases, { deployed: "1.10.0", existing: new Set(["1.8.0"]) });
    expect(rows.map((r) => r.version)).toEqual(["1.9.0", "1.10.0"]);
  });

  it("adds nothing when run again", () => {
    const existing = new Set(releases.map((r) => r.version));
    expect(changelogRows(releases, { deployed: "1.11.0", existing })).toEqual([]);
  });
});
