import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGifs, isKlipyUrl, parseGifPage, reportGifShared } from "./gifs";

const link = (name: string) => `https://static.klipy.com/ii/x/${name}`;
const file = (name: string, width = 498, height = 280) => ({ url: link(name), width, height });
const item = {
  slug: "hello-1",
  title: "Hello",
  file: {
    hd: { gif: file("hd.gif"), webp: file("hd.webp") },
    sm: { webp: file("sm.webp", 220, 124) },
  },
};

afterEach(() => vi.unstubAllGlobals());
const stubFetch = (response: Response) => {
  const mock = vi.fn(async (..._: unknown[]) => response);
  vi.stubGlobal("fetch", mock);
  return mock;
};

describe("parseGifPage", () => {
  it("sends the large WebP and shows the small one, with links exactly as given", () => {
    expect(parseGifPage({ data: { data: [item], has_next: true } }, 2)).toEqual({
      page: 2,
      hasNext: true,
      gifs: [
        {
          slug: "hello-1",
          title: "Hello",
          url: link("hd.webp"),
          width: 498,
          height: 280,
          previewUrl: link("sm.webp"),
        },
      ],
    });
  });

  it("falls back to a GIF file, and leaves out what cannot be sent", () => {
    const onlyGif = { slug: "b", title: " ", file: { md: { gif: file("md.gif") } } };
    const elsewhere = { slug: "c", file: { hd: { webp: { url: "https://example.com/a.webp" } } } };
    const { gifs } = parseGifPage({ data: { data: [onlyGif, elsewhere, { slug: "ad" }] } }, 1);
    expect(gifs).toMatchObject([{ slug: "b", title: "GIF", url: link("md.gif") }]);
  });

  it("is an empty last page for an answer without data", () => {
    expect(parseGifPage({}, 1)).toEqual({ gifs: [], page: 1, hasNext: false });
  });
});

describe("isKlipyUrl", () => {
  it("accepts KLIPY's own hosts over https only", () => {
    expect(isKlipyUrl("https://klipy.com/a")).toBe(true);
    expect(isKlipyUrl("https://static2.klipy.com/a")).toBe(true);
    for (const url of ["http://klipy.com/a", "https://evilklipy.com/a", "https://klipy.com.x.io/"])
      expect(isKlipyUrl(url)).toBe(false);
  });
});

describe("fetchGifs", () => {
  it("asks for trending with no words, and searches with some, at the strictest filter", async () => {
    const mock = stubFetch(new Response("{}"));
    await fetchGifs("key", "", 1);
    mock.mockResolvedValue(new Response("{}"));
    await fetchGifs("key", "well done & hi", 3);

    const [trending, search] = mock.mock.calls.map(([url]) => new URL(String(url)));
    expect(trending.pathname).toBe("/api/v1/key/gifs/trending");
    expect(trending.searchParams.has("q")).toBe(false);
    expect(search.pathname).toBe("/api/v1/key/gifs/search");
    expect(Object.fromEntries(search.searchParams)).toMatchObject({
      q: "well done & hi",
      page: "3",
      content_filter: "high",
    });
  });

  it("says when the hourly limit is reached, and does not ask to be retried", async () => {
    stubFetch(new Response("", { status: 429 }));
    await expect(fetchGifs("key", "", 1)).rejects.toMatchObject({
      final: true,
      message: expect.stringContaining("Too many"),
    });
    stubFetch(new Response("", { status: 503 }));
    await expect(fetchGifs("key", "", 1)).rejects.toMatchObject({ final: false });
  });
});

describe("reportGifShared", () => {
  it("sends the words searched and nothing about the person", () => {
    const mock = stubFetch(new Response("{}"));
    reportGifShared("key", "hello-1", "hi");
    const [url, init] = mock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.klipy.com/api/v1/key/gifs/share/hello-1");
    expect(JSON.parse(String(init.body))).toEqual({ q: "hi" });
  });
});
