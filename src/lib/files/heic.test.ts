import { beforeEach, describe, expect, it, vi } from "vitest";
import { convertedHeicLink, convertHeicLink, heicAsJpeg, heicSize, isHeicHeader } from "./heic";

const decodeHeicToJpeg = vi.hoisted(() => vi.fn());
vi.mock("./heicDecoder", () => ({ decodeHeicToJpeg }));

const header = (brand: string) => {
  const bytes = new Uint8Array(12);
  bytes.set(new TextEncoder().encode("ftyp"), 4);
  bytes.set(new TextEncoder().encode(brand), 8);
  return bytes;
};

describe("isHeicHeader", () => {
  it("recognises the HEIF/HEIC brands iOS produces", () => {
    for (const brand of ["heic", "heix", "mif1", "msf1", "hevc", "hevx"]) {
      expect(isHeicHeader(header(brand))).toBe(true);
    }
  });

  it("rejects a JPEG header", () => {
    expect(isHeicHeader(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(
      false,
    );
  });

  it("rejects an MP4 (ftyp, but not a HEIF brand)", () => {
    expect(isHeicHeader(header("isom"))).toBe(false);
  });

  it("rejects a truncated header instead of throwing", () => {
    expect(isHeicHeader(new Uint8Array([0xff, 0xd8]))).toBe(false);
  });
});

const jpeg = new Blob(["jpeg"], { type: "image/jpeg" });
const heic = () => new Blob([header("heic")]);
const fetchGives = (body: Blob, status = 200) => {
  const mock = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", mock);
  return mock;
};

beforeEach(() => {
  decodeHeicToJpeg.mockReset().mockResolvedValue(jpeg);
});

/** An ISO-BMFF box: its size, its type, its content. */
const box = (type: string, ...content: number[][]): number[] => {
  const body = content.flat();
  const size = body.length + 8;
  return [0, 0, size >> 8, size & 255, ...new TextEncoder().encode(type), ...body];
};
const u32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const ispe = (width: number, height: number) => box("ispe", u32(0), u32(width), u32(height));
const photo = (...properties: number[][]) =>
  new Blob([
    new Uint8Array([
      ...box("ftyp", [...new TextEncoder().encode("heic")], u32(0)),
      ...box("meta", u32(0), ...properties),
    ]),
  ]);

describe("heicSize", () => {
  it("is the photo's own size, not that of its tiles or thumbnail", async () => {
    expect(await heicSize(photo(ispe(512, 512), ispe(4032, 3024), ispe(320, 240)))).toEqual({
      width: 4032,
      height: 3024,
    });
  });

  it("follows a photo taken with the phone upright", async () => {
    expect(await heicSize(photo(ispe(4032, 3024), box("irot", [3])))).toEqual({
      width: 3024,
      height: 4032,
    });
    expect(await heicSize(photo(ispe(4032, 3024), box("irot", [2])))).toEqual({
      width: 4032,
      height: 3024,
    });
  });

  it("is null for another file, or one cut short", async () => {
    expect(await heicSize(new Blob(["not a photo at all"]))).toBeNull();
    expect(await heicSize(heic())).toBeNull();
    expect(await heicSize(photo())).toBeNull();
  });
});

describe("heicAsJpeg", () => {
  it("converts a HEIC and leaves anything else alone, without loading the decoder", async () => {
    expect(await heicAsJpeg(heic())).toBe(jpeg);
    decodeHeicToJpeg.mockClear();
    const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0])]);
    expect(await heicAsJpeg(png)).toBe(png);
    expect(decodeHeicToJpeg).not.toHaveBeenCalled();
  });
});

describe("convertHeicLink", () => {
  it("converts a photo once for the thumbnail and the viewer", async () => {
    const fetched = fetchGives(heic());
    const [a, b] = await Promise.all([convertHeicLink("u:1"), convertHeicLink("u:1")]);
    expect(a).toMatch(/^blob:/);
    expect(b).toBe(a);
    expect(convertedHeicLink("u:1")).toBe(a);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(decodeHeicToJpeg).toHaveBeenCalledTimes(1);
  });

  it("gives null for a broken file that is not a HEIC", async () => {
    fetchGives(new Blob(["not an image at all"]));
    expect(await convertHeicLink("u:2")).toBeNull();
    expect(convertedHeicLink("u:2")).toBeNull();
  });

  it("tries again after a failure", async () => {
    fetchGives(heic(), 500);
    await expect(convertHeicLink("u:3")).rejects.toThrow("HTTP 500");
    fetchGives(heic());
    expect(await convertHeicLink("u:3")).toMatch(/^blob:/);
  });
});
