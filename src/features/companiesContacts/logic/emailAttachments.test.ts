import { describe, expect, it } from "vitest";
import {
  attachmentCards,
  attachmentUrl,
  canPreview,
  comparePartIds,
  fileKind,
  formatFileSize,
  inlineImages,
  replaceCidImages,
  toAttachmentRows,
  type EmailAttachmentView,
  type ListedAttachment,
} from "./emailAttachments";

const listed = (over: Partial<ListedAttachment> = {}): ListedAttachment => ({
  partId: "1",
  filename: "Quote.pdf",
  mimeType: "application/pdf",
  size: 48210,
  inline: false,
  contentId: null,
  ...over,
});

const view = (over: Partial<EmailAttachmentView> = {}): EmailAttachmentView => ({
  id: "a1",
  partId: "1",
  fileName: "Quote.pdf",
  contentType: "application/pdf",
  sizeBytes: 48210,
  contentId: null,
  isInline: false,
  ...over,
});

describe("toAttachmentRows", () => {
  it("turns each listed file into a row for the email", () => {
    let n = 0;
    const rows = toAttachmentRows(
      "msg-1",
      [
        listed(),
        listed({
          partId: "2",
          filename: "logo.png",
          mimeType: "image/png",
          size: 900,
          inline: true,
          contentId: "logo",
        }),
      ],
      "2026-12-08T00:00:00Z",
      () => `id-${++n}`,
    );
    expect(rows).toEqual([
      {
        id: "id-1",
        created_at: "2026-12-08T00:00:00Z",
        email_message_uuid: "msg-1",
        part_id: "1",
        file_name: "Quote.pdf",
        content_type: "application/pdf",
        size_bytes: 48210,
        content_id: null,
        is_inline: 0,
      },
      {
        id: "id-2",
        created_at: "2026-12-08T00:00:00Z",
        email_message_uuid: "msg-1",
        part_id: "2",
        file_name: "logo.png",
        content_type: "image/png",
        size_bytes: 900,
        content_id: "logo",
        is_inline: 1,
      },
    ]);
  });

  it("leaves out a file with no partId, and a second file with the same one", () => {
    const rows = toAttachmentRows("m", [listed({ partId: null }), listed(), listed()], "t");
    expect(rows.map((r) => r.part_id)).toEqual(["1"]);
  });
});

describe("attachmentUrl", () => {
  it("names the mailbox, the email and the part", () => {
    const url = new URL(
      attachmentUrl({ mailbox: "paul@co.com", googleId: "1a2b", partId: "2.1" }),
      "http://x",
    );
    expect(url.pathname).toBe("/api/gmail/attachment");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      mailbox: "paul@co.com",
      id: "1a2b",
      part: "2.1",
    });
  });

  it("asks for a download when told to", () => {
    expect(
      attachmentUrl({ mailbox: "a@b.co", googleId: "1", partId: "1", download: true }),
    ).toContain("download=1");
  });
});

describe("formatFileSize", () => {
  it.each([
    [500, "500 B"],
    [48210, "47 KB"],
    [1_300_000, "1.2 MB"],
    [25_000_000, "24 MB"],
    [null, ""],
  ])("%s → %s", (bytes, text) => {
    expect(formatFileSize(bytes)).toBe(text);
  });
});

describe("fileKind", () => {
  it.each([
    ["image/png", "a.png", "image"],
    ["application/octet-stream", "photo.JPG", "image"],
    ["application/pdf", "a.pdf", "pdf"],
    ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "a.xlsx", "sheet"],
    ["application/msword", "a.doc", "doc"],
    ["application/zip", "a.zip", "other"],
    ["image/svg+xml", "a.svg", "other"],
  ])("%s %s → %s", (type, name, kind) => {
    expect(fileKind(type, name)).toBe(kind);
  });

  it("previews only images and PDFs", () => {
    expect(canPreview("image")).toBe(true);
    expect(canPreview("pdf")).toBe(true);
    expect(canPreview("sheet")).toBe(false);
  });
});

describe("attachmentCards and inlineImages", () => {
  const logo = view({
    id: "logo",
    partId: "2",
    fileName: "logo.png",
    contentType: "image/png",
    contentId: "logo@x",
    isInline: true,
  });
  const pdf = view();
  const strayInline = view({
    id: "s",
    partId: "3",
    fileName: "scan.png",
    contentType: "image/png",
    contentId: "scan",
    isInline: true,
  });
  const html = '<p>Hi</p><img src="cid:logo@x">';

  it("shows every file as a card except images the body shows", () => {
    expect(attachmentCards([pdf, logo, strayInline], html).map((a) => a.id)).toEqual(["a1", "s"]);
  });

  it("shows an inline image as a card when there is no HTML body to show it", () => {
    expect(attachmentCards([logo], null).map((a) => a.id)).toEqual(["logo"]);
  });

  it("fetches only the images the body refers to", () => {
    expect(inlineImages([pdf, logo, strayInline], html).map((a) => a.id)).toEqual(["logo"]);
    expect(inlineImages([logo], null)).toEqual([]);
  });
});

describe("replaceCidImages", () => {
  it("puts each fetched image in place of its cid:, whatever its case", () => {
    const out = replaceCidImages(
      "<img src=\"cid:Logo@X\"><img src='cid:other'>",
      new Map([["logo@x", "data:image/png;base64,AAA"]]),
    );
    expect(out).toBe("<img src=\"data:image/png;base64,AAA\"><img src='cid:other'>");
  });

  it("leaves the body as it is when nothing was fetched", () => {
    expect(replaceCidImages('<img src="cid:a">', new Map())).toBe('<img src="cid:a">');
  });
});

describe("comparePartIds", () => {
  it("orders parts as they sit in the email", () => {
    expect(["10", "2", "1.10", "1.2", "1"].sort(comparePartIds)).toEqual([
      "1",
      "1.2",
      "1.10",
      "2",
      "10",
    ]);
  });
});
