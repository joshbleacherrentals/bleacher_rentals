import { describe, it, expect } from "vitest";
import {
  hasEditableRegion,
  isFullDocument,
  removeEditableMarkers,
  serializeEditedEmail,
  type EditedDocument,
} from "./editableEmail";

// Spec: docs/specs/quote-send-email-options.md (D15, the message text is editable in the preview).
// The repo has no DOM test environment, so the browser document is replaced by a plain object with
// the three properties the serializer reads.
const doc = (
  over: Partial<{ head: string; body: string; outer: string }> = {},
): EditedDocument => ({
  head: { innerHTML: over.head ?? "" },
  body: { innerHTML: over.body ?? "<p>edited</p>" },
  documentElement: {
    outerHTML: over.outer ?? "<html><head></head><body><p>edited</p></body></html>",
  },
});

describe("isFullDocument", () => {
  it("is false for a fragment, which is what the office templates are", () => {
    expect(isFullDocument('<div style="padding:0"><p>Hi</p></div>')).toBe(false);
    expect(isFullDocument("<!-- note --><table><tbody></tbody></table>")).toBe(false);
  });

  it("is true when the html, head or body tag is there, in any case", () => {
    expect(isFullDocument("<html><body>x</body></html>")).toBe(true);
    expect(isFullDocument("<HTML lang='en'>x")).toBe(true);
    expect(isFullDocument("<head><style></style></head><div></div>")).toBe(true);
    expect(isFullDocument('<body style="margin:0">x</body>')).toBe(true);
  });

  it("does not mistake <header> for <head>", () => {
    expect(isFullDocument("<header>Logo</header><p>x</p>")).toBe(false);
  });
});

describe("serializeEditedEmail", () => {
  it("keeps a fragment a fragment: the body's content only, with no html, head or body wrapper", () => {
    const html = serializeEditedEmail("<div>old</div>", doc({ body: "<div>new</div>" }));
    expect(html).toBe("<div>new</div>");
    expect(html).not.toMatch(/<html|<body|<head/i);
  });

  it("keeps the styles the browser moved from the top of a fragment into the head", () => {
    const html = serializeEditedEmail(
      "<style>p{color:red}</style><p>old</p>",
      doc({ head: "<style>p{color:red}</style>", body: "<p>new</p>" }),
    );
    expect(html).toBe("<style>p{color:red}</style><p>new</p>");
  });

  it("returns a full document as a full document", () => {
    const html = serializeEditedEmail(
      "<html><head><title>t</title></head><body><p>old</p></body></html>",
      doc({ outer: "<html><head><title>t</title></head><body><p>new</p></body></html>" }),
    );
    expect(html).toBe("<html><head><title>t</title></head><body><p>new</p></body></html>");
  });

  it("puts the doctype back when the original had one", () => {
    const html = serializeEditedEmail(
      "<!DOCTYPE html><html><body>old</body></html>",
      doc({ outer: "<html><head></head><body>new</body></html>" }),
    );
    expect(html).toBe("<!DOCTYPE html>\n<html><head></head><body>new</body></html>");
  });

  it("drops the contenteditable attributes the preview put on the editable parts", () => {
    const html = serializeEditedEmail(
      "<div>old</div>",
      doc({
        body: '<div data-editable="" contenteditable="true"><p>new</p><span class="untouchable" contenteditable="false">Keep</span></div>',
      }),
    );
    expect(html).toBe(
      '<div data-editable=""><p>new</p><span class="untouchable">Keep</span></div>',
    );
  });

  it("drops it from a full document too", () => {
    const html = serializeEditedEmail(
      "<html><body>old</body></html>",
      doc({ outer: '<html><head></head><body contenteditable="true">new</body></html>' }),
    );
    expect(html).toBe("<html><head></head><body>new</body></html>");
  });
});

describe("hasEditableRegion", () => {
  it("is true when a tag carries data-editable", () => {
    expect(hasEditableRegion("<div data-editable><p>Hi</p></div>")).toBe(true);
    expect(hasEditableRegion('<td class="x" data-editable="">Hi</td>')).toBe(true);
    expect(hasEditableRegion('<DIV DATA-EDITABLE="true">Hi</DIV>')).toBe(true);
  });

  it("is false for a template with no marker: nothing in it can be edited", () => {
    expect(hasEditableRegion("<div><p>Hi</p></div>")).toBe(false);
    expect(hasEditableRegion('<div class="untouchable">Hi</div>')).toBe(false);
  });

  it("does not count the word in text or in another attribute's name", () => {
    expect(hasEditableRegion("<p>use data-editable to open a part</p>")).toBe(false);
    expect(hasEditableRegion('<div data-editable-by="x">Hi</div>')).toBe(false);
  });
});

describe("removeEditableMarkers", () => {
  it("takes data-editable and contenteditable off every tag, so the customer's email has neither", () => {
    expect(
      removeEditableMarkers(
        '<div data-editable="" class="a"><p contenteditable="true">Hi</p></div><td data-editable>x</td>',
      ),
    ).toBe('<div class="a"><p>Hi</p></div><td>x</td>');
  });

  it("leaves the text alone, even when it mentions the words", () => {
    const text = '<p>Add data-editable="" and contenteditable="true" to a tag.</p>';
    expect(removeEditableMarkers(text)).toBe(text);
  });
});
