import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MessageBubble, nameInitials } from "./MessageBubble";

describe("nameInitials", () => {
  it.each([
    ["Jane Smith", "JS"],
    ["Mary Ann de Vries", "MV"],
    ["toni", "T"],
    ["  ", "?"],
    [null, "?"],
  ])("%j → %s", (name, initials) => expect(nameInitials(name)).toBe(initials));
});

describe("MessageBubble", () => {
  const render = (props: Partial<Parameters<typeof MessageBubble>[0]> = {}) =>
    renderToStaticMarkup(
      <MessageBubble mine={false} initials="JS" name="Jane Smith" time="Dec 7, 9:40 AM" {...props}>
        Hello
      </MessageBubble>,
    );

  it("puts ours on the right in blue and theirs on the left in grey", () => {
    expect(render({ mine: true })).toContain("flex-row-reverse");
    expect(render({ mine: true })).toContain("bg-blue-100");
    expect(render()).toContain("bg-gray-100");
    expect(render()).not.toContain("flex-row-reverse");
  });

  it("rings a message that mentions the reader", () => {
    expect(render({ highlight: true })).toContain("ring-amber-300");
  });

  it("shows the sender, time, extras and anything wrapped around the bubble", () => {
    const html = render({
      meta: <span>edited</span>,
      footer: <span>Read by 2</span>,
      wrapBubble: (bubble) => <section data-menu>{bubble}</section>,
    });
    for (const text of ["JS", "Jane Smith", "Dec 7, 9:40 AM", "edited", "Read by 2", "Hello"]) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/<section data-menu="true">.*Hello.*<\/section>/);
  });
});
