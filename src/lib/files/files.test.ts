import { describe, expect, it } from "vitest";
import {
  fileKind,
  formatFileSize,
  formatPlayTime,
  safeStorageName,
  signedDownloadUrl,
} from "./files";

describe("fileKind", () => {
  it.each([
    ["image/png", "a.png", "image"],
    ["", "IMG_1.JPG", "image"],
    ["video/mp4", "clip", "video"],
    ["video/quicktime", "a.mov", "video"],
    [null, "a.webm", "video"],
    ["audio/mpeg", "song", "audio"],
    ["", "a.MP3", "audio"],
    ["audio/x-m4a", "memo.m4a", "audio"],
    ["application/octet-stream", "a.wav", "audio"],
    ["audio/webm", "note.webm", "audio"],
    ["application/pdf", "a.pdf", "pdf"],
    ["text/csv", "a.csv", "sheet"],
    ["text/plain", "a.txt", "doc"],
    ["image/heic", "IMG_1", "image"],
    ["", "IMG_1.HEIC", "image"],
    ["application/octet-stream", "a.heif", "image"],
    // An SVG can carry a script, so it is downloaded.
    ["image/svg+xml", "a.svg", "other"],
    ["application/zip", "a.zip", "other"],
  ])("%s %s is %s", (type, name, kind) => {
    expect(fileKind(type, name)).toBe(kind);
  });
});

describe("formatFileSize", () => {
  it.each([
    [500, "500 B"],
    [48210, "47 KB"],
    [1_300_000, "1.2 MB"],
    [null, ""],
    [undefined, ""],
  ])("%s is %s", (bytes, text) => {
    expect(formatFileSize(bytes)).toBe(text);
  });
});

describe("formatPlayTime", () => {
  it.each([
    [0, "0:00"],
    [7.9, "0:07"],
    [750, "12:30"],
    [3723, "1:02:03"],
    [NaN, "0:00"],
    [Infinity, "0:00"],
  ])("%s is %s", (seconds, text) => {
    expect(formatPlayTime(seconds)).toBe(text);
  });
});

describe("safeStorageName", () => {
  it("replaces what Storage refuses, a Mac screenshot's narrow space included", () => {
    expect(safeStorageName("Screenshot 2026-12-22 at 9.41.00\u202fAM.png")).toBe(
      "Screenshot 2026-12-22 at 9.41.00_AM.png",
    );
    expect(safeStorageName("../a/b.pdf")).toBe("__a_b.pdf");
    expect(safeStorageName("")).toBe("file");
  });
});

describe("signedDownloadUrl", () => {
  it("keeps the token and asks for the real name", () => {
    const url = new URL(signedDownloadUrl("https://x.test/o/a.png?token=abc", "été & co.png"));
    expect(url.searchParams.get("token")).toBe("abc");
    expect(url.searchParams.get("download")).toBe("été & co.png");
  });
});
