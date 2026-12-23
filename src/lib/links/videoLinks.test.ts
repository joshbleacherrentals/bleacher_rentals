import { describe, expect, it } from "vitest";
import { parseVideoLink, videoLinksOf } from "./videoLinks";

const YT = "aqzkEZ1b5XM";
const LOOM = "7decda7d37d14124b8fac9b17659b7dc";

describe("parseVideoLink", () => {
  it.each([
    `https://www.youtube.com/watch?v=${YT}&list=abc`,
    `https://youtu.be/${YT}?si=tracking`,
    `https://m.youtube.com/watch?v=${YT}`,
    `https://www.youtube.com/shorts/${YT}`,
    `https://www.youtube.com/live/${YT}`,
  ])("knows the YouTube link %s", (href) => {
    expect(parseVideoLink(href)).toMatchObject({
      site: "YouTube",
      href,
      playerUrl: `https://www.youtube-nocookie.com/embed/${YT}?autoplay=1&rel=0`,
    });
  });

  it("starts where the link says", () => {
    expect(parseVideoLink(`https://youtu.be/${YT}?t=1m30s`)?.playerUrl).toContain("&start=90");
    expect(parseVideoLink(`https://youtu.be/${YT}?t=90`)?.playerUrl).toContain("&start=90");
    expect(parseVideoLink(`https://www.loom.com/share/${LOOM}?t=15`)?.playerUrl).toContain("&t=15");
  });

  it("knows a Loom link and leaves the viewer's session out of the player", () => {
    const video = parseVideoLink(`https://www.loom.com/share/${LOOM}?sid=secret`);
    expect(video?.playerUrl).toBe(`https://www.loom.com/embed/${LOOM}?autoplay=1`);
    expect(video?.infoUrl).not.toContain("secret");
  });

  it("ignores everything else", () => {
    for (const href of [
      "https://www.youtube.com/@channel",
      "https://www.youtube.com/watch?v=short",
      `https://youtube.com.evil.test/watch?v=${YT}`,
      `https://evil.test/embed/${YT}`,
      "https://www.loom.com/looks/videos",
      "javascript:alert(1)",
      "nothing",
    ]) {
      expect(parseVideoLink(href)).toBeNull();
    }
  });
});

describe("videoLinksOf", () => {
  it("finds each video once, at most three", () => {
    expect(videoLinksOf(`https://youtu.be/${YT} and https://youtu.be/${YT}?t=5`)).toHaveLength(1);
    const five = [1, 2, 3, 4, 5].map((n) => `https://youtu.be/aqzkEZ1b5X${n}`).join(" ");
    expect(videoLinksOf(five)).toHaveLength(3);
    expect(videoLinksOf("https://example.com")).toEqual([]);
  });
});
