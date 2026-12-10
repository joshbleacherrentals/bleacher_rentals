import { describe, expect, it } from "vitest";
import { composeEmailBodies, signatureText } from "./emailSignature";

const SIGNATURE =
  '<div dir="ltr"><table><tbody><tr><td><img src="https://x.com/logo.png" alt="photo"></td>' +
  "<td>Josh Redgrift<br><b>Lead Software Engineer,</b><br>Bleacher Rentals</td></tr></tbody></table>" +
  "<div>Cell: 519&nbsp;555&#8209;0000 &amp; more</div></div>";

describe("signatureText", () => {
  it("keeps the lines and drops images and tags", () => {
    expect(signatureText(SIGNATURE)).toBe(
      "Josh Redgrift\nLead Software Engineer,\nBleacher Rentals\nCell: 519 555‑0000 & more",
    );
  });

  it("leaves out styles and comments, and is empty for a signature of images only", () => {
    expect(signatureText('<style>p{color:red}</style><!-- x --><img src="https://x/a.png">')).toBe(
      "",
    );
  });
});

describe("composeEmailBodies", () => {
  it("is the typed text alone, with no HTML, when there is no signature", () => {
    expect(composeEmailBodies("Hi Pat", null)).toEqual({ text: "Hi Pat", html: null });
    expect(composeEmailBodies("Hi Pat", "  ")).toEqual({ text: "Hi Pat", html: null });
  });

  it("puts the signature after the text, escaping what was typed", () => {
    const { text, html } = composeEmailBodies("Hi <Pat> & co\nThanks\n\n", "<b>Josh</b>");

    expect(text).toBe("Hi <Pat> & co\nThanks\n\n-- \nJosh");
    expect(html).toBe(
      '<div dir="ltr">Hi &lt;Pat&gt; &amp; co<br>Thanks</div>' +
        '<br><span class="gmail_signature_prefix">-- </span><br>' +
        '<div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature"><b>Josh</b></div>',
    );
  });

  it("puts the signature above the forwarded email in a forward", () => {
    const forward =
      "FYI\n\n---------- Forwarded message ---------\nFrom: Pat <pat@x.com>\n\nThe <quote>\n";
    const { text, html } = composeEmailBodies(forward, "Josh");

    expect(text).toBe(
      "FYI\n\n-- \nJosh\n\n---------- Forwarded message ---------\nFrom: Pat <pat@x.com>\n\nThe <quote>",
    );
    expect(html).toContain('<div dir="ltr">FYI</div>');
    expect(html!.indexOf("gmail_signature")).toBeLessThan(html!.indexOf("Forwarded message"));
    expect(html).toContain("From: Pat &lt;pat@x.com&gt;<br><br>The &lt;quote&gt;");
  });
});
