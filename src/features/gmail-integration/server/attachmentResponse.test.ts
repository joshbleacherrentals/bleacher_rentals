import { describe, expect, it } from "vitest";
import { attachmentHeaders } from "./attachmentResponse";

const headers = (mimeType: string, download = false, filename = "file") =>
  attachmentHeaders({ filename, mimeType, size: 10, download });

describe("attachmentHeaders", () => {
  it("shows a picture in the browser, sandboxed and cached privately", () => {
    const h = headers("image/png", false, "logo.png");
    expect(h["Content-Type"]).toBe("image/png");
    expect(h["Content-Disposition"]).toMatch(/^inline; filename="logo.png"/);
    expect(h["Content-Security-Policy"]).toMatch(/^sandbox/);
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Cache-Control"]).toMatch(/^private/);
    expect(h["Content-Length"]).toBe("10");
  });

  it("shows a PDF without a sandbox, which Chrome's viewer refuses", () => {
    const h = headers("application/pdf");
    expect(h["Content-Disposition"]).toMatch(/^inline/);
    expect(h["Content-Security-Policy"]).toBeUndefined();
  });

  it.each(["text/html", "image/svg+xml", "application/xhtml+xml", "text/plain", "application/zip"])(
    "always downloads %s, as an unknown type",
    (type) => {
      const h = headers(type);
      expect(h["Content-Type"]).toBe("application/octet-stream");
      expect(h["Content-Disposition"]).toMatch(/^attachment/);
      expect(h["Content-Security-Policy"]).toMatch(/^sandbox/);
    },
  );

  it("downloads a picture when asked to", () => {
    expect(headers("image/jpeg", true)["Content-Disposition"]).toMatch(/^attachment/);
  });

  it("encodes an apostrophe, which may not appear in filename*", () => {
    expect(headers("application/pdf", true, "Bob's.pdf")["Content-Disposition"]).toContain(
      "filename*=UTF-8''Bob%27s.pdf",
    );
  });

  it("keeps a non-ASCII name and cannot be broken by quotes in it", () => {
    const h = headers("application/pdf", true, 'Devis "été".pdf');
    expect(h["Content-Disposition"]).toBe(
      `attachment; filename="Devis __t__.pdf"; filename*=UTF-8''Devis%20%22%C3%A9t%C3%A9%22.pdf`,
    );
  });
});
