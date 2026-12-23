import { describe, expect, it } from "vitest";
import { splitLinks } from "./links";

const linksIn = (text: string) =>
  splitLinks(text).flatMap((part) => (part.type === "link" ? [part.href] : []));

describe("splitLinks", () => {
  it("keeps the text around a link", () => {
    expect(splitLinks("see https://a.com/b?c=1 now")).toEqual([
      { type: "text", value: "see " },
      { type: "link", value: "https://a.com/b?c=1", href: "https://a.com/b?c=1" },
      { type: "text", value: " now" },
    ]);
    expect(splitLinks("no link")).toEqual([{ type: "text", value: "no link" }]);
    expect(splitLinks("")).toEqual([]);
  });

  it("leaves the end of the sentence out, but keeps brackets that belong to the link", () => {
    expect(linksIn("(see https://a.com/b).")).toEqual(["https://a.com/b"]);
    expect(linksIn("https://en.wikipedia.org/wiki/Dash_(app), ok?")).toEqual([
      "https://en.wikipedia.org/wiki/Dash_(app)",
    ]);
  });

  it("adds https to a www link", () => {
    expect(linksIn("www.example.com")).toEqual(["https://www.example.com"]);
  });

  it("never links anything but a web address", () => {
    expect(linksIn("javascript:alert(1) file:///etc/passwd data:text/html,x a@b.com")).toEqual([]);
  });

  it("loses no character", () => {
    const text = "a https://x.com/, b (www.y.com) c\nhttps://z.com";
    expect(
      splitLinks(text)
        .map((part) => part.value)
        .join(""),
    ).toBe(text);
  });
});
