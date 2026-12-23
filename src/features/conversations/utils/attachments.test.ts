import { describe, expect, it } from "vitest";
import {
  acceptAttachments,
  attachmentPath,
  fitImage,
  MAX_ATTACHMENT_BYTES,
  messageSummary,
  messageTextForEmail,
  pastedFiles,
} from "./attachments";

const file = (name: string, size = 10) => ({ name, size });
const photo = { fileName: "a.png", contentType: "image/png" };
const pdf = { fileName: "quote.pdf", contentType: "application/pdf" };

describe("acceptAttachments", () => {
  it("refuses empty and oversized files, and takes a file of exactly the limit", () => {
    const { accepted, refused } = acceptAttachments(
      [
        file("ok.mp4", MAX_ATTACHMENT_BYTES),
        file("big.mp4", MAX_ATTACHMENT_BYTES + 1),
        file("e", 0),
      ],
      0,
    );
    expect(accepted.map((f) => f.name)).toEqual(["ok.mp4"]);
    expect(refused).toEqual(["big.mp4 is over the 50 MB limit.", "e is empty."]);
  });

  it("stops at 10 files, counting those already there, and says so once", () => {
    const { accepted, refused } = acceptAttachments([file("a"), file("b"), file("c")], 9);
    expect(accepted.map((f) => f.name)).toEqual(["a"]);
    expect(refused).toEqual(["A message can have at most 10 files."]);
  });
});

describe("attachmentPath", () => {
  it("starts with the user's folder and has a safe name", () => {
    expect(attachmentPath("u", "m", "a", "Plan #1.pdf")).toBe("u/m/a/Plan _1.pdf");
  });
});

describe("pastedFiles", () => {
  const png = { name: "image.png" } as File;
  const clipboard = (files: File[], data: Record<string, string> = {}) => ({
    files,
    getData: (type: string) => data[type] ?? "",
  });

  it("takes a screenshot copied from Preview", () => {
    expect(pastedFiles(clipboard([png]))).toEqual([png]);
  });
  it("takes a file copied in Finder, which also gives its name as text", () => {
    expect(pastedFiles(clipboard([png], { "text/plain": "image.png" }))).toEqual([png]);
  });
  it("takes an image copied in a browser, which also gives an img tag", () => {
    expect(pastedFiles(clipboard([png], { "text/html": "<img src=x>" }))).toEqual([png]);
  });
  it("leaves Excel cells to be pasted as text", () => {
    const cells = { "text/plain": "1\t2", "text/html": "<table></table>" };
    expect(pastedFiles(clipboard([png], cells))).toEqual([]);
  });
  it("adds nothing for plain text", () => {
    expect(pastedFiles(clipboard([], { "text/plain": "hi" }))).toEqual([]);
  });
});

describe("messageSummary", () => {
  it.each([
    ["hello", [photo], "hello"],
    ["", [photo], "Photo"],
    ["", [{ fileName: "a.mov", contentType: "video/quicktime" }], "Video"],
    ["", [pdf], "quote.pdf"],
    ["", [photo, photo], "2 photos"],
    ["", [photo, pdf], "2 files"],
    ["", [], ""],
  ])("%j with %j is %j", (body, files, text) => {
    expect(messageSummary(body, files, null)).toBe(text);
  });

  it("calls a GIF a GIF, unless it has words", () => {
    const gif = { url: "u", slug: "s", title: "Hi", width: 1, height: 1 };
    expect(messageSummary("", [], gif)).toBe("GIF");
    expect(messageSummary("look", [], gif)).toBe("look");
  });
});

describe("messageTextForEmail", () => {
  it("lists the names, with or without text", () => {
    expect(messageTextForEmail(" see this ", [])).toBe("see this");
    expect(messageTextForEmail("see this", [photo, pdf])).toBe(
      "see this (Files: a.png, quote.pdf)",
    );
    expect(messageTextForEmail("", [pdf])).toBe("File: quote.pdf");
  });
});

describe("fitImage", () => {
  it("shrinks to fit, never enlarges, and is square while the size is unknown", () => {
    const max = { width: 280, height: 240 };
    expect(fitImage(2800, 1400, max)).toEqual({ width: 280, height: 140 });
    expect(fitImage(100, 50, max)).toEqual({ width: 100, height: 50 });
    expect(fitImage(null, null, max)).toEqual({ width: 240, height: 240 });
  });
});
