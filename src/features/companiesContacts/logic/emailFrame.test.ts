import { describe, expect, it } from "vitest";
import {
  buildEmailFrameDocument,
  cidKey,
  EMAIL_FRAME_HEIGHT_MESSAGE,
  EMAIL_FRAME_IMAGES_MESSAGE,
  EMAIL_FRAME_READY_MESSAGE,
  EMAIL_FRAME_SANDBOX,
  markCidImages,
} from "./emailFrame";

describe("buildEmailFrameDocument", () => {
  const doc = buildEmailFrameDocument("<p>Hello</p>", "abc123");

  it("wraps the email's HTML in a document whose policy lets only images in, over https", () => {
    expect(doc).toContain("<p>Hello</p>");
    expect(doc).toContain('http-equiv="Content-Security-Policy"');
    expect(doc).toContain("default-src 'none'");
    expect(doc).toMatch(/img-src data: https:;/);
    expect(doc).not.toMatch(/img-src[^;]*http:/);
    expect(doc).not.toMatch(/(style|font|connect|frame)-src[^;]*https:/);
  });

  it("sends no referrer when an image loads", () => {
    expect(doc).toContain('<meta name="referrer" content="no-referrer">');
  });

  it("opens links in a new tab", () => {
    expect(doc).toContain('<base target="_blank">');
  });

  it("puts the policy before the email's own markup", () => {
    expect(doc.indexOf("Content-Security-Policy")).toBeLessThan(doc.indexOf("<p>Hello</p>"));
  });

  it("runs only a script that carries its nonce, and that script is the one that reports the height", () => {
    expect(doc).toContain("script-src 'nonce-abc123'");
    expect(doc).not.toContain("unsafe-eval");
    expect(doc.match(/<script/g)).toHaveLength(1);
    expect(doc).toContain(`<script nonce="abc123">`);
    expect(doc).toContain(EMAIL_FRAME_HEIGHT_MESSAGE);
  });

  it("puts the height script ahead of the email, so a broken email cannot swallow it", () => {
    const hostile = buildEmailFrameDocument("<!-- never closed <p>x</p>", "n");

    expect(hostile.indexOf("<script")).toBeLessThan(hostile.indexOf("never closed"));
  });

  it("makes a different nonce each time unless given one", () => {
    const nonce = (html: string) => html.match(/script-src 'nonce-([^']+)'/)![1];

    expect(nonce(buildEmailFrameDocument("x"))).not.toBe(nonce(buildEmailFrameDocument("x")));
  });

  it("folds a quoted reply behind a button that needs no script", () => {
    const out = buildEmailFrameDocument(
      '<p>New</p><blockquote class="gmail_quote">Old</blockquote>',
    );

    expect(out).toContain('<details class="br-quote">');
    expect(out).toContain("details.br-quote>summary");
  });

  it("drops a meta refresh, which would send the frame to a remote page", () => {
    const out = buildEmailFrameDocument(
      '<meta http-equiv="refresh" content="0; url=https://evil.example"><p>x</p><META HTTP-EQUIV=Refresh CONTENT="1">',
    );

    expect(out).not.toMatch(/refresh/i);
    expect(out).toContain("<p>x</p>");
  });
});

describe("EMAIL_FRAME_SANDBOX", () => {
  it("lets the height script run and links open, but never shares our origin", () => {
    expect(EMAIL_FRAME_SANDBOX.split(" ").sort()).toEqual([
      "allow-popups",
      "allow-popups-to-escape-sandbox",
      "allow-scripts",
    ]);
    expect(EMAIL_FRAME_SANDBOX).not.toContain("allow-same-origin");
  });
});

describe("fitting the email to its column", () => {
  const doc = buildEmailFrameDocument("<table width=900><tr><td>x</td></tr></table>", "n");

  it("wraps long words and keeps tables, images and preformatted text to the frame's width", () => {
    expect(doc).toContain("overflow-wrap:anywhere");
    expect(doc).toContain("table{max-width:100%}");
    expect(doc).toContain("img,video{max-width:100%;height:auto}");
    expect(doc).toContain("pre{white-space:pre-wrap}");
  });

  it("never scrolls up and down, and reports a height that includes overflow and a sideways scrollbar", () => {
    expect(doc).toContain("html{overflow-y:hidden;overflow-x:auto}");
    expect(doc).toContain("b.scrollHeight");
    expect(doc).toContain("innerHeight-root.clientHeight");
  });
});

describe("markCidImages", () => {
  it("blanks each cid: image and marks it with its content id, in lower case and decoded", () => {
    const out = markCidImages(
      `<p>Hi</p><img alt="logo" src="cid:Logo@X"><IMG width=5 src='cid:a%40b'><img src=cid:plain>`,
    );

    expect(out).not.toContain("cid:");
    expect(out).toContain('<img alt="logo" src="data:image/gif;base64,');
    expect(out).toContain('data-br-cid="logo@x"');
    expect(out).toContain('data-br-cid="a@b"');
    expect(out).toContain('data-br-cid="plain"');
    expect(out).toContain("<p>Hi</p>");
  });

  it("leaves other images and text that only mentions cid: alone", () => {
    const html = '<img src="data:image/png;base64,AAA"><p>see cid:abc</p>';

    expect(markCidImages(html)).toBe(html);
  });

  it("cannot be used to break out of the attribute", () => {
    expect(markCidImages('<img src=cid:a"onerror=x>')).not.toMatch(/data-br-cid="a"onerror/);
  });
});

describe("cidKey", () => {
  it("decodes and lower-cases, and keeps an id that is not percent-encoded", () => {
    expect(cidKey("Logo%40X")).toBe("logo@x");
    expect(cidKey("100%")).toBe("100%");
  });
});

describe("the frame's script", () => {
  const doc = buildEmailFrameDocument("<p>x</p>", "n");

  it("says when it is ready and takes images only from its parent, only as data:image URLs", () => {
    expect(doc).toContain(EMAIL_FRAME_READY_MESSAGE);
    expect(doc).toContain(EMAIL_FRAME_IMAGES_MESSAGE);
    expect(doc).toContain("e.source!==parent");
    expect(doc).toContain('indexOf("data:image/")===0');
    expect(doc).toContain("img[data-br-cid]");
  });
});
