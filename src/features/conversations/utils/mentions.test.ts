import { describe, expect, it, vi } from "vitest";

vi.mock("../hooks/useChatEligibleUsers", () => ({
  chatUserDisplayName: (u: { firstName: string; lastName: string }) =>
    `${u.firstName} ${u.lastName}`,
}));

import {
  getActiveMention,
  insertMentionIntoText,
  insertMentionTrigger,
  mentionedOutsideChat,
} from "./mentions";

const person = (userUuid: string, firstName: string, lastName: string) => ({
  userUuid,
  firstName,
  lastName,
  email: null,
  isAdmin: false,
});
const ann = person("ann", "Ann", "Lee");
const bob = person("bob", "Bob", "Ray");
const cat = person("cat", "Cat", "Fox");

describe("insertMentionTrigger", () => {
  it.each([
    ["", 0, "@", 1],
    ["hi ", 3, "hi @", 4],
    ["hi there", 3, "hi @there", 4],
    ["hi", 2, "hi @", 4],
    ["one\n", 4, "one\n@", 5],
  ])("in %j at %i gives %j", (text, caret, expected, cursor) => {
    expect(insertMentionTrigger(text, caret)).toEqual({ text: expected, cursor });
    // Which is where the list opens.
    expect(getActiveMention(expected, cursor)).toMatchObject({ query: "" });
  });
});

describe("insertMentionIntoText", () => {
  it.each([
    ["hi @bo", 6, "hi @Bob Ray "],
    ["hi @bo there", 6, "hi @Bob Ray there"],
    ["hi @bo, there", 6, "hi @Bob Ray , there"],
  ])("in %j gives one space after the name", (text, caret, expected) => {
    const mention = getActiveMention(text, caret)!;
    expect(insertMentionIntoText(text, mention, caret, bob)).toEqual({
      text: expected,
      cursor: 12,
    });
  });
});

describe("mentionedOutsideChat", () => {
  const inChat = new Set(["ann"]);

  it("is who is mentioned and not in the chat yet", () => {
    const found = mentionedOutsideChat("@Ann Lee and @Bob Ray, look", [ann, bob, cat], inChat);
    expect(found).toEqual([bob]);
  });

  it("is nobody for a name without @, half a name, or an email address", () => {
    expect(mentionedOutsideChat("Bob Ray", [bob], inChat)).toEqual([]);
    expect(mentionedOutsideChat("@Bob", [bob], inChat)).toEqual([]);
    expect(mentionedOutsideChat("x@Bob Ray", [bob], inChat)).toEqual([]);
  });

  it("counts a person mentioned twice once", () => {
    expect(mentionedOutsideChat("@Bob Ray @Bob Ray", [bob], inChat)).toEqual([bob]);
  });
});
