import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { continuesGroup, MessageRow, nameInitials } from "./MessageRow";

describe("nameInitials", () => {
  it.each([
    ["Jane Smith", "JS"],
    ["Mary Ann de Vries", "MV"],
    ["toni", "T"],
    ["  ", "?"],
    [null, "?"],
  ])("%j → %s", (name, initials) => expect(nameInitials(name)).toBe(initials));
});

describe("continuesGroup", () => {
  const at = (author: string, time: string) => ({ author, at: `2026-12-22T${time}Z` });
  it.each([
    ["the first message", null, at("a", "10:00:00"), false],
    ["the same person soon after", at("a", "10:00:00"), at("a", "10:04:59"), true],
    ["the same person later", at("a", "10:00:00"), at("a", "10:05:00"), false],
    ["someone else", at("a", "10:00:00"), at("b", "10:00:01"), false],
  ])("%s", (_, previous, message, expected) =>
    expect(continuesGroup(previous, message)).toBe(expected),
  );
});

describe("MessageRow", () => {
  const render = (props: Partial<Parameters<typeof MessageRow>[0]> = {}) =>
    renderToStaticMarkup(
      <MessageRow mine={false} initials="JS" name="Jane Smith" time="9:40 AM" {...props}>
        Hello
      </MessageRow>,
    );

  it("shows the sender, time, extras and message", () => {
    const html = render({
      meta: <span>edited</span>,
      footer: <span>Read by 2</span>,
      actions: <button>Reply</button>,
    });
    for (const text of ["JS", "Jane Smith", "9:40 AM", "edited", "Read by 2", "Reply", "Hello"]) {
      expect(html).toContain(text);
    }
  });

  it("leaves the name and picture out under the same person's last message", () => {
    const html = render({ continued: true });
    expect(html).not.toContain("Jane Smith");
    expect(html).not.toContain("JS");
    expect(html).not.toContain("AM");
    expect(html).toContain("9:40");
    expect(html).toContain("Hello");
  });

  it("gives ours its own color, and passes on what a right-click menu needs", () => {
    expect(render({ mine: true })).toContain("bg-lightBlue");
    expect(render()).not.toContain("bg-lightBlue");
    expect(render({ id: "row-1" })).toContain('id="row-1"');
  });
});
